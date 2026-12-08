import {describe, expect, test} from 'bun:test';
import {
  completeStep, createPlaybackState, editInvalid, editValid, pause, play, PLAYBACK_SPEEDS, reset, scrub, setSimplified, setSpeed, stepNext, stepPrev,
  switchTab, togglePlay, type PlaybackState,
} from '../../src/domain/index.ts';

const ready = (length = 5): PlaybackState => editValid(createPlaybackState(), length);

describe('playback transitions', () => {
  test('initial state', () => {
    expect(createPlaybackState()).toEqual({
      editVersion: 0, cursor: 0, length: 0, playing: false, valid: true, stale: false, tab: 'playback', simplified: false, speedIndex: 2,
    });
    expect(PLAYBACK_SPEEDS[0]).toBe(0.25);
    expect(PLAYBACK_SPEEDS[createPlaybackState().speedIndex]).toBe(1);
  });

  test('a valid edit pauses, resets to the start and bumps the version', () => {
    let s = play(ready());
    s = stepNext(s);
    s = scrub(s, 3);
    s = play(s);
    const edited = editValid(s, 7);
    expect(edited).toEqual({...s, editVersion: s.editVersion + 1, cursor: 3, length: 7, playing: false, valid: true, stale: false});
  });

  test('an invalid edit pauses, keeps the last valid cursor and marks the cube stale', () => {
    const s = play(scrub(ready(), 3));
    const playing = play(s);
    const bad = editInvalid(playing);
    expect(bad).toMatchObject({cursor: 3, length: 5, playing: false, valid: false, stale: true, editVersion: playing.editVersion + 1});
    expect(editValid(bad, 4)).toMatchObject({valid: true, stale: false, cursor: 3, length: 4});
    expect(editValid(bad, 2)).toMatchObject({cursor: 2, length: 2});
  });

  test('play, pause and toggle', () => {
    const s = ready();
    expect(play(s).playing).toBe(true);
    expect(pause(play(s)).playing).toBe(false);
    expect(togglePlay(s).playing).toBe(true);
    expect(togglePlay(togglePlay(s)).playing).toBe(false);
  });

  test('play restarts from the beginning at the end', () => {
    const atEnd = scrub(ready(), 5);
    expect(atEnd.cursor).toBe(5);
    expect(play(atEnd)).toMatchObject({cursor: 0, playing: true});
    expect(togglePlay(atEnd)).toMatchObject({cursor: 0, playing: true});
  });

  test('play is ignored for an empty sequence or invalid input', () => {
    const empty = ready(0);
    expect(play(empty)).toEqual(empty);
    expect(togglePlay(empty)).toEqual(empty);
    const bad = editInvalid(ready());
    expect(play(bad)).toEqual(bad);
    expect(togglePlay(bad)).toEqual(bad);
  });

  test('stepping pauses and clamps at both ends', () => {
    let s = play(ready(2));
    s = stepNext(s);
    expect(s).toMatchObject({cursor: 1, playing: false});
    s = stepNext(stepNext(stepNext(s)));
    expect(s.cursor).toBe(2);
    s = stepPrev(stepPrev(stepPrev(stepPrev(s))));
    expect(s.cursor).toBe(0);
  });

  test('scrub clamps to 0..length and pauses; reset returns to the start', () => {
    const s = play(ready(5));
    expect(scrub(s, 3)).toMatchObject({cursor: 3, playing: false});
    expect(scrub(s, 5).cursor).toBe(5);
    expect(scrub(s, 99).cursor).toBe(5);
    expect(scrub(s, 0).cursor).toBe(0);
    expect(reset(scrub(s, 4))).toMatchObject({cursor: 0, playing: false});
  });

  test('navigation is ignored while the input is invalid', () => {
    const bad = editInvalid(scrub(ready(), 2));
    for (const next of [stepNext(bad), stepPrev(bad), scrub(bad, 4), reset(bad)]) expect(next).toEqual(bad);
  });

  test('switching tabs pauses and preserves the cursor', () => {
    const s = play(scrub(ready(), 3));
    const playing = play(s);
    const analytics = switchTab(playing, 'analytics');
    expect(analytics).toMatchObject({tab: 'analytics', playing: false, cursor: 3});
    expect(switchTab(analytics, 'playback')).toMatchObject({tab: 'playback', cursor: 3});
  });

  test('simplify toggle keeps the step (the end stays the end), bumps the version and is ignored while invalid', () => {
    const s = play(scrub(ready(5), 3));
    const simple = setSimplified(s, true, 2);
    expect(simple).toEqual({...s, simplified: true, cursor: 2, length: 2, playing: false, editVersion: s.editVersion + 1});
    expect(setSimplified(simple, false, 5)).toMatchObject({simplified: false, length: 5, cursor: 5});
    expect(setSimplified(scrub(ready(5), 1), true, 3)).toMatchObject({cursor: 1, length: 3});
    const bad = editInvalid(s);
    expect(setSimplified(bad, true, 2)).toEqual(bad);
  });

  test('speed index is clamped to the presets', () => {
    const s = ready();
    expect(setSpeed(s, 0).speedIndex).toBe(0);
    expect(setSpeed(s, PLAYBACK_SPEEDS.length - 1).speedIndex).toBe(PLAYBACK_SPEEDS.length - 1);
    expect(setSpeed(s, 99).speedIndex).toBe(PLAYBACK_SPEEDS.length - 1);
  });
});

describe('stale callbacks', () => {
  test('a completion under the current version advances the cursor', () => {
    const s = play(ready(3));
    const done = completeStep(s, s.editVersion, 1);
    expect(done).toMatchObject({cursor: 1, playing: true});
    expect(completeStep(done, done.editVersion, 3)).toMatchObject({cursor: 3, playing: false});
    expect(completeStep(s, s.editVersion, 99)).toMatchObject({cursor: 3, playing: false});
  });

  test('a completion from an older or newer edit version is a no-op', () => {
    const s = play(ready(3));
    expect(completeStep(s, s.editVersion - 1, 2)).toEqual(s);
    expect(completeStep(s, s.editVersion + 1, 2)).toEqual(s);
    expect(completeStep(s, 0, 2)).toEqual(s);
  });

  test('a callback started before an edit cannot restart or move playback afterwards', () => {
    const started = play(ready(3));
    const version = started.editVersion;
    const edited = editValid(started, 4);
    expect(completeStep(edited, version, 2)).toEqual(edited);
    expect(completeStep(edited, version, 2).playing).toBe(false);
  });

  test('a completion after invalid input is ignored, even with the matching version', () => {
    const started = play(ready(3));
    const bad = editInvalid(started);
    expect(completeStep(bad, bad.editVersion, 2)).toEqual(bad);
    expect(completeStep(bad, started.editVersion, 2)).toEqual(bad);
  });
});

describe('callbacks outdated by navigation', () => {
  test('play, scrub(3), then a late completion of the old animation keeps the cursor at 3', () => {
    const playing = play(ready(5));
    const oldVersion = playing.editVersion;
    const scrubbed = scrub(playing, 3);
    expect(completeStep(scrubbed, oldVersion, 1)).toEqual(scrubbed);
    expect(completeStep(scrubbed, oldVersion, 1).cursor).toBe(3);
    expect(completeStep(scrubbed, scrubbed.editVersion, 4)).toEqual(scrubbed); // paused: nothing is animating
  });

  test('pause, step, reset and tab switches all outdate the running animation', () => {
    const playing = play(ready(5));
    const v = playing.editVersion;
    for (const after of [pause(playing), stepNext(playing), stepPrev(playing), reset(playing), switchTab(playing, 'analytics')])
      expect(completeStep(after, v, 2)).toEqual(after);
  });

  test('pause then play again ignores the callback of the first run', () => {
    const first = play(ready(5));
    const second = play(pause(first));
    expect(second.editVersion).toBeGreaterThan(first.editVersion);
    expect(completeStep(second, first.editVersion, 2)).toEqual(second);
    expect(completeStep(second, second.editVersion, 2).cursor).toBe(2);
  });
});

describe('boundaries', () => {
  test('rejects non-integers', () => {
    expect(() => scrub(ready(), -1)).toThrow(RangeError);
    expect(() => scrub(ready(), 1.5)).toThrow(RangeError);
    expect(() => editValid(ready(), Number.NaN)).toThrow(RangeError);
  });

  test('handles the largest sequence and many edits', () => {
    let s = editValid(createPlaybackState(), 10_000);
    expect(scrub(s, 1e9).cursor).toBe(10_000);
    expect(stepNext(scrub(s, 9_999)).cursor).toBe(10_000);
    for (let i = 0; i < 5_000; i++) s = editInvalid(s);
    expect(completeStep(s, s.editVersion, 1)).toEqual(s);
  });

  test('invariant cursor <= length holds across random transitions', () => {
    let s = createPlaybackState();
    let seed = 99;
    const next = (n: number) => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % n;
    for (let i = 0; i < 2_000; i++) {
      switch (next(11)) {
        case 0: s = editValid(s, next(12)); break;
        case 1: s = editInvalid(s); break;
        case 2: s = togglePlay(s); break;
        case 3: s = stepNext(s); break;
        case 4: s = stepPrev(s); break;
        case 5: s = scrub(s, next(20)); break;
        case 6: s = reset(s); break;
        case 7: s = switchTab(s, next(2) ? 'analytics' : 'playback'); break;
        case 8: s = setSimplified(s, next(2) === 1, next(12)); break;
        case 9: s = completeStep(s, next(3) === 0 ? s.editVersion - 1 : s.editVersion, s.cursor + 1); break;
        default: s = setSpeed(s, next(8));
      }
      expect(s.cursor).toBeLessThanOrEqual(s.length);
      if (!s.valid) expect(s.playing).toBe(false);
      expect(s.stale).toBe(!s.valid);
    }
  });
});

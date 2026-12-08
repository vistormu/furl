// Thin boundary around the emitted bend playback machine (bend/playback/playback.bend). Every transition is decided in bend;
// this module only converts between plain objects and tagged bend data and validates the numbers it passes in.
import playbackModule from '../generated/bend/playback/playback.mjs';
import type {Data} from './bend.ts';

export type PlaybackTab = 'playback' | 'analytics';

/** Speed multipliers selectable in the playback bar; `speedIndex` indexes this table (bend clamps it to the last entry). */
export const PLAYBACK_SPEEDS: readonly number[] = Object.freeze([0.25, 0.5, 1, 2, 4]);

export type PlaybackState = {
  /** increases on every edit (valid, invalid or simplify toggle); browser callbacks carry the version they started under */
  readonly editVersion: number;
  /** completed turns, `0..length` */
  readonly cursor: number;
  readonly length: number;
  readonly playing: boolean;
  /** false while the input is incomplete or invalid; the last valid cube stays visible */
  readonly valid: boolean;
  /** true when the visible cube is out of date because the current input is invalid */
  readonly stale: boolean;
  readonly tab: PlaybackTab;
  readonly simplified: boolean;
  readonly speedIndex: number;
};

const machine = playbackModule as unknown as Record<string, (...args: unknown[]) => Data>;
const call = (name: string, ...args: unknown[]) => machine[name]!(...args);

function count(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(`${label} must be a non-negative integer`);
  return value;
}

function encode(state: PlaybackState): Data {
  return {
    $: 'State',
    edit_version: count(state.editVersion, 'editVersion'),
    cursor: count(state.cursor, 'cursor'),
    length: count(state.length, 'length'),
    playing: state.playing,
    valid: state.valid,
    stale: state.stale,
    tab: {$: state.tab === 'analytics' ? 'AnalyticsTab' : 'PlaybackTab'},
    simplified: state.simplified,
    speed_index: count(state.speedIndex, 'speedIndex'),
  };
}

function decode(raw: Data): PlaybackState {
  if (raw.$ !== 'State') throw new Error('invalid playback state from bend');
  return Object.freeze({
    editVersion: raw.edit_version as number,
    cursor: raw.cursor as number,
    length: raw.length as number,
    playing: raw.playing as boolean,
    valid: raw.valid as boolean,
    stale: raw.stale as boolean,
    tab: (raw.tab as Data).$ === 'AnalyticsTab' ? 'analytics' : 'playback',
    simplified: raw.simplified as boolean,
    speedIndex: raw.speed_index as number,
  });
}

const transition = (name: string, state: PlaybackState, ...args: unknown[]) => decode(call(name, encode(state), ...args));

/** Solved starting view, nothing playing, edit version 0. */
export const createPlaybackState = (): PlaybackState => decode(call('init'));

/** Valid input: bumps the edit version, pauses, returns to the start of the new `length`-turn sequence. */
export const editValid = (state: PlaybackState, length: number) => transition('edit_valid', state, count(length, 'length'));
/** Incomplete or invalid input: bumps the edit version, pauses, keeps the last valid cursor/length marked out of date. */
export const editInvalid = (state: PlaybackState) => transition('edit_invalid', state);
export const play = (state: PlaybackState) => transition('play', state);
export const pause = (state: PlaybackState) => transition('pause', state);
export const togglePlay = (state: PlaybackState) => transition('toggle_play', state);
export const stepNext = (state: PlaybackState) => transition('step_next', state);
export const stepPrev = (state: PlaybackState) => transition('step_prev', state);
export const scrub = (state: PlaybackState, target: number) => transition('scrub', state, count(target, 'target'));
export const reset = (state: PlaybackState) => transition('reset', state);
/** Pauses and keeps the cursor. */
export const switchTab = (state: PlaybackState, tab: PlaybackTab) =>
  transition('switch_tab', state, {$: tab === 'analytics' ? 'AnalyticsTab' : 'PlaybackTab'});
/** Toggles the simplified sequence: `length` is the length of the sequence that now controls playback. */
export const setSimplified = (state: PlaybackState, enabled: boolean, length: number) =>
  transition('set_simplified', state, enabled, count(length, 'length'));
export const setSpeed = (state: PlaybackState, speedIndex: number) => transition('set_speed', state, count(speedIndex, 'speedIndex'));
/** A turn animation finished under `eventVersion`; results from older or newer versions, or while invalid, change nothing. */
export const completeStep = (state: PlaybackState, eventVersion: number, nextCursor: number) =>
  transition('complete_step', state, count(eventVersion, 'eventVersion'), count(nextCursor, 'nextCursor'));

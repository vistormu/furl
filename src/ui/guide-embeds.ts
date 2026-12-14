// `player` and `result` embeds of the guide `read` tab. Each embed is a furl `Box` with a cube well. Wells start as
// stills from one shared offscreen renderer and are promoted to live WebGL when seen or touched; at most
// `LIVE_EMBEDS` stay live (least recently used goes back to a still), so long guides never run out of contexts.
import * as D from '../domain/index.ts';
import {createLivePool} from '../renderer/pool.ts';
import type {CameraStep} from '../renderer/index.ts';
import {diagnosticTitle, escapeHtml as esc} from './helpers.ts';
import {bindSequenceActions, paintTurnStrip, sequenceActionsHtml} from './sequence-controls.ts';
import {createSnapshotter, overlayImage, type Snapshot} from './thumbs.ts';

/** total WebGL contexts a guide may hold: the shared offscreen snapshot renderer plus the live wells */
export const WEBGL_BUDGET = 4;
export const LIVE_EMBEDS = WEBGL_BUDGET - 1;

const icon = (shapes: string) =>
  `<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true" focusable="false">${shapes}</svg>`;
const ICONS = {
  viewer: icon('<path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.5"/>'),
  reset: icon('<rect x="2" y="3" width="2.5" height="10"/><path d="M14 3v10L5.5 8z"/>'),
  previous: icon('<path d="M11 3v10L2 8z"/><rect x="11.5" y="3" width="2.5" height="10"/>'),
  play: icon('<path d="M4 2.5v11L13.5 8z"/>'),
  pause: icon('<rect x="3" y="3" width="3.5" height="10"/><rect x="9.5" y="3" width="3.5" height="10"/>'),
  next: icon('<rect x="2" y="3" width="2.5" height="10"/><path d="M5 3v10l9-5z"/>'),
  end: icon('<path d="M2 3v10L10.5 8z"/><rect x="11.5" y="3" width="2.5" height="10"/>'),
};

const DPAD = `<div class="dpad" role="group" aria-label="Rotate view">
  <button type="button" class="dpad-up" data-step="up" aria-label="Rotate view up">▲</button>
  <button type="button" class="dpad-left" data-step="left" aria-label="Rotate view left">◄</button>
  <button type="button" class="dpad-right" data-step="right" aria-label="Rotate view right">►</button>
  <button type="button" class="dpad-down" data-step="down" aria-label="Rotate view down">▼</button>
</div>`;

const pad = (n: number) => String(n).padStart(2, '0');

export type EmbedContext = {
  readonly puzzle: D.PuzzleDefinition | undefined;
  readonly workspace: D.GuideEmbedWorkspace & {readonly background: string; readonly stickerColors?: D.StickerColors};
};

/** The source with the faulty range marked and a Helix-style `■` diagnostic right-aligned on its line. */
function diagnosticHtml(source: string, d: D.GuideEmbedDiagnostic): string {
  const marked = d.end > d.start
    ? `${esc(source.slice(0, d.start))}<span class="token-invalid">${esc(source.slice(d.start, d.end))}</span>${esc(source.slice(d.end))}`
    : esc(source);
  const line = d.end > d.start ? source.slice(0, d.start).split('\n').length - 1 : 0;
  return `<div class="embed-error">
    <pre class="embed-source">${marked || ' '}</pre>
    <span class="diagnostic" role="status" style="top:${6 + line * 21}px" title="${esc(d.message)}">■ ${esc(diagnosticTitle(d.code))}</span>
    <p class="embed-message">${esc(d.message)}</p>
  </div>`;
}

type LiveView = {readonly host: HTMLElement; readonly renderer: D.PuzzleRenderer};

type Transform = {inverse: boolean; mirror: string | null; simplify: D.SimplifyMode | null};
type EmbedSequence = {transform: Transform; moves: D.Move[]; labels: readonly string[]};

type Embed = {
  readonly well: HTMLElement;
  readonly kind: D.GuideEmbedKind;
  readonly sequence: EmbedSequence;
  readonly start: D.PuzzleState;
  cursor: number;
  playing: boolean;
  speed: number;
  token: number;
  live: LiveView | null;
  still: Snapshot | null;
  paint(): void;
};

/**
 * Mounts one embed box into each placeholder (`placeholders[i]` shows `embeds[i]`). Returns the disposer, which releases
 * every live context and the shared offscreen renderer.
 */
export function mountGuideEmbeds(placeholders: readonly HTMLElement[], embeds: readonly D.CompiledGuideEmbed[], ctx: EmbedContext): () => void {
  const pool = createLivePool<Embed>(LIVE_EMBEDS);
  const snapshotter = createSnapshotter();
  const byWell = new Map<HTMLElement, Embed>();
  const collapseViewers: (() => void)[] = [];
  const {puzzle, workspace} = ctx;

  const shown = (e: Embed) => puzzle!.applyMoves(e.start, e.sequence.moves.slice(0, e.cursor));
  const analysis = (e: Embed) => e.kind === 'result' ? D.analyzeMovesEffect(puzzle!, e.sequence.moves) : null;

  const showStill = (e: Embed) => {
    e.well.querySelectorAll('img.well-still').forEach(img => img.remove());
    if (!e.still) return;
    // the cube first, then the analytics arrows above it; both stay under the d-pad
    const dpad = e.well.querySelector('.dpad');
    for (const [url, layer] of [[e.still.image, 'still-cube'], [e.still.overlay, 'still-overlay']] as const) {
      if (!url) continue;
      const img = document.createElement('img');
      img.className = `well-still ${layer}`;
      img.alt = '';
      img.src = url;
      e.well.insertBefore(img, dpad);
    }
  };
  const snapshot = (e: Embed) => {
    if (e.live || e.still) return;
    e.still = snapshotter.render({
      puzzle: puzzle!, state: shown(e), viewId: workspace.defaultView, stickerColors: workspace.stickerColors,
      width: Math.max(1, e.well.clientWidth), height: Math.max(1, e.well.clientHeight), analysis: analysis(e),
    });
    showStill(e);
  };
  const demote = (e: Embed): LiveView | undefined => {
    const view = e.live;
    if (!view) return;
    const r = view.renderer;
    e.token++;
    e.playing = false;
    try {
      r.renderNow();
      e.still = {image: r.canvas.toDataURL('image/png'), overlay: overlayImage(r.overlay, e.well.clientWidth, e.well.clientHeight)};
    } catch { e.still = null; }
    r.resetInteraction();
    view.host.remove();
    e.live = null;
    e.well.classList.remove('is-live');
    showStill(e);
    e.paint();
    return view;
  };
  const promote = (e: Embed) => {
    const [old] = pool.acquire(e);
    if (e.live) return;
    // Keep the evicted renderer's context alive and move its host into the new well.
    // WebKit can count recently retired contexts against the limit during rapid scrolling.
    const reuse = old && demote(old);
    if (reuse) {
      e.well.append(reuse.host);
      e.live = reuse;
    } else {
      const host = document.createElement('div');
      host.style.cssText = 'position:absolute;inset:0';
      e.well.append(host);
      try {
        e.live = {host, renderer: puzzle!.createRenderer({container: host, state: shown(e), stickerColors: workspace.stickerColors})};
      } catch {
        host.remove();
        pool.release(e);
        return;
      }
    }
    const {renderer} = e.live;
    renderer.setState(shown(e));
    renderer.setCameraView(D.getView(puzzle!, workspace.defaultView).direction);
    renderer.setAnalytics(e.kind === 'result' ? {analysis: analysis(e)!} : null);
    e.well.querySelectorAll('img.well-still').forEach(img => img.remove());
    e.well.classList.add('is-live');
    renderer.renderNow();
  };

  // stills are drawn a screen ahead; wells promote to live once a quarter of them is on screen
  const near = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) { const e = byWell.get(entry.target as HTMLElement); if (e) snapshot(e); }
  }, {rootMargin: '600px 0px'});
  const seen = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) { const e = byWell.get(entry.target as HTMLElement); if (e) promote(e); }
  }, {threshold: 0.25});

  const mountViewer = (viewer: HTMLElement, compiled: D.CompiledGuideEmbed & {ok: true}, sequence: EmbedSequence, paintMoves: (cursor: number) => void) => {
    const cleanup: (() => void)[] = [];
    const player = compiled.kind === 'player';
    viewer.innerHTML = `
      <div class="cube-well guide-well" aria-label="${player ? 'Cube player' : 'Cube result with analytics'}">${DPAD}</div>
      ${player ? `<div class="controls">
        <button type="button" class="icon" data-action="reset" aria-label="Reset to start">${ICONS.reset}</button>
        <button type="button" class="icon" data-action="previous" aria-label="Previous turn">${ICONS.previous}</button>
        <button type="button" class="icon" data-action="play" aria-label="Play">${ICONS.play}</button>
        <button type="button" class="icon" data-action="next" aria-label="Next turn">${ICONS.next}</button>
        <button type="button" class="icon" data-action="end" aria-label="Go to end">${ICONS.end}</button>
        <output aria-label="Playback step">00/00</output>
        <div class="speed-control">
          <button type="button" class="speed-btn" aria-label="Playback speed" aria-haspopup="listbox" aria-expanded="false"><span class="speed-val">1×</span><span aria-hidden="true">▾</span></button>
          <div class="speed-menu" role="listbox" aria-label="Playback speed options" hidden><div class="speed-menu-list">${
            D.PLAYBACK_SPEEDS.map((s, k) => `<button type="button" role="option" data-speed-index="${k}" aria-selected="false">${s}×</button>`).join('')}</div></div>
        </div>
        <span class="spacer"></span>
        ${sequenceActionsHtml(puzzle!)}
      </div>` : sequenceActionsHtml(puzzle!)}
      <span class="embed-message" role="status" hidden></span>
    `;
    const well = viewer.querySelector<HTMLElement>('.guide-well')!;
    well.style.background = workspace.background;
    const el = <T extends HTMLElement>(s: string) => viewer.querySelector<T>(s)!;
    const e: Embed = {
      well, kind: compiled.kind, sequence, start: puzzle!.applyMoves(puzzle!.solvedState(), compiled.setup),
      cursor: player ? 0 : sequence.moves.length, playing: false, speed: D.PLAYBACK_SPEEDS.indexOf(1), token: 0, live: null, still: null,
      paint() {
        paintMoves(e.cursor);
        if (!player) return;
        el('output').textContent = `${pad(e.cursor)}/${pad(sequence.moves.length)}`;
        const play = el('[data-action="play"]');
        play.innerHTML = e.playing ? ICONS.pause : ICONS.play;
        play.ariaLabel = e.playing ? 'Pause' : 'Play';
        el('.speed-val').textContent = `${D.PLAYBACK_SPEEDS[e.speed]}×`;
        viewer.querySelectorAll<HTMLElement>('[data-speed-index]').forEach(o => o.setAttribute('aria-selected', String(Number(o.dataset.speedIndex) === e.speed)));
      },
    };
    if (e.speed < 0) e.speed = 0;
    const goTo = (cursor: number) => {
      e.token++;
      e.playing = false;
      e.cursor = Math.max(0, Math.min(sequence.moves.length, cursor));
      if (e.live) e.live.renderer.setState(shown(e));
      else { e.still = null; snapshot(e); }
      e.paint();
    };
    const run = async () => {
      promote(e);
      const token = ++e.token;
      const renderer = e.live?.renderer;
      if (e.cursor >= sequence.moves.length) { e.cursor = 0; renderer?.setState(shown(e)); }
      while (e.playing && token === e.token && renderer && e.cursor < sequence.moves.length) {
        const done = await renderer.animateTurn(shown(e), sequence.moves[e.cursor]!, 300 / D.PLAYBACK_SPEEDS[e.speed]!);
        if (!done || token !== e.token) return;
        e.cursor++;
        e.paint();
      }
      e.playing = false;
      e.paint();
    };
    const notice = el('.embed-message');
    const transform = (next: Transform, keepCursor = false) => {
      const definition = puzzle!;
      const {defaultView, primitives} = workspace;
      let moves = next.inverse ? D.invertMoves(compiled.moves) : compiled.moves;
      if (next.mirror) {
        const relative = moves.map(move => definition.unmapMoveForView(defaultView, move));
        moves = D.mirrorMoves(definition, next.mirror, relative).map(move => definition.mapMoveForView(defaultView, move));
      }
      if (!D.validateMoves(definition, moves, e.start).ok) {
        notice.textContent = 'a turn is blocked after setup';
        notice.hidden = false;
        return;
      }

      const atEnd = e.cursor === sequence.moves.length;
      if (next.simplify) moves = definition.simplifyMoves(moves, next.simplify, e.start);
      notice.hidden = true;
      sequence.transform = next;
      sequence.moves = moves;
      actions.paint(next);
      sequence.labels = next.inverse || next.mirror || next.simplify
        ? moves.map(move => D.formatPhysicalMove(definition, primitives, defaultView, move))
        : compiled.labels;
      if (!player && e.live) {
        e.live.renderer.resetInteraction();
        e.live.renderer.setAnalytics({analysis: analysis(e)!});
      }
      goTo(!player || (keepCursor && atEnd) ? moves.length : keepCursor ? e.cursor : 0);
    };
    const actions = bindSequenceActions(el('.actions'), puzzle!, {
      invert: () => transform({...sequence.transform, inverse: !sequence.transform.inverse}),
      mirror: plane => transform({...sequence.transform, mirror: plane}),
      simplify: mode => transform({...sequence.transform, simplify: mode}, true),
    });
    actions.paint(sequence.transform);
    cleanup.push(actions.dispose);
    well.addEventListener('pointerdown', () => promote(e));
    viewer.querySelectorAll<HTMLElement>('[data-step]').forEach(b => b.addEventListener('click', () => {
      promote(e);
      e.live?.renderer.stepCamera(b.dataset.step as CameraStep);
    }));
    if (player) {
      const menu = el('.speed-menu'), btn = el('.speed-btn');
      const closeMenu = () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
      viewer.querySelectorAll<HTMLButtonElement>('.controls > [data-action]').forEach(b => b.addEventListener('click', () => {
        promote(e);
        const action = b.dataset.action;
        if (action === 'play') {
          e.playing = !e.playing;
          e.token++;
          e.live?.renderer.setState(shown(e));
          e.paint();
          if (e.playing) void run();
          return;
        }
        goTo(action === 'reset' ? 0 : action === 'previous' ? e.cursor - 1 : action === 'next' ? e.cursor + 1 : sequence.moves.length);
      }));
      btn.addEventListener('click', ev => {
        ev.stopPropagation();
        menu.hidden = !menu.hidden;
        btn.setAttribute('aria-expanded', String(!menu.hidden));
      });
      viewer.querySelectorAll<HTMLButtonElement>('[data-speed-index]').forEach(o => o.addEventListener('click', ev => {
        ev.stopPropagation();
        e.speed = Number(o.dataset.speedIndex);
        closeMenu();
        e.paint();
      }));
      const outside = (ev: Event) => { if (!menu.hidden && !el('.speed-control').contains(ev.target as Node)) closeMenu(); };
      const escape = (ev: KeyboardEvent) => { if (ev.key === 'Escape' && !menu.hidden) { closeMenu(); btn.focus(); } };
      document.addEventListener('click', outside);
      document.addEventListener('keydown', escape);
      cleanup.push(() => { document.removeEventListener('click', outside); document.removeEventListener('keydown', escape); });
    }
    e.paint();
    byWell.set(well, e);
    near?.observe(well);
    seen?.observe(well);
    if (!seen) promote(e);
    const dispose = () => {
      byWell.delete(well);
      near?.unobserve(well);
      seen?.unobserve(well);
      pool.release(e);
      e.token++;
      e.live?.renderer.dispose();
      viewer.replaceChildren();
      cleanup.forEach(fn => fn());
      if (!byWell.size) snapshotter.dispose();
    };
    return {goTo, dispose};
  };

  placeholders.forEach((host, i) => {
    const compiled = embeds[i];
    if (!compiled) return;
    const box = document.createElement('section');
    box.className = `box guide-embed embed-${compiled.kind}`;
    box.setAttribute('aria-label', compiled.kind);
    box.dataset.embed = String(compiled.index);
    host.replaceWith(box);
    const fault = !puzzle
      ? {code: 'unknown-puzzle' as const, message: 'the linked workspace is not available', start: 0, end: 0}
      : compiled.ok ? null : compiled.diagnostics[0]!;
    if (fault) {
      box.classList.add('is-invalid');
      box.innerHTML = `<h2>${compiled.kind}</h2><div class="box-body">${diagnosticHtml(compiled.source, fault)}</div>`;
      return;
    }
    if (!compiled.ok) return;
    box.innerHTML = `<div class="embed-header"><h2>${compiled.kind}</h2>
      <button type="button" class="embed-toggle" aria-controls="guide-viewer-${i}">${ICONS.viewer}</button></div>
      <div class="box-body"><div id="guide-viewer-${i}" class="embed-viewer" hidden></div>
      <div class="turns" aria-label="Expanded turns"></div>
      <div class="turns simplified" aria-label="Simplified turns" hidden></div></div>`;
    const viewer = box.querySelector<HTMLElement>('.embed-viewer')!;
    const toggle = box.querySelector('button')!;
    const strip = box.querySelector<HTMLElement>('.turns')!;
    const reduced = box.querySelector<HTMLElement>('.simplified')!;
    const player = compiled.kind === 'player';
    const sequence: EmbedSequence = {
      transform: {inverse: false, mirror: null, simplify: null},
      moves: compiled.moves,
      labels: compiled.labels,
    };
    let mounted: ReturnType<typeof mountViewer> | undefined;
    const scrub = (cursor: number) => {
      expand();
      mounted!.goTo(cursor);
    };
    const paintMoves = (cursor = 0) => {
      const active = player ? cursor : 0;
      const seek = player ? scrub : null;
      const simplifying = sequence.transform.simplify !== null;
      reduced.hidden = !simplifying;
      paintTurnStrip(strip, simplifying ? compiled.labels : sequence.labels, simplifying ? 0 : active, simplifying ? null : seek,
        {empty: "(empty)", dim: simplifying});
      if (simplifying) paintTurnStrip(reduced, sequence.labels, active, seek, {empty: "(empty)"});
      else reduced.replaceChildren();
    };
    const paintToggle = (expanded: boolean) => {
      toggle.setAttribute('aria-expanded', String(expanded));
      toggle.title = expanded ? 'Hide viewer' : 'Show viewer';
      toggle.setAttribute('aria-label', toggle.title);
    };
    paintMoves();
    paintToggle(false);
    const collapse = () => {
      mounted?.dispose();
      mounted = undefined;
      viewer.hidden = true;
      paintMoves();
      paintToggle(false);
    };
    const expand = () => {
      if (mounted) return;
      viewer.hidden = false;
      mounted = mountViewer(viewer, compiled, sequence, paintMoves);
      paintToggle(true);
    };
    toggle.addEventListener('click', () => mounted ? collapse() : expand());
    collapseViewers.push(collapse);
  });

  return () => {
    near?.disconnect();
    seen?.disconnect();
    collapseViewers.forEach(collapse => collapse());
    snapshotter.dispose();
  };
}

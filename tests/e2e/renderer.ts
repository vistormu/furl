import {strict as assert} from 'node:assert';
import type {Page} from 'playwright';
import { NAV } from './kit.mts';
import {analyzeEffect, applyMove, applyMoves, compileComposerText, CUBE_3X3_FAMILIES, SOLVED_3X3, type CubeState3x3} from '../../src/domain/index.ts';

const state = (text: string): CubeState3x3 => {
  const result = compileComposerText(text);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return applyMoves(SOLVED_3X3, result.moves);
};
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

// Bundles the production renderer for the browser; the app itself needs no test hook.
async function renderer(): Promise<string> {
  const bundle = await Bun.build({entrypoints: ['src/renderer/index.ts'], target: 'browser', minify: false});
  assert.ok(bundle.success, 'renderer bundle');
  const code = await bundle.outputs[0]!.text();
  const match = /export\s*\{([^}]*)\};?\s*$/.exec(code);
  assert.ok(match, 'renderer bundle exports');
  const members = match[1]!.split(',').map(s => s.trim()).filter(Boolean).map(s => {
    const [local, , exported] = s.split(/\s+/);
    return `${exported ?? local}: ${local}`;
  });
  return code.replace(/export\s*\{[^}]*\};?\s*$/, '') + `\nwindow.furlRenderer = {${members.join(', ')}};`;
}

export default async function rendererSpec(page: Page, url: string, errors: string[]) {
  await page.goto(url, NAV);
  await page.waitForSelector('#app[data-ready="true"]');
  await page.addScriptTag({content: await renderer()});

  const solved = plain(SOLVED_3X3);
  const afterU = plain(state('U'));
  const afterU2 = plain(state('U2'));
  const analysisU = plain(analyzeEffect(state('U')));
  const analysisU2 = plain(analyzeEffect(state('U2')));
  const R = {family: CUBE_3X3_FAMILIES.indexOf('R'), amount: 1, reversed: false};
  const afterR = plain(applyMove(SOLVED_3X3, R));

  await page.evaluate(({solved}) => {
    const box = document.createElement('div');
    box.id = 'cube-box';
    box.style.cssText = 'position:fixed;left:0;top:0;width:480px;height:480px;background:#fff;z-index:99';
    document.body.append(box);
    const w = window as any;
    w.events = [];
    w.cube = w.furlRenderer.createCubeRenderer({
      container: box, state: solved, pixelRatio: 1,
      onHoverPiece: (id: string | null) => w.events.push(['hover', id]),
      onSelectPiece: (id: string | null) => w.events.push(['select', id]),
    });
    w.alphas = () => {
      const c = document.createElement('canvas');
      c.width = w.cube.canvas.width; c.height = w.cube.canvas.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(w.cube.canvas, 0, 0);
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      const out = {total: data.length / 4, drawn: 0, faded: 0, opaque: 0};
      for (let i = 3; i < data.length; i += 4) {
        const a = data[i]!;
        if (a > 0) out.drawn++;
        if (a >= 60 && a <= 72) out.faded++;
        if (a >= 250) out.opaque++;
      }
      return out;
    };
    w.cube.renderNow();
  }, {solved});

  // 1. WebGL draws the 26 pieces
  const drawn = await page.evaluate(() => (window as any).alphas());
  assert.ok(drawn.drawn > drawn.total * 0.1, `cube pixels drawn: ${drawn.drawn}/${drawn.total}`);
  assert.equal(await page.evaluate(() => (window as any).cube.canvas.parentElement.querySelectorAll('svg').length), 1);

  // 2. rigid layer turn at its midpoint, then the exact endpoint
  const mid = await page.evaluate(({solved, R}) => {
    const c = (window as any).cube;
    c.setTurn({from: solved, move: R, progress: 0.5});
    c.renderNow();
    return {ufr: c.getPieceTransform('CORNERS:0').position, ulf: c.getPieceTransform('CORNERS:3').position, center: c.getPieceTransform('CENTERS:3').position};
  }, {solved, R});
  assert.ok(Math.abs(mid.ufr[0]! - 1) < 1e-6 && Math.abs(mid.ufr[1]! - Math.SQRT2) < 1e-6 && Math.abs(mid.ufr[2]!) < 1e-6, `midpoint ${mid.ufr}`);
  assert.deepEqual(mid.ulf.map(Math.round), [-1, 1, 1]);
  assert.ok(mid.center.every((v: number, i: number) => Math.abs(v - [1, 0, 0][i]!) < 1e-9));
  const animated = await page.evaluate(async ({solved, R}) => {
    const c = (window as any).cube;
    const done = await c.animateTurn(solved, R, 120);
    return {done, state: JSON.parse(JSON.stringify(c.getState())), ufr: c.getPieceTransform('CORNERS:0').position};
  }, {solved, R});
  assert.equal(animated.done, true);
  assert.deepEqual(animated.state, afterR);
  assert.deepEqual(animated.ufr, [1, 1, -1]);

  // 3. camera orbit is independent of the puzzle; tapping selects a stable piece id
  await page.evaluate(({solved}) => { const c = (window as any).cube; c.setState(solved); c.resetCamera(); c.renderNow(); (window as any).events.length = 0; }, {solved});
  const cameraBefore = await page.evaluate(() => (window as any).cube.getCameraPosition());
  await page.mouse.move(240, 240);
  await page.mouse.down();
  await page.mouse.move(300, 200, {steps: 6});
  await page.mouse.move(340, 170, {steps: 6});
  await page.mouse.up();
  const afterDrag = await page.evaluate(() => ({camera: (window as any).cube.getCameraPosition(), state: JSON.parse(JSON.stringify((window as any).cube.getState())), events: (window as any).events.filter((e: unknown[]) => e[0] === 'select')}));
  await page.waitForFunction(() => !(window as any).cube.isCameraMoving());
  const snapped = await page.evaluate(() => { const c = (window as any).cube; const p = c.getCameraPosition(); const l = p.length(); return {p: [p.x / l, p.y / l, p.z / l], len: l}; });
  const canonical = [[1, 1, 1], [1, 1, -1], [1, -1, 1], [1, -1, -1], [-1, 1, 1], [-1, 1, -1], [-1, -1, 1], [-1, -1, -1]].map(v => v.map(x => x / Math.sqrt(3)))
    .concat([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]);
  assert.ok(canonical.some(c => Math.hypot(c[0]! - snapped.p[0]!, c[1]! - snapped.p[1]!, c[2]! - snapped.p[2]!) < 1e-6), `drag release snaps to a canonical angle: ${snapped.p}`);
  assert.ok(Math.hypot(afterDrag.camera.x - cameraBefore.x, afterDrag.camera.y - cameraBefore.y, afterDrag.camera.z - cameraBefore.z) > 0.5, 'camera orbited');
  // the d-pad steps between canonical angles without touching the puzzle
  for (const step of ['right', 'up', 'left', 'down'])
    await page.evaluate(async (step) => {
      const c = (window as any).cube; c.stepCamera(step);
      while (c.isCameraMoving()) await new Promise(r => setTimeout(r, 20));
    }, step);
  const afterPad = await page.evaluate(() => { const c = (window as any).cube; const p = c.getCameraPosition(); const l = p.length(); return {p: [p.x / l, p.y / l, p.z / l], state: JSON.parse(JSON.stringify(c.getState()))}; });
  assert.ok(canonical.some(c => Math.hypot(c[0]! - afterPad.p[0]!, c[1]! - afterPad.p[1]!, c[2]! - afterPad.p[2]!) < 1e-6), 'd-pad lands on a canonical angle');
  assert.deepEqual(afterPad.state, solved);
  assert.deepEqual(afterDrag.state, solved);
  assert.deepEqual(afterDrag.events, [], 'a drag never selects');

  await page.evaluate(() => { (window as any).cube.resetCamera(); (window as any).cube.renderNow(); });
  await page.mouse.click(240, 250);
  const picked = await page.evaluate(() => ({selected: (window as any).cube.getSelectedPiece(), events: (window as any).events.filter((e: unknown[]) => e[0] === 'select'), under: (window as any).cube.pickPiece(240, 250)}));
  assert.match(picked.selected, /^(CORNERS|EDGES|CENTERS):\d+$/);
  assert.equal(picked.under, picked.selected);
  assert.deepEqual(picked.events, [['select', picked.selected]]);
  await page.mouse.click(8, 8);
  assert.equal(await page.evaluate(() => (window as any).cube.getSelectedPiece()), null);

  // 4. analytics: cycle arcs with origin dot, halo and arrowhead; centre rotation arcs; camera culling
  await page.evaluate(({afterU, analysisU}) => {
    const c = (window as any).cube;
    c.setState(afterU);
    c.setAnalytics({analysis: analysisU});
    c.setCameraPosition(new (c.getCameraPosition().constructor)(0.5, 12, 3));
    c.renderNow();
  }, {afterU, analysisU});
  const svg = () => page.evaluate(() => {
    const o = (window as any).cube.overlay as SVGSVGElement;
    const q = (s: string) => [...o.querySelectorAll(s)];
    return {
      cycles: q('g[data-kind="cycle"]').length,
      dots: q('g[data-kind="cycle"] circle').length,
      heads: q('g[data-kind="cycle"] polygon').length,
      halos: q('g[data-kind="cycle"] polyline[stroke="#FFFFFF"]').length,
      cores: q('polyline[stroke="#4E6294"], polygon[fill="#4E6294"]').length,
      focusedCores: q('polyline[stroke="#1A1A2E"], polygon[fill="#1A1A2E"]').length,
      rotations: q('g[data-kind="rotation"]').map(g => g.getAttribute('data-arcs')),
      pointers: q('polyline[data-pointer]').length,
    };
  });
  const top = await svg();
  assert.equal(top.cycles, 2);
  assert.ok(top.dots === 16 && top.heads === 16 && top.halos === 8, JSON.stringify(top));
  assert.ok(top.cores > 0 && top.focusedCores === 0, 'dimmed by default');
  assert.deepEqual(top.rotations, ['1']);
  assert.equal(top.pointers, 0, 'the old straight pointers are gone');

  await page.evaluate(() => { const c = (window as any).cube; c.setCameraPosition(new (c.getCameraPosition().constructor)(0.5, -12, 3)); c.renderNow(); });
  const bottom = await svg();
  assert.equal(bottom.cycles, 0, 'cycles hidden while their path faces away');
  assert.deepEqual(bottom.rotations, []);
  await page.evaluate(() => { const c = (window as any).cube; c.setCameraPosition(new (c.getCameraPosition().constructor)(0.5, 12, 3)); c.renderNow(); });
  assert.equal((await svg()).cycles, 2, 'cycles reappear with the camera');

  // 5. uniform 0.26 fade with focused pieces vivid and arcs in the focused core
  await page.evaluate(() => { const c = (window as any).cube; c.setSelectedPiece('CORNERS:0'); c.renderNow(); });
  const focus = await page.evaluate(() => {
    const c = (window as any).cube;
    return {faded: c.getPieceOpacity('CORNERS:5'), vivid: c.getPieceOpacity('CORNERS:2'), alphas: (window as any).alphas(), svg: c.overlay.querySelectorAll('g[data-focused="true"]').length};
  });
  assert.equal(focus.faded, 0.26);
  assert.equal(focus.vivid, 1);
  assert.ok(focus.alphas.faded > 100, `faded pixels at alpha 0.26: ${focus.alphas.faded}`);
  assert.ok(focus.alphas.opaque > 500, `focused pixels stay opaque: ${focus.alphas.opaque}`);
  assert.ok(focus.svg >= 1);
  // hovering another piece never overrides a locked selection
  await page.mouse.move(240, 250);
  await page.mouse.move(241, 251);
  const locked = await page.evaluate(() => { const c = (window as any).cube; return {hover: (window as any).events.filter((e: unknown[]) => e[0] === 'hover').length, focus: [...c.getFocusSet()].sort()}; });
  assert.ok(locked.hover > 0, 'hover callbacks still fire');
  assert.deepEqual(locked.focus, ['CORNERS:0', 'CORNERS:1', 'CORNERS:2', 'CORNERS:3']);
  const focused = await svg();
  assert.ok(focused.focusedCores > 0);
  assert.equal(focused.cycles, 1, 'locking a corner hides the edge cycle');
  assert.equal(focused.cores, 0, 'locking a piece hides unrelated arrows');
  assert.deepEqual(focused.rotations, [], 'locking a corner hides centre rotation');

  // half turns draw twin arcs
  await page.evaluate(({afterU2, analysisU2}) => { const c = (window as any).cube; c.setSelectedPiece(null); c.setState(afterU2); c.setAnalytics({analysis: analysisU2}); c.renderNow(); }, {afterU2, analysisU2});
  assert.deepEqual((await svg()).rotations, ['2']);

  // 6. labels and stale dimming
  const labelled = await page.evaluate(({afterU}) => {
    const c = (window as any).cube;
    c.setSelectedPiece(null);
    c.setState(afterU);
    c.setStickerLabels({'CORNERS:0/U': 'α'});
    c.renderNow();
    const sticker = c.getStickerPose('CORNERS:0/U'), patch = c.getStickerPose('CORNERS:0/U', true);
    return {sticker, patch, otherPatch: c.getStickerPose('CORNERS:0/R', true), texts: c.overlay.querySelectorAll('text').length};
  }, {afterU});
  assert.ok(labelled.patch, 'label is a 3D patch');
  assert.equal(labelled.otherPatch, null, 'labels belong to a single sticker, not the piece');
  assert.equal(labelled.texts, 0, 'no SVG label');
  // fixed at the dead center of that sticker (in its plane), facing the same way
  const rel = labelled.patch!.position.map((v: number, i: number) => v - labelled.sticker!.position[i]!);
  const along = rel[0]! * labelled.sticker!.normal[0]! + rel[1]! * labelled.sticker!.normal[1]! + rel[2]! * labelled.sticker!.normal[2]!;
  assert.ok(Math.abs(along) < 0.02 && Math.hypot(rel[0]!, rel[1]!, rel[2]!) - Math.abs(along) < 1e-6, `patch centered on its sticker: ${rel}`);
  assert.deepEqual(labelled.patch!.normal.map((v: number) => Math.round(v)), labelled.sticker!.normal.map((v: number) => Math.round(v)));
  // it follows the sticker through a turn: moves with the layer and rotates with it
  const turned = await page.evaluate(({solved, R}) => {
    const c = (window as any).cube;
    c.setState(solved);
    c.setStickerLabels({'CORNERS:0/R': 'β'});
    const before = c.getStickerPose('CORNERS:0/R', true);
    c.setTurn({from: solved, move: R, progress: 0.5});
    c.renderNow();
    return {before, sticker: c.getStickerPose('CORNERS:0/R'), patch: c.getStickerPose('CORNERS:0/R', true)};
  }, {solved, R});
  assert.ok(Math.abs(turned.patch!.position[1]! - turned.before!.position[1]!) > 0.1, 'patch moves with the turning layer');
  assert.ok(Math.hypot(...turned.patch!.position.map((v: number, i: number) => v - turned.sticker!.position[i]!) as [number, number, number]) < 0.02 + 1e-6, 'patch stays on its sticker mid-turn');
  assert.ok(turned.patch!.quaternion.every((v: number, i: number) => Math.abs(v - turned.sticker!.quaternion[i]!) < 1e-9), 'patch rotates with its sticker');
  await page.evaluate(() => { const c = (window as any).cube; c.setTurn(null); c.setStickerLabels({}); c.setStale(true); c.renderNow(); });
  assert.equal(await page.evaluate(() => (window as any).cube.canvas.style.opacity), '0.38');
  assert.equal(await page.evaluate(() => (window as any).cube.canvas.getBoundingClientRect().height), 480);

  // 7. dispose releases everything
  await page.evaluate(() => { (window as any).cube.dispose(); });
  assert.equal(await page.evaluate(() => document.querySelectorAll('#cube-box canvas, #cube-box svg').length), 0);
  assert.deepEqual(errors, []);
}

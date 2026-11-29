import * as D from '../domain/index.ts';
import '../renderer/index.ts'; // registers the puzzle renderers

const cache = new Map<string, string>();

/** The state a puzzle's thumbnails show: its preview notation applied to a solved puzzle. */
export function previewState(puzzle: D.PuzzleDefinition, notation = puzzle.thumbnailSequence) {
  const result = D.compileLibrary([D.composerSource('preview', notation)], 'preview', {catalog: D.defaultCatalog(puzzle)});
  const moves = result.ok ? D.resolveWorkspaceMoves(puzzle, puzzle.defaultPrimitives, puzzle.defaultView, result.moves) : [];
  return puzzle.applyMoves(puzzle.solvedState(), moves);
}

/** A still image of the puzzle from a canonical view (transparent, so the well colour shows through), drawn once and cached. */
export function thumbnail(puzzle: D.PuzzleDefinition, viewId: string): string {
  const key = `${puzzle.id}:${viewId}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:320px;height:240px;pointer-events:none';
  document.body.append(host);
  let url = '';
  try {
    const renderer = puzzle.createRenderer({container: host, state: previewState(puzzle), pixelRatio: 1.5});
    renderer.setCameraView(D.getView(puzzle, viewId).direction);
    renderer.renderNow();
    url = renderer.canvas.toDataURL('image/png');
    renderer.dispose();
  } catch {
    /* no WebGL: the well stays empty */
  } finally {
    host.remove();
  }
  cache.set(key, url);
  return url;
}

export function thumbnailWell(puzzle: D.PuzzleDefinition, viewId: string, background: string): HTMLElement {
  const well = document.createElement('div');
  well.className = 'thumb-well';
  well.style.background = background;
  const url = thumbnail(puzzle, viewId);
  if (url) {
    const img = document.createElement('img');
    img.alt = '';
    img.src = url;
    well.append(img);
  }
  return well;
}

import * as D from '../domain/index.ts';
import '../renderer/index.ts'; // registers the puzzle renderers

const cache = new Map<string, string>();
type ThumbnailOptions = {solved?: boolean; stickerColors?: D.StickerColors};

/** The state a puzzle's thumbnails show: its preview notation applied to a solved puzzle. */
export function previewState(puzzle: D.PuzzleDefinition, notation = puzzle.thumbnailSequence) {
  const result = D.compileLibrary([D.composerSource('preview', notation)], 'preview', {catalog: D.defaultCatalog(puzzle)});
  const moves = result.ok ? D.resolveWorkspaceMoves(puzzle, puzzle.defaultPrimitives, puzzle.defaultView, result.moves) : [];
  return puzzle.applyMoves(puzzle.solvedState(), moves);
}

/** A still image of the puzzle from a canonical view (transparent, so the well colour shows through), drawn once and cached. */
export function thumbnail(puzzle: D.PuzzleDefinition, viewId: string, options?: ThumbnailOptions): string {
  const stickerColors = D.normalizeStickerColors(options?.stickerColors, puzzle.defaultStickerColors);
  const key = JSON.stringify([puzzle.id, viewId, !!options?.solved, stickerColors, D.activePalette().id]);
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:320px;height:240px;pointer-events:none';
  document.body.append(host);
  let url = '';
  try {
    const renderer = puzzle.createRenderer({container: host, state: options?.solved ? puzzle.solvedState() : previewState(puzzle), pixelRatio: 1.5, stickerColors});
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

export function thumbnailWell(puzzle: D.PuzzleDefinition, viewId: string, background: string, options?: ThumbnailOptions): HTMLElement {
  const well = document.createElement('div');
  well.className = 'thumb-well';
  well.style.background = background;
  const url = thumbnail(puzzle, viewId, options);
  if (url) {
    const img = document.createElement('img');
    img.alt = '';
    img.src = url;
    well.append(img);
  }
  return well;
}

export type Snapshot = {readonly image: string; readonly overlay: string};
export type SnapshotRequest = {
  readonly puzzle: D.PuzzleDefinition;
  readonly state: D.PuzzleState;
  readonly viewId: string;
  readonly width: number;
  readonly height: number;
  readonly analysis?: D.PuzzleAnalysis | null;
  readonly stickerColors?: D.StickerColors;
};
export type Snapshotter = {render(request: SnapshotRequest): Snapshot; dispose(): void};

/** The analytics overlay as a standalone SVG image, so a still keeps its arrows. */
export function overlayImage(svg: SVGSVGElement, width: number, height: number): string {
  if (!svg.innerHTML.trim()) return '';
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  clone.removeAttribute('style');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
}

/**
 * Stills for many 3D wells from one offscreen WebGL context per puzzle (the thumbnail pattern, kept alive and resized per
 * request instead of created per image), so a page of embeds costs one context however long it is.
 */
export function createSnapshotter(): Snapshotter {
  const shared = new Map<string, {host: HTMLElement; renderer: D.PuzzleRenderer; colorKey?: string}>();
  return {
    render({puzzle, state, viewId, width, height, analysis, stickerColors}) {
      let slot = shared.get(puzzle.id);
      try {
        if (!slot) {
          const host = document.createElement('div');
          host.style.cssText = 'position:fixed;left:-10000px;top:0;pointer-events:none';
          document.body.append(host);
          try {
            // a new renderer already wears the active palette with no workspace overrides
            slot = {host, renderer: puzzle.createRenderer({container: host, state}), colorKey: JSON.stringify([undefined, D.activePalette().id])};
          } catch (error) {
            host.remove();
            throw error;
          }
          shared.set(puzzle.id, slot);
        }
        const {host, renderer} = slot;
        host.style.width = `${width}px`;
        host.style.height = `${height}px`;
        (renderer as {resize?: () => void}).resize?.();
        renderer.setState(state);
        const colors = D.normalizeStickerColors(stickerColors, puzzle.defaultStickerColors);
        const colorKey = JSON.stringify([colors, D.activePalette().id]);
        if (slot.colorKey !== colorKey) {
          renderer.setStickerColors(colors);
          slot.colorKey = colorKey;
        }
        renderer.setCameraView(D.getView(puzzle, viewId).direction);
        renderer.setAnalytics(analysis ? {analysis} : null);
        renderer.renderNow();
        return {image: renderer.canvas.toDataURL('image/png'), overlay: overlayImage(renderer.overlay, width, height)};
      } catch {
        return {image: '', overlay: ''}; // no WebGL: the well stays empty
      }
    },
    dispose() {
      for (const {host, renderer} of shared.values()) { renderer.dispose(); host.remove(); }
      shared.clear();
    },
  };
}

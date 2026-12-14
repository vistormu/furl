import {expect, test} from 'bun:test';
import * as D from '../../src/domain/index.ts';
import {createSnapshotter, previewState, thumbnail, thumbnailWell} from '../../src/ui/thumbs.ts';

test('solved thumbnails use solved state and cache independently of previews in either order', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const element = () => ({style: {}, append() {}, remove() {}, className: ''});
  Object.defineProperty(globalThis, 'document', {configurable: true, value: {createElement: element, body: element()}});
  try {
    for (const solvedFirst of [true, false]) {
      const states: D.PuzzleState[] = [];
      const puzzle = {...D.CUBE_3X3X3, id: `thumbnail-test-${solvedFirst}`, createRenderer({state}: D.PuzzleRendererOptions) {
        states.push(state!);
        return {setCameraView() {}, renderNow() {}, dispose() {}, canvas: {toDataURL: () => `image-${states.length}`}} as unknown as D.PuzzleRenderer;
      }};
      const view = puzzle.defaultView;
      thumbnailWell(puzzle, view, '#fff', {solved: solvedFirst});
      const second = thumbnail(puzzle, view, {solved: !solvedFirst});
      expect(second).toBe('image-2');
      expect(thumbnail(puzzle, view, {solved: solvedFirst})).toBe('image-1');
      expect(thumbnail(puzzle, view, {solved: !solvedFirst})).toBe('image-2');
      expect(states).toEqual(solvedFirst ? [puzzle.solvedState(), previewState(puzzle)] : [previewState(puzzle), puzzle.solvedState()]);
      expect(states[0]).not.toEqual(states[1]);
    }
  } finally {
    if (original) Object.defineProperty(globalThis, 'document', original);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});

test('thumbnail cache distinguishes palettes and reuses equivalent overrides', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const element = () => ({style: {}, append() {}, remove() {}, className: ''});
  Object.defineProperty(globalThis, 'document', {configurable: true, value: {createElement: element, body: element()}});
  try {
    const palettes: (D.StickerColors | undefined)[] = [];
    const puzzle = {...D.CUBE_3X3X3, id: 'thumbnail-test-colors', createRenderer({stickerColors}: D.PuzzleRendererOptions) {
      palettes.push(stickerColors);
      return {setCameraView() {}, renderNow() {}, dispose() {}, canvas: {toDataURL: () => `image-${palettes.length}`}} as unknown as D.PuzzleRenderer;
    }};
    const view = puzzle.defaultView;
    expect(thumbnail(puzzle, view)).toBe('image-1');
    expect(thumbnail(puzzle, view, {stickerColors: {U: '#123456', F: '#e5489b'}})).toBe('image-2');
    expect(thumbnail(puzzle, view, {stickerColors: {U: '#123456', F: '#9b55d3'}})).toBe('image-3');
    expect(thumbnail(puzzle, view, {stickerColors: {F: '#E5489B', U: '#123456', D: '#f4f4f4'}})).toBe('image-2');
    expect(thumbnail(puzzle, view, {stickerColors: {F: '#2457d6'}})).toBe('image-1');
    expect(palettes).toEqual([undefined, {U: '#123456', F: '#e5489b'}, {U: '#123456', F: '#9b55d3'}]);
  } finally {
    if (original) Object.defineProperty(globalThis, 'document', original);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});

test('snapshotter repaints only when the effective palette changes', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const element = () => ({style: {}, append() {}, remove() {}});
  Object.defineProperty(globalThis, 'document', {configurable: true, value: {createElement: element, body: element()}});
  const snapshotter = createSnapshotter();
  try {
    const updates: (D.StickerColors | undefined)[] = [];
    const puzzle = {...D.CUBE_3X3X3, createRenderer() {
      return {
        setStickerColors(colors?: D.StickerColors) { updates.push(colors); },
        setState() {}, setCameraView() {}, setAnalytics() {}, renderNow() {}, dispose() {},
        canvas: {toDataURL: () => 'cube-image'}, overlay: {innerHTML: ''},
      } as unknown as D.PuzzleRenderer;
    }};
    const render = (stickerColors?: D.StickerColors) => snapshotter.render({
      puzzle, state: puzzle.solvedState(), viewId: puzzle.defaultView, width: 100, height: 100, stickerColors,
    });
    for (const colors of [undefined, {F: '#123456'}, {D: '#f4f4f4', F: '#123456'}, {F: '#654321'}, undefined, {}]) {
      expect(render(colors).image).toBe('cube-image');
    }
    expect(updates).toEqual([{F: '#123456'}, {F: '#654321'}, undefined]);
  } finally {
    snapshotter.dispose();
    if (original) Object.defineProperty(globalThis, 'document', original);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});

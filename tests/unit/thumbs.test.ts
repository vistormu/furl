import {expect, test} from 'bun:test';
import * as D from '../../src/domain/index.ts';
import {previewState, thumbnail, thumbnailWell} from '../../src/ui/thumbs.ts';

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

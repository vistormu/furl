// Tests for the TomZ/mf8 3×4×5 shape-shifting cuboid (`BOX_3X4X5`): registration, geometry, inner-layer quarter turns,
// hidden core centre bases, state-dependent legality, Jaap's 3×4×5 sequences, view mapping, simplification and renderer poses.
import '../../src/domain/builtin.ts';
import {describe, expect, test} from 'bun:test';
import * as THREE from 'three';
import {BOX_3X4X5 as P} from '../../src/domain/boxPuzzle.ts';
import {MECHANISM_3X4X5} from '../../src/domain/boxPieceContract.ts';
import {CUBOID_CATALOG} from '../../src/domain/cuboidCatalog.ts';
import {buildCatalog, getPuzzle, PUZZLE_CATEGORIES, PUZZLES, resolveWorkspaceMoves, validateMoves, type PuzzleState} from '../../src/domain/puzzles.ts';
import type {Move} from '../../src/domain/sequence-types.ts';
import {createBoxVisualSpec} from '../../src/renderer/box.ts';

const fam = (name: string) => P.familyIndex[name]!;
/** Physical move parser matching boxPuzzle.test.ts (`L`, `2L'`, `Uw`, `L2`, ...). */
const parse = (text: string): Move[] => text.trim().split(/\s+/).map(token => {
  const reversed = token.endsWith("'");
  const m = /^(\d?[A-Za-z]w?)(\d?)$/.exec(reversed ? token.slice(0, -1) : token)!;
  return {family: fam(m[1]!), amount: m[2] ? Number(m[2]) : 1, reversed};
});
const play = (text: string, from: PuzzleState = P.solved) => P.applyMoves(from, parse(text));
const poseKey = (state: PuzzleState, id: string) => P.pose(state, id).position.join(',');

describe('3×4×5 registration and geometry', () => {
  test('3×4×5 is a built-in cuboid puzzle outside the generated catalog', () => {
    const d = getPuzzle('3x4x5')!;
    expect(d).toBe(P.definition);
    expect(d.name).toBe('3×4×5');
    expect(d.category).toBe('cuboids');
    expect(PUZZLE_CATEGORIES).toContain(d.category);
    expect(PUZZLES.filter(p => p.id === '3x4x5')).toHaveLength(1);
    expect(CUBOID_CATALOG.some(p => p.definition.id === '3x4x5')).toBe(false);
  });

  test('58 unit pieces (54 surface + 4 internal core centre bases) and 82 reachable cells', () => {
    expect(P.mechanism).toBe(MECHANISM_3X4X5);
    expect(P.pieces).toHaveLength(58);
    expect(P.pieces.filter(p => p.faces.length > 0)).toHaveLength(54);
    expect(P.pieces.filter(p => p.faces.length === 0).map(p => p.id).sort()).toEqual(['dSl', 'dSr', 'uSl', 'uSr']);
    expect(P.pieces.every(p => p.size.join() === '1,1,1')).toBe(true);
    expect(P.cells).toHaveLength(82); // 58 solved + 24 extra (x in ±1.5,±0.5; y in -1,0,1; z in ±2)
    expect(P.cells.slice(58).every(c => Math.abs(c[2]) === 2 && Math.abs(c[1]) <= 1)).toBe(true);
    P.cells.forEach((c, i) => expect(P.slotOf(c)).toBe(i));
  });

  test('quarter-turn families are L, R, 2L, 2R, Lw, Rw and all others are half turns', () => {
    const quarter = P.families.filter(f => f.order === 4).map(f => f.name);
    expect(quarter).toEqual(['R', 'L', 'Rw', 'Lw', '2R', '2L']);
    expect(P.families.filter(f => f.order === 2).every(f => !quarter.includes(f.name))).toBe(true);
  });

  test('thumbnail and hero sequences name default primitives and are playable from solved', () => {
    const d = P.definition;
    for (const text of [d.thumbnailSequence, d.heroSequence]) {
      const catalog = buildCatalog(d, d.defaultPrimitives);
      const moves = text.split(' ').map(token => {
        const reversed = token.endsWith("'");
        const symbol = reversed ? token.slice(0, -1) : token;
        expect(catalog[symbol]).toBeDefined();
        return {family: catalog[symbol]!, amount: 1, reversed};
      });
      expect(validateMoves(d, resolveWorkspaceMoves(d, d.defaultPrimitives, d.defaultView, moves)).ok).toBe(true);
    }
  });
});

describe('3×4×5 mechanics and legality', () => {
  test('every family has its declared order from solved', () => {
    for (const f of P.families) {
      let cur = P.solved;
      for (let k = 1; k <= f.order; k++) {
        cur = P.applyMove(cur, {family: fam(f.name), amount: 1, reversed: false});
        if (k < f.order) expect(P.statesEqual(cur, P.solved)).toBe(false);
      }
      expect(P.statesEqual(cur, P.solved)).toBe(true);
    }
  });

  test('quarter turns of outer L and inner 2L move outer pieces and hidden core centre bases', () => {
    const afterL = play('L');
    expect(P.isCuboid(afterL)).toBe(false);
    expect(poseKey(afterL, 'UFL')).toBe('-1.5,-1,2');
    expect(poseKey(afterL, 'UBL')).toBe('-1.5,1,2');
    expect(poseKey(afterL, 'DFL')).toBe('-1.5,-1,-2');
    expect(poseKey(afterL, 'DBL')).toBe('-1.5,1,-2');

    const after2L = play('2L');
    expect(P.isCuboid(after2L)).toBe(false);
    expect(poseKey(after2L, 'USl')).toBe('-0.5,0,2');
    expect(poseKey(after2L, 'uSl')).toBe('-0.5,0,1');
    expect(poseKey(after2L, 'EFl')).toBe('-0.5,-1,0');
  });

  test('2L F 2L\' swaps a normal front centre with an extended middle-layer centre', () => {
    const state = play("2L F 2L'");
    expect(P.isCuboid(state)).toBe(false);
    // Extended centre (uSl + USl) moved to the right inner front; normal front centre EFr moved into (-0.5, 1, 0)
    expect(poseKey(state, 'uSl')).toBe('0.5,0,1');
    expect(poseKey(state, 'USl')).toBe('0.5,0,2');
    expect(poseKey(state, 'EFr')).toBe('-0.5,1,0');
    expect(P.checkMove(state, parse('U')[0]!).ok).toBe(false);
    expect(P.checkMove(state, parse('F')[0]!).ok).toBe(true);
  });

  test('after L or 2L, U/D/2U/2D are blocked while core turns remain legal', () => {
    for (const setup of ['L', '2L', 'Lw']) {
      const state = play(setup);
      for (const blocked of ['U', 'D', '2U', '2D']) {
        const res = P.checkMove(state, parse(blocked)[0]!);
        expect(res.ok).toBe(false);
      }
      for (const free of ['L', 'R', '2L', '2R', 'Lw', 'Rw', 'F', 'B', 'Uw', 'Dw', 'Fw', 'Bw', 'E', 'S']) {
        expect(P.checkMove(state, parse(free)[0]!).ok).toBe(true);
      }
    }
  });

  test('full revolution U2 is still blocked when top layer is incomplete', () => {
    const result = validateMoves(P.definition, parse('R U2'));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.index).toBe(1);
      expect(result.reason).toContain('U2 cannot turn');
    }
  });

  test('jaap 3×4×5 cuboid-preserving sequences and identities hold', () => {
    // Whole-puzzle slice identities
    expect(P.statesEqual(play('Lw2 Rw2 x'), P.solved)).toBe(true);
    expect(P.statesEqual(play('F B S z'), P.solved)).toBe(true);
    expect(P.statesEqual(play('Uw Dw E y'), P.solved)).toBe(true);

    // Jaap Phase 2 & 3 cuboid-shape sequences (translated from Jaap's hold by +90° about z)
    const cuboidSeqs = [
      "F Uw R' Uw L F L2 Uw R Uw L",
      'Uw L2 F L Uw F L2 F L F L2 Uw L',
      "Dw R Uw L' Dw L Uw R' 2U R Uw L' Dw L Uw R' Dw 2U",
    ];
    for (const seq of cuboidSeqs) {
      const end = play(seq);
      expect(P.isCuboid(end)).toBe(true);
      expect(P.statesEqual(end, P.solved)).toBe(false);
    }

    // Jaap Phase 1 corner fix: 2 corners sticking out front on L, fixed by Uw L' B L B L
    const cornerCase = play("R' F R Uw L' Uw");
    expect(P.isCuboid(cornerCase)).toBe(false);
    expect(P.isCuboid(play("Uw L' B L B L", cornerCase))).toBe(true);

    // Jaap Phase 1 middle-layer edge fix: 2 inner edges sticking out front on 2L, fixed by Uw 2L' B 2L B 2L
    const midEdgeCase = play("2R' F 2R Uw 2L' Uw");
    expect(P.isCuboid(midEdgeCase)).toBe(false);
    expect(P.isCuboid(play("Uw 2L' B 2L B 2L", midEdgeCase))).toBe(true);
  });
});

describe('3×4×5 view mapping, simplification and renderer', () => {
  test('view-relative mapping round-trips on every view', () => {
    const d = P.definition;
    for (const view of d.views) {
      for (const f of P.families) {
        const move: Move = {family: fam(f.name), amount: 1, reversed: false};
        const mapped = d.mapMoveForView(view.id, move);
        expect(d.unmapMoveForView(view.id, mapped)).toEqual(move);
      }
    }
  });

  test('simplify keeps every intermediate turn legal', () => {
    const moves = parse("L 2R F F L' 2R'");
    const simplified = P.simplify(moves);
    expect(validateMoves(P.definition, simplified).ok).toBe(true);
    expect(P.statesEqual(P.applyMoves(P.solved, simplified), P.applyMoves(P.solved, moves))).toBe(true);
  });

  test('renderer computes poses and overlay items cleanly in cuboid and shape-shifted states', () => {
    const spec = createBoxVisualSpec(P);
    const shifted = play("L 2R' F");
    const poses = spec.computePoses(shifted);
    expect(poses.size).toBe(58);
    const analysis = P.analyzeEffect(shifted);
    expect(analysis.identity).toBe(false);
    const items = spec.computeOverlay(analysis, new Set(), new THREE.Vector3(6, 5, 8));
    expect(items.length).toBeGreaterThan(0);
  });
});

test("sticker metadata uses the physical box face colors", () => {
  const expected: Record<string, string> = {U: "#f2c200", D: "#f4f4f4", F: "#d8342c", B: "#f08a00", R: "#1e9e4a", L: "#2457d6"};
  for (const [face, color] of Object.entries(expected)) {
    const pieces = P.pieces.filter(piece => piece.faces.includes(face));
    expect(pieces.length).toBeGreaterThan(0);
    for (const piece of pieces) expect(P.definition.describeSticker(piece.id + "/" + face)?.colorHex).toBe(color);
  }
});

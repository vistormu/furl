// Frozen laws and fixtures of the 2×3×4 box-piece model (issue 0014, docs/shape-shifting.md).
//
// The puzzle is held with the 4-long axis vertical: the 2×3 faces are U and D (half turns only), the 2×4 faces are L and R (quarter turns
// that change the shape), the 3×4 faces are F and B. Batch 1 held it as jaap does (4-long axis along x); this is the same physical puzzle
// turned a quarter about z, and the last block below checks that every batch-1 fixture maps onto its new one under that rotation.
//
// Subjects run through the same laws:
// - `BOX_2X3X4`, the real implementation (its tests fail by design until it follows this orientation);
// - `REFERENCE`, a small independent model written here from jaap's description, which must pass every law, proving the laws consistent;
// - deliberately wrong models, which the laws must reject: every turn always legal; no turn legal out of cuboid shape (so the laws are not
//   satisfied by inverse cancellation alone); pieces spun in place without moving their centres; centres moved right but pieces turned
//   about the wrong axis or in their own frame (so the laws pin where every piece goes and how it is turned).
//
// Only behavior shared by both versions of the physical puzzle is frozen here (see "open" in docs/shape-shifting.md): an outer layer
// never turns while incomplete, the core turns always work, and every turn works in states reached by half turns only.
import {describe, expect, test} from 'bun:test';
import type {BlockedCut, BoxFamilySpec, BoxMoveCheck, BoxPieceSpec, BoxPose, Mat3} from '../../src/domain/boxPieceContract.ts';
import {BOX_2X3X4} from '../../src/domain/boxPuzzle.ts';
import type {PuzzleState} from '../../src/domain/puzzles.ts';
import type {Vec3} from '../../src/domain/rigid.ts';
import type {Move} from '../../src/domain/sequence-types.ts';

// ---- the boundary the laws observe ----

type Subject = {
  readonly pieces: readonly BoxPieceSpec[];
  readonly families: readonly BoxFamilySpec[];
  readonly familyIndex: Readonly<Record<string, number>>;
  readonly solved: PuzzleState;
  readonly poses: (state: PuzzleState) => readonly BoxPose[];
  readonly isCuboid: (state: PuzzleState) => boolean;
  readonly checkMove: (state: PuzzleState, move: Move) => BoxMoveCheck;
  readonly applyMove: (state: PuzzleState, move: Move) => PuzzleState;
  readonly applyMoves: (state: PuzzleState, moves: readonly Move[]) => PuzzleState;
  readonly statesEqual: (a: PuzzleState, b: PuzzleState) => boolean;
};

// ---- frozen tables of the 2×3×4 ----

const XS = [-1, 0, 1] as const;
const YS = [1.5, 0.5, -0.5, -1.5] as const;
const ZS = [0.5, -0.5] as const;
const X_NAME: Readonly<Record<number, string>> = {[-1]: 'L', [0]: 'M', [1]: 'R'};
const Y_NAME: Readonly<Record<number, string>> = {[1.5]: 'U', [0.5]: 'u', [-0.5]: 'd', [-1.5]: 'D'};
const Z_NAME: Readonly<Record<number, string>> = {[0.5]: 'F', [-0.5]: 'B'};

/** Piece ids by home cell, in the order `pieces` lists them: y from top, then z from front, then x from left. */
const PIECE_IDS: readonly string[] = YS.flatMap(y => ZS.flatMap(z => XS.map(x => `${Y_NAME[y]}${Z_NAME[z]}${X_NAME[x]}`)));
const homeOf = (id: string): Vec3 => {
  const y = YS.find(v => Y_NAME[v] === id[0])!, z = ZS.find(v => Z_NAME[v] === id[1])!, x = XS.find(v => X_NAME[v] === id[2])!;
  return [x, y, z];
};
const facesOf = ([x, y, z]: Vec3): string => `${y === 1.5 ? 'U' : y === -1.5 ? 'D' : ''}${z > 0 ? 'F' : 'B'}${x === -1 ? 'L' : x === 1 ? 'R' : ''}`;

const INF = Number.POSITIVE_INFINITY;
type FamilyRow = readonly [name: string, axis: 0 | 1 | 2, dir: 1 | -1, group: BoxFamilySpec['group'], lo: number, hi: number, sign: 1 | -1, order: 2 | 4];
/** Every family of the 2×3×4: the `createCuboidPuzzle(3, 4, 2)` families, with L and R promoted to quarter turns. */
const FAMILY_TABLE: readonly FamilyRow[] = [
  ['U', 1, 1, 'face', 1, INF, -1, 2], ['D', 1, -1, 'face', -INF, -1, 1, 2],
  ['R', 0, 1, 'face', 0.5, INF, -1, 4], ['L', 0, -1, 'face', -INF, -0.5, 1, 4],
  ['F', 2, 1, 'face', 0, INF, -1, 2], ['B', 2, -1, 'face', -INF, 0, 1, 2],
  ['Uw', 1, 1, 'wide', 0, INF, -1, 2], ['Dw', 1, -1, 'wide', -INF, 0, 1, 2],
  ['Rw', 0, 1, 'wide', -0.5, INF, -1, 2], ['Lw', 0, -1, 'wide', -INF, 0.5, 1, 2],
  ['2U', 1, 1, 'inner', 0, 1, -1, 2], ['2D', 1, -1, 'inner', -1, 0, 1, 2],
  ['M', 0, -1, 'slice', -0.5, 0.5, 1, 2],
  ['x', 0, 1, 'rotation', -INF, INF, -1, 2], ['y', 1, 1, 'rotation', -INF, INF, -1, 2], ['z', 2, 1, 'rotation', -INF, INF, -1, 2],
];
const AXES: readonly Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const CORE_FAMILIES = ['L', 'R', 'F', 'B', 'Uw', 'Dw', 'Rw', 'Lw', 'M', 'x', 'y', 'z'] as const;
const OUTER_FAMILIES: Readonly<Record<string, 'U' | 'D'>> = {U: 'U', '2U': 'U', D: 'D', '2D': 'D'};

// ---- small exact math ----

const IDENTITY: Mat3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const clean = (v: number) => v + 0;
const mul = (a: Mat3, b: Mat3): Mat3 =>
  [0, 1, 2].map(i => [0, 1, 2].map(j => clean(a[i]![0] * b[0]![j]! + a[i]![1] * b[1]![j]! + a[i]![2] * b[2]![j]!))) as unknown as Mat3;
const apply = (m: Mat3, v: Vec3): Vec3 => [0, 1, 2].map(i => clean(m[i]![0] * v[0] + m[i]![1] * v[1] + m[i]![2] * v[2])) as unknown as Vec3;
const transpose = (m: Mat3): Mat3 => [0, 1, 2].map(i => [0, 1, 2].map(j => m[j]![i]!)) as unknown as Mat3;
/** Right-handed rotation by `quarters` × 90° about axis `axis`. */
function quarterRotation(axis: 0 | 1 | 2, quarters: number): Mat3 {
  const q = ((quarters % 4) + 4) % 4;
  const c = [1, 0, -1, 0][q]!, s = [0, 1, 0, -1][q]!;
  if (axis === 0) return [[1, 0, 0], [0, c, -s], [0, s, c]];
  if (axis === 1) return [[c, 0, s], [0, 1, 0], [-s, 0, c]];
  return [[c, -s, 0], [s, c, 0], [0, 0, 1]];
}
const sameVec = (a: Vec3, b: Vec3) => a.every((v, i) => Math.abs(v - b[i]!) < 1e-9);
const sameMat = (a: Mat3, b: Mat3) => a.every((row, i) => sameVec(row, b[i]!));
const key = (v: Vec3) => v.map(c => c.toFixed(1)).join(',');
const turnCount = (move: Move, order: number) => (((move.reversed ? -move.amount : move.amount) % order) + order) % order;
/** The rotation one move applies to the pieces it carries, from the frozen family table. */
const turnMatrix = (f: BoxFamilySpec, move: Move) => quarterRotation(f.axisIndex, (turnCount(move, f.order) * f.sign * 4) / f.order);
const carries = (f: BoxFamilySpec, p: Vec3) => p[f.axisIndex] > f.range[0] && p[f.axisIndex] < f.range[1];

// ---- the reference model (variant with identical internal pieces; see docs/shape-shifting.md) ----

type RefState = {readonly position: readonly Vec3[]; readonly rotation: readonly Mat3[]};
const asRef = (s: PuzzleState) => s as unknown as RefState;
const asPuzzleState = (s: RefState) => s as unknown as PuzzleState;

const PIECES: readonly BoxPieceSpec[] = PIECE_IDS.map(id => ({id, home: homeOf(id), size: [1, 1, 1] as Vec3, faces: facesOf(homeOf(id))}));
const FAMILIES: readonly BoxFamilySpec[] = FAMILY_TABLE.map(([name, axis, dir, group, lo, hi, sign, order]) => ({
  name, id: order === 4 ? name : `${name}2`, description: name, axisIndex: axis, axisVec: AXES[axis]!,
  orientVec: AXES[axis]!.map(v => clean(v * dir)) as unknown as Vec3, group, range: [lo, hi] as const, sign, order,
}));
const FAMILY_INDEX: Readonly<Record<string, number>> = Object.fromEntries(FAMILIES.map((f, i) => [f.name, i]));
const SOLVED_CELLS = new Set(PIECES.map(p => key(p.home)));

const isCore = (p: Vec3) => Math.abs(p[1]) < 1 && Math.abs(p[2]) < 1;
/** The core cell an outer piece leans on: the neighbour one step toward the core along the axis it sticks out on. */
const inward = (p: Vec3): Vec3 => (Math.abs(p[1]) > 1 ? [p[0], Math.sign(p[1]) * 0.5, p[2]] : [p[0], p[1], Math.sign(p[2]) * 0.5]);
/** An outer layer (the y = ±1.5 slab of the solved shape) is complete when all six of its cells hold a piece. */
const outerLayerComplete = (positions: readonly Vec3[], side: 'U' | 'D') =>
  positions.filter(p => Math.abs(p[1] - (side === 'U' ? 1.5 : -1.5)) < 1e-9).length === 6;

/**
 * Bodies that turn as one: a piece of a complete outer layer alone; otherwise every outer piece together with the core piece it leans on.
 * Returns piece-index groups.
 */
function bodies(positions: readonly Vec3[]): number[][] {
  const complete = {U: outerLayerComplete(positions, 'U'), D: outerLayerComplete(positions, 'D')};
  const at = new Map(positions.map((p, i) => [key(p), i]));
  const owner = positions.map((_, i) => i);
  positions.forEach((p, i) => {
    if (isCore(p)) return;
    if (Math.abs(p[1]) > 1 && complete[p[1] > 0 ? 'U' : 'D']) return;
    const core = at.get(key(inward(p)));
    if (core === undefined) throw new Error(`outer piece at ${key(p)} has nothing to lean on`);
    owner[i] = core;
  });
  const groups = new Map<number, number[]>();
  owner.forEach((o, i) => groups.set(o, [...(groups.get(o) ?? []), i]));
  return [...groups.values()];
}

function referenceCheck(state: PuzzleState, move: Move): BoxMoveCheck {
  const spec = FAMILIES[move.family];
  if (!spec) throw new RangeError(`unknown family ${move.family}`);
  if (turnCount(move, spec.order) === 0) return {ok: true};
  const {position} = asRef(state);
  const blocked: BlockedCut[] = [];
  for (const offset of spec.range.filter(Number.isFinite)) {
    const split = bodies(position).filter(body => {
      const lo = Math.min(...body.map(i => position[i]![spec.axisIndex] - 0.5)), hi = Math.max(...body.map(i => position[i]![spec.axisIndex] + 0.5));
      return lo < offset - 1e-9 && hi > offset + 1e-9;
    });
    if (split.length > 0) blocked.push({plane: {axisIndex: spec.axisIndex, offset}, split: split.flat().map(i => PIECE_IDS[i]!).sort()});
  }
  return blocked.length === 0 ? {ok: true} : {ok: false, reason: `the cut of ${spec.id} would split ${blocked[0]!.split.join(' ')}`, blocked};
}

/** How a turn moves one carried piece: the rotation `r` takes its centre `p` and its rotation `m`. Wrong models replace this. */
type PieceTurn = (r: Mat3, p: Vec3, m: Mat3, family: number) => {readonly position: Vec3; readonly rotation: Mat3};
const RIGHT_PIECE_TURN: PieceTurn = (r, p, m) => ({position: apply(r, p), rotation: mul(r, m)});

/** Turns regardless of legality, and asserts the turned pieces land in free cells. */
function referenceTurn(state: PuzzleState, move: Move, pieceTurn: PieceTurn = RIGHT_PIECE_TURN): PuzzleState {
  const spec = FAMILIES[move.family];
  if (!spec) throw new RangeError(`unknown family ${move.family}`);
  const r = turnMatrix(spec, move);
  const {position, rotation} = asRef(state);
  const turned = position.map((p, i) => (carries(spec, p) ? pieceTurn(r, p, rotation[i]!, move.family) : {position: p, rotation: rotation[i]!}));
  const next: RefState = {position: turned.map(t => t.position), rotation: turned.map(t => t.rotation)};
  if (new Set(next.position.map(key)).size !== PIECES.length) throw new Error(`${spec.id} turned a piece into an occupied cell`);
  return asPuzzleState(next);
}

class IllegalMove extends RangeError {
  constructor(readonly index: number, readonly move: Move, readonly reason: string) {
    super(`move ${index + 1} is blocked: ${reason}`);
  }
}

function makeModel(check: (state: PuzzleState, move: Move) => BoxMoveCheck, pieceTurn: PieceTurn = RIGHT_PIECE_TURN): Subject {
  const turn = (state: PuzzleState, move: Move) => referenceTurn(state, move, pieceTurn);
  return {
    pieces: PIECES,
    families: FAMILIES,
    familyIndex: FAMILY_INDEX,
    solved: asPuzzleState({position: PIECES.map(p => p.home), rotation: PIECES.map(() => IDENTITY)}),
    poses: state => asRef(state).position.map((position, i) => ({position, rotation: asRef(state).rotation[i]!})),
    isCuboid: state => asRef(state).position.every(p => SOLVED_CELLS.has(key(p))),
    checkMove: check,
    applyMove: (state, move) => {
      const c = check(state, move);
      if (!c.ok) throw new IllegalMove(0, move, c.reason);
      return turn(state, move);
    },
    applyMoves: (state, moves) => moves.reduce((cur, m, index) => {
      const c = check(cur, m);
      if (!c.ok) throw new IllegalMove(index, m, c.reason);
      return turn(cur, m);
    }, state),
    statesEqual: (a, b) => asRef(a).position.every((p, i) => sameVec(p, asRef(b).position[i]!) && sameMat(asRef(a).rotation[i]!, asRef(b).rotation[i]!)),
  };
}

const REFERENCE = makeModel(referenceCheck);
/** Wrong: lets every turn through, so outer layers turn while welded to the core. */
const WRONG_ALWAYS_LEGAL = makeModel(() => ({ok: true}));
/** Wrong: freezes the puzzle as soon as it leaves cuboid shape, so it can never be restored. */
const WRONG_STUCK_OUT_OF_SHAPE = makeModel((state, move) =>
  REFERENCE.isCuboid(state) ? referenceCheck(state, move) : {ok: false, reason: 'out of shape', blocked: []});
/** Wrong (review finding 1): the pieces of the families in `only` spin in place, centres unmoved; other families turn correctly. */
const wrongSpinInPlace = (only: readonly number[]) =>
  makeModel(referenceCheck, (r, p, m, family) => (only.includes(family) ? {position: p, rotation: mul(r, m)} : RIGHT_PIECE_TURN(r, p, m, family)));
/** Wrong: the pieces of the families in `only` go to the right centres but each turns by the same angle about the next axis. */
const wrongPieceTurn = (only: readonly number[]) =>
  makeModel(referenceCheck, (r, p, m, family) => {
    if (!only.includes(family)) return RIGHT_PIECE_TURN(r, p, m, family);
    const f = FAMILIES[family]!;
    const quarters = [1, 2, 3].find(q => sameMat(quarterRotation(f.axisIndex, q), r))!;
    return {position: apply(r, p), rotation: mul(quarterRotation(((f.axisIndex + 1) % 3) as 0 | 1 | 2, quarters), m)};
  });
/** Wrong: pieces are turned in their own frame (`m·r` instead of `r·m`); it differs from the mechanism only once pieces are turned. */
const WRONG_COMPOSITION = makeModel(referenceCheck, (r, p, m) => ({position: apply(r, p), rotation: mul(m, r)}));
const ALL_FAMILIES = FAMILIES.map((_, i) => i);

// ---- notation helpers (furl layer notation; see docs/shape-shifting.md for jaap's letters) ----

/** `L`, `L'`, `L2` for quarter-turn families; `U2`, `Uw2`, `2U2`, `M2`, `x2` (or `U2'`) for half-turn families. */
function parse(subject: Subject, text: string): Move[] {
  return text.trim().split(/\s+/).filter(Boolean).map(token => {
    const m = /^(\d?[A-Za-z]w?)(\d?)('?)$/.exec(token);
    if (!m) throw new Error(`bad token ${token}`);
    const family = subject.familyIndex[m[1]!];
    if (family === undefined) throw new Error(`unknown family ${m[1]}`);
    const order = subject.families[family]!.order;
    const written = m[2] ? Number(m[2]) : 1;
    if (order === 2 && written !== 2) throw new Error(`${token}: ${m[1]} turns by half turns only, write ${m[1]}2`);
    return {family, amount: order === 2 ? 1 : written, reversed: m[3] === "'"};
  });
}
const inverse = (m: Move): Move => ({...m, reversed: !m.reversed});
const play = (subject: Subject, text: string, from: PuzzleState = subject.solved) => subject.applyMoves(from, parse(subject, text));
/** Every distinct turn: L, L2, L', R, R2, R', and one half turn of each other family. */
const allTurns = (subject: Subject): Move[] =>
  subject.families.flatMap((f, family) => (f.order === 4 ? [1, 2, 3].map(amount => ({family, amount, reversed: false})) : [{family, amount: 1, reversed: false}]));

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
/** States reached by random legal walks (the subject decides legality), plus every state at the start of each walk step. */
function sampleStates(subject: Subject, walks = 12, length = 40): PuzzleState[] {
  const states: PuzzleState[] = [subject.solved];
  for (let w = 0; w < walks; w++) {
    const next = rng(1000 + w);
    let state = subject.solved;
    for (let i = 0; i < length; i++) {
      const legal = allTurns(subject).filter(m => subject.checkMove(state, m).ok);
      if (legal.length === 0) break;
      state = subject.applyMove(state, legal[Math.floor(next() * legal.length)]!);
      states.push(state);
    }
  }
  return states;
}
/** States reached by the reference's legal walks, replayed on the subject (so wrong subjects are judged on the real reachable set). */
function referenceWalks(walks = 12, length = 40): string[] {
  const out: string[] = [];
  for (let w = 0; w < walks; w++) {
    const next = rng(5000 + w);
    let state = REFERENCE.solved;
    const moves: Move[] = [];
    for (let i = 0; i < length; i++) {
      const legal = allTurns(REFERENCE).filter(m => REFERENCE.checkMove(state, m).ok);
      const m = legal[Math.floor(next() * legal.length)]!;
      state = REFERENCE.applyMove(state, m);
      moves.push(m);
    }
    out.push(format(moves));
  }
  return out;
}
function format(moves: readonly Move[]): string {
  return moves.map(m => {
    const f = FAMILIES[m.family]!;
    if (f.order === 2) return `${f.name}2`;
    const t = turnCount(m, 4);
    return t === 1 ? f.name : t === 2 ? `${f.name}2` : `${f.name}'`;
  }).join(' ');
}

const poseOf = (subject: Subject, state: PuzzleState, id: string): BoxPose => {
  const i = subject.pieces.findIndex(p => p.id === id);
  if (i < 0) throw new Error(`no piece ${id}`);
  return subject.poses(state)[i]!;
};
const occupied = (subject: Subject, state: PuzzleState) => new Set(subject.poses(state).map(p => key(p.position)));
const outerComplete = (subject: Subject, state: PuzzleState, side: 'U' | 'D') =>
  subject.poses(state).filter(p => Math.abs(p.position[1] - (side === 'U' ? 1.5 : -1.5)) < 1e-9).length === 6;

// ---- laws: each returns the violations it finds (empty means the law holds) ----

type Law = (subject: Subject) => string[];

const solvedLaw: Law = s => {
  const bad: string[] = [];
  if (s.pieces.map(p => p.id).join(' ') !== PIECE_IDS.join(' ')) bad.push(`piece ids ${s.pieces.map(p => p.id).join(' ')}`);
  s.pieces.forEach((p, i) => {
    if (!sameVec(p.home, homeOf(p.id))) bad.push(`${p.id} home ${key(p.home)}`);
    if (!sameVec(p.size, [1, 1, 1])) bad.push(`${p.id} size ${key(p.size)}`);
    if ([...p.faces].sort().join('') !== [...facesOf(homeOf(p.id))].sort().join('')) bad.push(`${p.id} faces ${p.faces}`);
    const pose = s.poses(s.solved)[i]!;
    if (!sameVec(pose.position, p.home) || !sameMat(pose.rotation, IDENTITY)) bad.push(`${p.id} not home in the solved state`);
  });
  if (!s.isCuboid(s.solved)) bad.push('solved state is not cuboid');
  return bad;
};

const familyLaw: Law = s => {
  const bad: string[] = [];
  const names = s.families.map(f => f.name).join(' ');
  if (names !== FAMILY_TABLE.map(r => r[0]).join(' ')) bad.push(`families ${names}`);
  for (const [name, axis, dir, group, lo, hi, sign, order] of FAMILY_TABLE) {
    const f = s.families[s.familyIndex[name] ?? -1];
    if (!f) continue;
    if (f.order !== order) bad.push(`${name} order ${f.order}, want ${order}`);
    if (f.id !== (order === 4 ? name : `${name}2`)) bad.push(`${name} id ${f.id}`);
    if (f.axisIndex !== axis || f.sign !== sign || f.group !== group || !sameVec(f.orientVec, AXES[axis]!.map(v => clean(v * dir)) as unknown as Vec3))
      bad.push(`${name} axis, sign, group or orientation`);
    if (f.range[0] !== lo || f.range[1] !== hi) bad.push(`${name} range ${f.range.join('..')}`);
  }
  return bad;
};

/** From the solved state every turn is legal (both versions of the puzzle). */
const solvedAllLegalLaw: Law = s => allTurns(s).filter(m => !s.checkMove(s.solved, m).ok).map(m => `${format([m])} blocked when solved`);

/** A turn repeated its order times is the identity; fewer repetitions are not (checked from the solved state). */
const orderLaw: Law = s => {
  const bad: string[] = [];
  s.families.forEach((f, family) => {
    let state = s.solved;
    for (let k = 1; k <= f.order; k++) {
      state = s.applyMove(state, {family, amount: 1, reversed: false});
      if (s.statesEqual(state, s.solved) !== (k === f.order)) bad.push(`${f.name} repeated ${k} times`);
    }
  });
  return bad;
};

/** In every reachable state, every legal turn is undone by its inverse, which is legal right after it. */
const inverseLaw: Law = s => {
  const bad: string[] = [];
  for (const state of sampleStates(s, 6, 30)) {
    for (const m of allTurns(s)) {
      if (!s.checkMove(state, m).ok) continue;
      const after = s.applyMove(state, m);
      if (!s.checkMove(after, inverse(m)).ok) { bad.push(`${format([m])} cannot be undone`); continue; }
      if (!s.statesEqual(s.applyMove(after, inverse(m)), state)) bad.push(`${format([m])} then its inverse is not the identity`);
    }
  }
  return bad;
};

/** The core turns (L R F B Uw Dw Rw Lw M and rotations) are legal in every reachable state: off shape it acts like a 2×2×3. */
const coreAlwaysLegalLaw: Law = s => {
  const bad: string[] = [];
  for (const text of referenceWalks()) {
    let state = s.solved;
    for (const m of parse(s, text)) {
      for (const name of CORE_FAMILIES) {
        const family = s.familyIndex[name]!;
        const c = s.checkMove(state, {family, amount: 1, reversed: false});
        if (!c.ok) bad.push(`${name} blocked (${c.reason})`);
      }
      if (!s.checkMove(state, m).ok) break;
      state = s.applyMove(state, m);
    }
  }
  return bad;
};

/** U, 2U, D, 2D never turn while their outer layer is incomplete, in any reachable state, and the block names the cut. */
const incompleteOuterBlockedLaw: Law = s => {
  const bad: string[] = [];
  for (const text of referenceWalks()) {
    let state = s.solved;
    for (const m of parse(s, text)) {
      for (const [name, side] of Object.entries(OUTER_FAMILIES)) {
        if (outerComplete(s, state, side)) continue;
        const c = s.checkMove(state, {family: s.familyIndex[name]!, amount: 1, reversed: false});
        const offset = side === 'U' ? 1 : -1;
        if (c.ok) bad.push(`${name}2 allowed with the ${side} layer incomplete`);
        else if (!c.blocked.some(b => b.plane.axisIndex === 1 && b.plane.offset === offset && b.split.length > 0)) bad.push(`${name}2 blocked without the y = ${offset} cut`);
      }
      if (!s.checkMove(state, m).ok) break;
      state = s.applyMove(state, m);
    }
  }
  return bad;
};

/** States reached by half turns only stay cuboid and allow every turn (both versions of the puzzle). */
const halfTurnStatesLaw: Law = s => {
  const bad: string[] = [];
  const next = rng(77);
  const halves = allTurns(s).filter(m => s.families[m.family]!.order === 2 || m.amount === 2);
  for (let w = 0; w < 6; w++) {
    let state = s.solved;
    for (let i = 0; i < 30; i++) {
      const m = halves[Math.floor(next() * halves.length)]!;
      if (!s.checkMove(state, m).ok) { bad.push(`${format([m])} blocked after half turns`); break; }
      state = s.applyMove(state, m);
      if (!s.isCuboid(state)) bad.push('half turns left cuboid shape');
    }
  }
  return bad;
};

/**
 * Exact poses one turn from the solved state: a half turn of every family, and the quarter turns of L and R. `to` gives each carried
 * piece's new centre; every carried piece takes `rotation`; every other piece stays home with the identity. Written from the mechanism
 * (a half turn about an axis negates the other two coordinates; `L` is +90° about +x, (x, y, z) -> (x, -z, y); `R` is -90°), not from a
 * model's output; the reference block re-derives every entry from those formulas.
 */
const TURN_FIXTURES: Readonly<Record<string, {readonly rotation: Mat3; readonly to: Readonly<Record<string, Vec3>>}>> = {
  U2: {rotation: [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], to: {
    UFL: [1, 1.5, -0.5], UFM: [0, 1.5, -0.5], UFR: [-1, 1.5, -0.5], UBL: [1, 1.5, 0.5], UBM: [0, 1.5, 0.5], UBR: [-1, 1.5, 0.5],
  }},
  D2: {rotation: [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], to: {
    DFL: [1, -1.5, -0.5], DFM: [0, -1.5, -0.5], DFR: [-1, -1.5, -0.5], DBL: [1, -1.5, 0.5], DBM: [0, -1.5, 0.5], DBR: [-1, -1.5, 0.5],
  }},
  R: {rotation: [[1, 0, 0], [0, 0, 1], [0, -1, 0]], to: {
    UFR: [1, 0.5, -1.5], UBR: [1, -0.5, -1.5], uFR: [1, 0.5, -0.5], uBR: [1, -0.5, -0.5], dFR: [1, 0.5, 0.5], dBR: [1, -0.5, 0.5],
    DFR: [1, 0.5, 1.5], DBR: [1, -0.5, 1.5],
  }},
  R2: {rotation: [[1, 0, 0], [0, -1, 0], [0, 0, -1]], to: {
    UFR: [1, -1.5, -0.5], UBR: [1, -1.5, 0.5], uFR: [1, -0.5, -0.5], uBR: [1, -0.5, 0.5], dFR: [1, 0.5, -0.5], dBR: [1, 0.5, 0.5],
    DFR: [1, 1.5, -0.5], DBR: [1, 1.5, 0.5],
  }},
  "R'": {rotation: [[1, 0, 0], [0, 0, -1], [0, 1, 0]], to: {
    UFR: [1, -0.5, 1.5], UBR: [1, 0.5, 1.5], uFR: [1, -0.5, 0.5], uBR: [1, 0.5, 0.5], dFR: [1, -0.5, -0.5], dBR: [1, 0.5, -0.5],
    DFR: [1, -0.5, -1.5], DBR: [1, 0.5, -1.5],
  }},
  L: {rotation: [[1, 0, 0], [0, 0, -1], [0, 1, 0]], to: {
    UFL: [-1, -0.5, 1.5], UBL: [-1, 0.5, 1.5], uFL: [-1, -0.5, 0.5], uBL: [-1, 0.5, 0.5], dFL: [-1, -0.5, -0.5], dBL: [-1, 0.5, -0.5],
    DFL: [-1, -0.5, -1.5], DBL: [-1, 0.5, -1.5],
  }},
  L2: {rotation: [[1, 0, 0], [0, -1, 0], [0, 0, -1]], to: {
    UFL: [-1, -1.5, -0.5], UBL: [-1, -1.5, 0.5], uFL: [-1, -0.5, -0.5], uBL: [-1, -0.5, 0.5], dFL: [-1, 0.5, -0.5], dBL: [-1, 0.5, 0.5],
    DFL: [-1, 1.5, -0.5], DBL: [-1, 1.5, 0.5],
  }},
  "L'": {rotation: [[1, 0, 0], [0, 0, 1], [0, -1, 0]], to: {
    UFL: [-1, 0.5, -1.5], UBL: [-1, -0.5, -1.5], uFL: [-1, 0.5, -0.5], uBL: [-1, -0.5, -0.5], dFL: [-1, 0.5, 0.5], dBL: [-1, -0.5, 0.5],
    DFL: [-1, 0.5, 1.5], DBL: [-1, -0.5, 1.5],
  }},
  F2: {rotation: [[-1, 0, 0], [0, -1, 0], [0, 0, 1]], to: {
    UFL: [1, -1.5, 0.5], UFM: [0, -1.5, 0.5], UFR: [-1, -1.5, 0.5], uFL: [1, -0.5, 0.5], uFM: [0, -0.5, 0.5], uFR: [-1, -0.5, 0.5],
    dFL: [1, 0.5, 0.5], dFM: [0, 0.5, 0.5], dFR: [-1, 0.5, 0.5], DFL: [1, 1.5, 0.5], DFM: [0, 1.5, 0.5], DFR: [-1, 1.5, 0.5],
  }},
  B2: {rotation: [[-1, 0, 0], [0, -1, 0], [0, 0, 1]], to: {
    UBL: [1, -1.5, -0.5], UBM: [0, -1.5, -0.5], UBR: [-1, -1.5, -0.5], uBL: [1, -0.5, -0.5], uBM: [0, -0.5, -0.5], uBR: [-1, -0.5, -0.5],
    dBL: [1, 0.5, -0.5], dBM: [0, 0.5, -0.5], dBR: [-1, 0.5, -0.5], DBL: [1, 1.5, -0.5], DBM: [0, 1.5, -0.5], DBR: [-1, 1.5, -0.5],
  }},
  Uw2: {rotation: [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], to: {
    UFL: [1, 1.5, -0.5], UFM: [0, 1.5, -0.5], UFR: [-1, 1.5, -0.5], UBL: [1, 1.5, 0.5], UBM: [0, 1.5, 0.5], UBR: [-1, 1.5, 0.5],
    uFL: [1, 0.5, -0.5], uFM: [0, 0.5, -0.5], uFR: [-1, 0.5, -0.5], uBL: [1, 0.5, 0.5], uBM: [0, 0.5, 0.5], uBR: [-1, 0.5, 0.5],
  }},
  Dw2: {rotation: [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], to: {
    dFL: [1, -0.5, -0.5], dFM: [0, -0.5, -0.5], dFR: [-1, -0.5, -0.5], dBL: [1, -0.5, 0.5], dBM: [0, -0.5, 0.5], dBR: [-1, -0.5, 0.5],
    DFL: [1, -1.5, -0.5], DFM: [0, -1.5, -0.5], DFR: [-1, -1.5, -0.5], DBL: [1, -1.5, 0.5], DBM: [0, -1.5, 0.5], DBR: [-1, -1.5, 0.5],
  }},
  Rw2: {rotation: [[1, 0, 0], [0, -1, 0], [0, 0, -1]], to: {
    UFM: [0, -1.5, -0.5], UFR: [1, -1.5, -0.5], UBM: [0, -1.5, 0.5], UBR: [1, -1.5, 0.5], uFM: [0, -0.5, -0.5], uFR: [1, -0.5, -0.5],
    uBM: [0, -0.5, 0.5], uBR: [1, -0.5, 0.5], dFM: [0, 0.5, -0.5], dFR: [1, 0.5, -0.5], dBM: [0, 0.5, 0.5], dBR: [1, 0.5, 0.5],
    DFM: [0, 1.5, -0.5], DFR: [1, 1.5, -0.5], DBM: [0, 1.5, 0.5], DBR: [1, 1.5, 0.5],
  }},
  Lw2: {rotation: [[1, 0, 0], [0, -1, 0], [0, 0, -1]], to: {
    UFL: [-1, -1.5, -0.5], UFM: [0, -1.5, -0.5], UBL: [-1, -1.5, 0.5], UBM: [0, -1.5, 0.5], uFL: [-1, -0.5, -0.5], uFM: [0, -0.5, -0.5],
    uBL: [-1, -0.5, 0.5], uBM: [0, -0.5, 0.5], dFL: [-1, 0.5, -0.5], dFM: [0, 0.5, -0.5], dBL: [-1, 0.5, 0.5], dBM: [0, 0.5, 0.5],
    DFL: [-1, 1.5, -0.5], DFM: [0, 1.5, -0.5], DBL: [-1, 1.5, 0.5], DBM: [0, 1.5, 0.5],
  }},
  "2U2": {rotation: [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], to: {
    uFL: [1, 0.5, -0.5], uFM: [0, 0.5, -0.5], uFR: [-1, 0.5, -0.5], uBL: [1, 0.5, 0.5], uBM: [0, 0.5, 0.5], uBR: [-1, 0.5, 0.5],
  }},
  "2D2": {rotation: [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], to: {
    dFL: [1, -0.5, -0.5], dFM: [0, -0.5, -0.5], dFR: [-1, -0.5, -0.5], dBL: [1, -0.5, 0.5], dBM: [0, -0.5, 0.5], dBR: [-1, -0.5, 0.5],
  }},
  M2: {rotation: [[1, 0, 0], [0, -1, 0], [0, 0, -1]], to: {
    UFM: [0, -1.5, -0.5], UBM: [0, -1.5, 0.5], uFM: [0, -0.5, -0.5], uBM: [0, -0.5, 0.5], dFM: [0, 0.5, -0.5], dBM: [0, 0.5, 0.5],
    DFM: [0, 1.5, -0.5], DBM: [0, 1.5, 0.5],
  }},
  x2: {rotation: [[1, 0, 0], [0, -1, 0], [0, 0, -1]], to: {
    UFL: [-1, -1.5, -0.5], UFM: [0, -1.5, -0.5], UFR: [1, -1.5, -0.5], UBL: [-1, -1.5, 0.5], UBM: [0, -1.5, 0.5], UBR: [1, -1.5, 0.5],
    uFL: [-1, -0.5, -0.5], uFM: [0, -0.5, -0.5], uFR: [1, -0.5, -0.5], uBL: [-1, -0.5, 0.5], uBM: [0, -0.5, 0.5], uBR: [1, -0.5, 0.5],
    dFL: [-1, 0.5, -0.5], dFM: [0, 0.5, -0.5], dFR: [1, 0.5, -0.5], dBL: [-1, 0.5, 0.5], dBM: [0, 0.5, 0.5], dBR: [1, 0.5, 0.5],
    DFL: [-1, 1.5, -0.5], DFM: [0, 1.5, -0.5], DFR: [1, 1.5, -0.5], DBL: [-1, 1.5, 0.5], DBM: [0, 1.5, 0.5], DBR: [1, 1.5, 0.5],
  }},
  y2: {rotation: [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], to: {
    UFL: [1, 1.5, -0.5], UFM: [0, 1.5, -0.5], UFR: [-1, 1.5, -0.5], UBL: [1, 1.5, 0.5], UBM: [0, 1.5, 0.5], UBR: [-1, 1.5, 0.5],
    uFL: [1, 0.5, -0.5], uFM: [0, 0.5, -0.5], uFR: [-1, 0.5, -0.5], uBL: [1, 0.5, 0.5], uBM: [0, 0.5, 0.5], uBR: [-1, 0.5, 0.5],
    dFL: [1, -0.5, -0.5], dFM: [0, -0.5, -0.5], dFR: [-1, -0.5, -0.5], dBL: [1, -0.5, 0.5], dBM: [0, -0.5, 0.5], dBR: [-1, -0.5, 0.5],
    DFL: [1, -1.5, -0.5], DFM: [0, -1.5, -0.5], DFR: [-1, -1.5, -0.5], DBL: [1, -1.5, 0.5], DBM: [0, -1.5, 0.5], DBR: [-1, -1.5, 0.5],
  }},
  z2: {rotation: [[-1, 0, 0], [0, -1, 0], [0, 0, 1]], to: {
    UFL: [1, -1.5, 0.5], UFM: [0, -1.5, 0.5], UFR: [-1, -1.5, 0.5], UBL: [1, -1.5, -0.5], UBM: [0, -1.5, -0.5], UBR: [-1, -1.5, -0.5],
    uFL: [1, -0.5, 0.5], uFM: [0, -0.5, 0.5], uFR: [-1, -0.5, 0.5], uBL: [1, -0.5, -0.5], uBM: [0, -0.5, -0.5], uBR: [-1, -0.5, -0.5],
    dFL: [1, 0.5, 0.5], dFM: [0, 0.5, 0.5], dFR: [-1, 0.5, 0.5], dBL: [1, 0.5, -0.5], dBM: [0, 0.5, -0.5], dBR: [-1, 0.5, -0.5],
    DFL: [1, 1.5, 0.5], DFM: [0, 1.5, 0.5], DFR: [-1, 1.5, 0.5], DBL: [1, 1.5, -0.5], DBM: [0, 1.5, -0.5], DBR: [-1, 1.5, -0.5],
  }},
};
/** Exact poses after `L F2` from solved, for every piece not home with the identity: pins how a second turn composes with the first. */
const L_F2_POSES: Readonly<Record<string, readonly [Vec3, Mat3]>> = {
  UFL: [[1, 0.5, 1.5], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]]],
  UFM: [[0, -1.5, 0.5], [[-1, 0, 0], [0, -1, 0], [0, 0, 1]]],
  UFR: [[-1, -1.5, 0.5], [[-1, 0, 0], [0, -1, 0], [0, 0, 1]]],
  UBL: [[1, -0.5, 1.5], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]]],
  uFL: [[1, 0.5, 0.5], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]]],
  uFM: [[0, -0.5, 0.5], [[-1, 0, 0], [0, -1, 0], [0, 0, 1]]],
  uFR: [[-1, -0.5, 0.5], [[-1, 0, 0], [0, -1, 0], [0, 0, 1]]],
  uBL: [[1, -0.5, 0.5], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]]],
  dFL: [[-1, -0.5, -0.5], [[1, 0, 0], [0, 0, -1], [0, 1, 0]]],
  dFM: [[0, 0.5, 0.5], [[-1, 0, 0], [0, -1, 0], [0, 0, 1]]],
  dFR: [[-1, 0.5, 0.5], [[-1, 0, 0], [0, -1, 0], [0, 0, 1]]],
  dBL: [[-1, 0.5, -0.5], [[1, 0, 0], [0, 0, -1], [0, 1, 0]]],
  DFL: [[-1, -0.5, -1.5], [[1, 0, 0], [0, 0, -1], [0, 1, 0]]],
  DFM: [[0, 1.5, 0.5], [[-1, 0, 0], [0, -1, 0], [0, 0, 1]]],
  DFR: [[-1, 1.5, 0.5], [[-1, 0, 0], [0, -1, 0], [0, 0, 1]]],
  DBL: [[-1, 0.5, -1.5], [[1, 0, 0], [0, 0, -1], [0, 1, 0]]],
};

function exactPoses(s: Subject, state: PuzzleState, want: Readonly<Record<string, readonly [Vec3, Mat3]>>, label: string): string[] {
  const bad: string[] = [];
  for (const p of s.pieces) {
    const pose = poseOf(s, state, p.id);
    const [position, rotation] = want[p.id] ?? [p.home, IDENTITY];
    if (!sameVec(pose.position, position)) bad.push(`${label}: ${p.id} at ${key(pose.position)}, want ${key(position)}`);
    if (!sameMat(pose.rotation, rotation)) bad.push(`${label}: ${p.id} rotation ${JSON.stringify(pose.rotation)}, want ${JSON.stringify(rotation)}`);
  }
  return bad;
}

/** Every turn in `TURN_FIXTURES`, and `L F2`, puts every piece at its exact centre with its exact rotation. */
const turnFixtureLaw: Law = s => {
  const bad: string[] = [];
  for (const [text, {rotation, to}] of Object.entries(TURN_FIXTURES))
    bad.push(...exactPoses(s, play(s, text), Object.fromEntries(Object.entries(to).map(([id, v]) => [id, [v, rotation] as const])), text));
  bad.push(...exactPoses(s, play(s, 'L F2'), L_F2_POSES, 'L F2'));
  return bad;
};

/**
 * In every reachable state, a legal turn carries exactly the pieces whose centres lie inside its family's range (from the frozen table),
 * moving each centre `p` to `r·p` and each rotation `m` to `r·m`, where `r` is the turn's rotation; every other piece keeps its pose.
 */
const turnPoseLaw: Law = s => {
  const bad: string[] = [];
  for (const state of sampleStates(s, 6, 30)) {
    const before = s.poses(state);
    for (const m of allTurns(s)) {
      if (!s.checkMove(state, m).ok) continue;
      const f = FAMILIES[FAMILY_INDEX[s.families[m.family]!.name]!]!;
      const r = turnMatrix(f, m);
      const after = s.poses(s.applyMove(state, m));
      before.forEach((b, i) => {
        const inside = carries(f, b.position);
        const position = inside ? apply(r, b.position) : b.position, rotation = inside ? mul(r, b.rotation) : b.rotation;
        if (!sameVec(after[i]!.position, position) || !sameMat(after[i]!.rotation, rotation))
          bad.push(`${format([m])} from ${key(b.position)}: ${s.pieces[i]!.id} ends at ${key(after[i]!.position)}, want ${key(position)} turned by ${JSON.stringify(r)}`);
      });
    }
  }
  return bad;
};

const LAWS: Readonly<Record<string, Law>> = {
  solvedLaw, familyLaw, solvedAllLegalLaw, orderLaw, inverseLaw, coreAlwaysLegalLaw, incompleteOuterBlockedLaw, halfTurnStatesLaw,
  turnFixtureLaw, turnPoseLaw,
};

// ---- fixtures ----

/** L from solved: the left layer turns a quarter about +x by +90° (clockwise seen from the left): (y, z) -> (-z, y). */
const L_QUARTER: Mat3 = [[1, 0, 0], [0, 0, -1], [0, 1, 0]];
const AFTER_L: Readonly<Record<string, Vec3>> = {
  UFL: [-1, -0.5, 1.5], uFL: [-1, -0.5, 0.5], dFL: [-1, -0.5, -0.5], DFL: [-1, -0.5, -1.5],
  UBL: [-1, 0.5, 1.5], uBL: [-1, 0.5, 0.5], dBL: [-1, 0.5, -0.5], DBL: [-1, 0.5, -1.5],
};
const STICKING_AFTER_L = ['-1.0,-0.5,1.5', '-1.0,0.5,1.5', '-1.0,-0.5,-1.5', '-1.0,0.5,-1.5'];
const EMPTIED_AFTER_L = ['-1.0,1.5,0.5', '-1.0,1.5,-0.5', '-1.0,-1.5,0.5', '-1.0,-1.5,-0.5'];

function quarterTurnFixture(s: Subject): string[] {
  const bad: string[] = [];
  const state = play(s, 'L');
  for (const p of s.pieces) {
    const pose = poseOf(s, state, p.id);
    const want = AFTER_L[p.id] ?? p.home;
    if (!sameVec(pose.position, want)) bad.push(`${p.id} at ${key(pose.position)}, want ${key(want)}`);
    if (!sameMat(pose.rotation, AFTER_L[p.id] ? L_QUARTER : IDENTITY)) bad.push(`${p.id} rotation`);
  }
  if (s.isCuboid(state)) bad.push('L left the puzzle cuboid');
  const cells = occupied(s, state);
  for (const c of STICKING_AFTER_L) if (!cells.has(c)) bad.push(`cell ${c} empty after L`);
  for (const c of EMPTIED_AFTER_L) if (cells.has(c)) bad.push(`cell ${c} still filled after L`);
  return bad;
}

/** After L, the y = ±1 cuts cross the right column's outer pieces welded to their core neighbours. */
const SPLIT_AFTER_L = {U: ['UBM', 'UBR', 'UFM', 'UFR', 'uBM', 'uBR', 'uFM', 'uFR'], D: ['DBM', 'DBR', 'DFM', 'DFR', 'dBM', 'dBR', 'dFM', 'dFR']};

function splitFixture(s: Subject): string[] {
  const bad: string[] = [];
  const state = play(s, 'L');
  for (const [name, side] of Object.entries(OUTER_FAMILIES)) {
    const c = s.checkMove(state, {family: s.familyIndex[name]!, amount: 1, reversed: false});
    const offset = side === 'U' ? 1 : -1;
    if (c.ok) { bad.push(`${name}2 legal after L`); continue; }
    if (typeof c.reason !== 'string' || c.reason.length === 0) bad.push(`${name}2 has no reason`);
    const cuts = c.blocked.map(b => `${b.plane.axisIndex}:${b.plane.offset}=${b.split.join(' ')}`);
    const want = [`1:${offset}=${SPLIT_AFTER_L[side].join(' ')}`];
    if (cuts.join('|') !== want.join('|')) bad.push(`${name}2 blocked by ${cuts.join('|')}, want ${want.join('|')}`);
    let threw = false;
    try { s.applyMove(state, {family: s.familyIndex[name]!, amount: 1, reversed: false}); } catch (e) { threw = e instanceof RangeError; }
    if (!threw) bad.push(`applying ${name}2 after L did not throw a RangeError`);
  }
  return bad;
}

/** Jaap's phase-1 case: two L corners sticking out to the front only, the rest cuboid; `Uw2 L' B2 L B2 L` restores the shape. */
const TWO_FRONT_CORNERS_SETUP = "R' F2 R Uw2 L' Uw2"; // found by search on the reference model
const JAAP_PHASE1_FIX = "Uw2 L' B2 L B2 L";
const TWO_FRONT_CORNERS_CELLS = ['-1.0,-0.5,1.5', '-1.0,0.5,1.5'];

// ---- the real implementation: fails by design until it follows this contract ----

describe('2×3×4 box puzzle (implementation)', () => {
  const real = () => BOX_2X3X4 as unknown as Subject;
  for (const [name, law] of Object.entries(LAWS)) test(name, () => expect(law(real())).toEqual([]));

  test('a quarter turn of a 2×4 side changes the shape: exact poses after L', () => expect(quarterTurnFixture(real())).toEqual([]));
  test('turns whose cut would split a piece are blocked with the cut and the split pieces', () => expect(splitFixture(real())).toEqual([]));

  test('legal in cuboid shape but not out of it, and the reverse', () => {
    const s = real();
    // the outer-layer turns work in cuboid shape and stop once a quarter turn of L or R has made the shape a 2×2×3 with extensions
    for (const name of Object.keys(OUTER_FAMILIES)) {
      const m = parse(s, `${name}2`)[0]!;
      expect(s.checkMove(s.solved, m).ok).toBe(true);
      expect(s.checkMove(play(s, 'L'), m).ok).toBe(false);
      expect(s.checkMove(play(s, "R'"), m).ok).toBe(false);
      expect(s.checkMove(play(s, 'L F2'), m).ok).toBe(false);
    }
    expect(() => play(s, 'F2 U2')).not.toThrow();
    expect(() => play(s, 'L F2 U2')).toThrow(RangeError);
    // the reverse does not occur on the 2×3×4: every turn is legal in the solved shape, so a turn legal out of shape is legal in it too
    for (const state of [play(s, 'L'), play(s, 'L F2'), play(s, TWO_FRONT_CORNERS_SETUP)])
      for (const m of allTurns(s)) if (s.checkMove(state, m).ok) expect(s.checkMove(s.solved, m).ok).toBe(true);
  });
  test('restoring the shape', () => {
    const s = real();
    expect(s.statesEqual(play(s, "L L'"), s.solved)).toBe(true);
    const twice = play(s, 'L L');
    expect(s.isCuboid(twice)).toBe(true);
    expect(s.statesEqual(twice, play(s, 'L2'))).toBe(true);
    expect(s.checkMove(twice, parse(s, 'U2')[0]!).ok).toBe(true);
    const twoFront = play(s, TWO_FRONT_CORNERS_SETUP);
    expect(s.isCuboid(twoFront)).toBe(false);
    expect(s.isCuboid(play(s, JAAP_PHASE1_FIX, twoFront))).toBe(true);
  });

  test("jaap's cuboid-shape sequences start and end in cuboid shape", () => {
    const s = real();
    for (const text of JAAP_CUBOID_SEQUENCES) expect(s.isCuboid(play(s, text))).toBe(true);
  });

  test('known multi-move identities', () => {
    const s = real();
    for (const text of IDENTITIES) expect(s.statesEqual(play(s, text), s.solved)).toBe(true);
  });

  test('analytics: identity and affected pieces', () => {
    const p = BOX_2X3X4;
    expect(p.analyzeEffect(p.solved).identity).toBe(true);
    const a = p.analyzeEffect(play(real(), 'L'));
    expect(a.identity).toBe(false);
    expect(a.affected.map(e => e.id).sort()).toEqual(Object.keys(AFTER_L).sort());
  });

  test('simplify cancels, merges and keeps every step legal', () => {
    const p = BOX_2X3X4, s = real();
    expect(p.simplify(parse(s, "L L'"))).toEqual([]);
    const merged = p.simplify(parse(s, 'L L'));
    expect(merged.length).toBe(1);
    expect(s.statesEqual(s.applyMoves(s.solved, merged), play(s, 'L2'))).toBe(true);
    for (const text of referenceWalks(6, 30)) {
      const moves = parse(s, text);
      const simple = p.simplify(moves);
      expect(simple.length).toBeLessThanOrEqual(moves.length);
      expect(s.statesEqual(s.applyMoves(s.solved, simple), s.applyMoves(s.solved, moves))).toBe(true);
    }
  });

  test('the definition plugs into the registry conventions', () => {
    const p = BOX_2X3X4;
    expect(p.definition.familyCount).toBe(p.families.length);
    p.families.forEach((f, i) => expect(p.definition.familyOrder(i)).toBe(f.order));
    expect(p.definition.legalMoves.map(m => m.id)).toEqual(p.families.flatMap(f => (f.order === 4 ? [f.id, `${f.id}2`] : [f.id])));
    expect(p.definition.checkMove(play(real(), 'L'), parse(real(), 'U2')[0]!).ok).toBe(false);
    expect(() => p.definition.applyMoves(p.solved, parse(real(), 'L U2'))).toThrow(RangeError);
  });
});

/** Jaap's sequences applied in cuboid shape, in this orientation (his U D R L rR r M are L R U D Uw 2U M here, half turns written `2`). */
const JAAP_CUBOID_SEQUENCES = [
  "R F2 Uw2 F2 R'", // phase 3 insertion
  "F2 Uw2 R' Uw2 L F2 L2 Uw2 R Uw2 L", // phase 4 step e
  'Uw2 L2 F2 L Uw2 F2 L2 F2 L F2 L2 Uw2 L', // phase 4 step f, phase 5 step 4
  '2U2 R2 2U2 R2 2U2', // phase 5 edge swap
  'U2 R2 F2 R2 F2 R2 F2 U2', // phase 6
];
/** M2 is "like doing U2 D2 and then turning the puzzle around" (jaap, whose U D are L R here); the same holds for the other two axes, also
 * out of shape. The last one, `(L F2 L' F2)5`, is an order computed by the reference model here, not taken from a source. */
const IDENTITIES = ['M2 L2 R2 x2', 'F2 B2 z2', 'Uw2 Dw2 y2', "L M2 L2 R2 x2 L'", 'L L L L', "L F2 L' F2 L F2 L' F2 L F2 L' F2 L F2 L' F2 L F2 L' F2"];

// ---- the laws hold for the reference model and reject the wrong models ----

describe('laws are consistent: the reference model passes them', () => {
  for (const [name, law] of Object.entries(LAWS)) test(name, () => expect(law(REFERENCE)).toEqual([]));
  test('quarter-turn fixture', () => expect(quarterTurnFixture(REFERENCE)).toEqual([]));
  test('split fixture', () => expect(splitFixture(REFERENCE)).toEqual([]));
  test('jaap phase 1: two front corners sticking out, then the fix', () => {
    const twoFront = play(REFERENCE, TWO_FRONT_CORNERS_SETUP);
    const cells = occupied(REFERENCE, twoFront);
    const sticking = [...cells].filter(c => !SOLVED_CELLS.has(c));
    expect(sticking.sort()).toEqual([...TWO_FRONT_CORNERS_CELLS].sort());
    expect(REFERENCE.isCuboid(play(REFERENCE, JAAP_PHASE1_FIX, twoFront))).toBe(true);
  });
  test("jaap's sequences", () => {
    for (const text of JAAP_CUBOID_SEQUENCES) expect(REFERENCE.isCuboid(play(REFERENCE, text))).toBe(true);
  });
  test('identities', () => {
    for (const text of IDENTITIES) expect(REFERENCE.statesEqual(play(REFERENCE, text), REFERENCE.solved)).toBe(true);
  });
  test('the turn fixtures follow from geometry alone: carried pieces, centres and rotations', () => {
    // independent of the frozen family table: a half turn about axis a negates the other two coordinates; L and R' are (x, y, z) ->
    // (x, -z, y), R and L' are (x, y, z) -> (x, z, -y); which pieces move is read off the layer letter of their ids.
    const half = (a: number) => ({f: (p: Vec3) => p.map((v, i) => clean(i === a ? v : -v)) as unknown as Vec3,
      m: [0, 1, 2].map(i => [0, 1, 2].map(j => (i !== j ? 0 : i === a ? 1 : -1))) as unknown as Mat3});
    const plusX = {f: ([x, y, z]: Vec3): Vec3 => [x, clean(-z), y], m: [[1, 0, 0], [0, 0, -1], [0, 1, 0]] as Mat3};
    const minusX = {f: ([x, y, z]: Vec3): Vec3 => [x, z, clean(-y)], m: [[1, 0, 0], [0, 0, 1], [0, -1, 0]] as Mat3};
    const layer = (i: number, letters: string) => (id: string) => letters.includes(id[i]!);
    const all = () => true;
    const geometry: Record<string, readonly [{f: (p: Vec3) => Vec3; m: Mat3}, (id: string) => boolean]> = {
      U2: [half(1), layer(0, 'U')], D2: [half(1), layer(0, 'D')], F2: [half(2), layer(1, 'F')], B2: [half(2), layer(1, 'B')],
      R: [minusX, layer(2, 'R')], R2: [half(0), layer(2, 'R')], "R'": [plusX, layer(2, 'R')],
      L: [plusX, layer(2, 'L')], L2: [half(0), layer(2, 'L')], "L'": [minusX, layer(2, 'L')],
      Uw2: [half(1), layer(0, 'Uu')], Dw2: [half(1), layer(0, 'Dd')], Rw2: [half(0), layer(2, 'MR')], Lw2: [half(0), layer(2, 'LM')],
      '2U2': [half(1), layer(0, 'u')], '2D2': [half(1), layer(0, 'd')], M2: [half(0), layer(2, 'M')],
      x2: [half(0), all], y2: [half(1), all], z2: [half(2), all],
    };
    expect(Object.keys(TURN_FIXTURES).sort()).toEqual(Object.keys(geometry).sort());
    for (const [text, [g, moves]] of Object.entries(geometry)) {
      const fixture = TURN_FIXTURES[text]!;
      expect([text, fixture.rotation]).toEqual([text, g.m]);
      expect([text, Object.keys(fixture.to).sort()]).toEqual([text, PIECE_IDS.filter(moves).sort()]);
      for (const [id, to] of Object.entries(fixture.to)) expect([text, id, to]).toEqual([text, id, g.f(homeOf(id))]);
    }
    // L F2: L first, then F2 carries whatever is in front after it
    const want: Record<string, readonly [Vec3, Mat3]> = {};
    for (const id of PIECE_IDS) {
      let p = homeOf(id), m = IDENTITY;
      if (layer(2, 'L')(id)) { p = plusX.f(p); m = mul(plusX.m, m); }
      if (p[2] > 0) { p = half(2).f(p); m = mul(half(2).m, m); }
      if (!sameVec(p, homeOf(id)) || !sameMat(m, IDENTITY)) want[id] = [p, m];
    }
    expect(L_F2_POSES).toEqual(want);
  });
});

describe('laws reject deliberately wrong models', () => {
  test('every turn always legal: rejected', () => {
    expect(incompleteOuterBlockedLaw(WRONG_ALWAYS_LEGAL).length).toBeGreaterThan(0);
    expect(splitFixture(WRONG_ALWAYS_LEGAL).length).toBeGreaterThan(0);
  });
  test('every turn always legal: inverse cancellation alone does not catch it', () => {
    expect(inverseLaw(WRONG_ALWAYS_LEGAL)).toEqual([]);
    expect(orderLaw(WRONG_ALWAYS_LEGAL)).toEqual([]);
  });
  test('no turn legal out of shape: rejected', () => {
    expect(coreAlwaysLegalLaw(WRONG_STUCK_OUT_OF_SHAPE).length).toBeGreaterThan(0);
    expect(inverseLaw(WRONG_STUCK_OUT_OF_SHAPE).length).toBeGreaterThan(0);
  });
  test('pieces spun in place: the old laws miss it, the piece-position laws reject it for every family', () => {
    // review finding 1: spinning a half-turn family's pieces in place passed every batch-1 law
    const spinU = wrongSpinInPlace([FAMILY_INDEX.U!]);
    for (const law of [solvedLaw, familyLaw, solvedAllLegalLaw, orderLaw, inverseLaw, coreAlwaysLegalLaw, incompleteOuterBlockedLaw, halfTurnStatesLaw])
      expect(law(spinU)).toEqual([]);
    for (const family of ALL_FAMILIES) {
      const name = FAMILIES[family]!.name;
      const mutant = wrongSpinInPlace([family]);
      expect([name, turnFixtureLaw(mutant).length > 0]).toEqual([name, true]);
      expect([name, turnPoseLaw(mutant).length > 0]).toEqual([name, true]);
    }
    for (const text of ['L', "L'", 'R', "R'"]) {
      const mutant = wrongSpinInPlace([FAMILY_INDEX[text[0]!]!]);
      const {to} = TURN_FIXTURES[text]!;
      const state = play(mutant, text);
      expect([text, Object.keys(to).some(id => !sameVec(poseOf(mutant, state, id).position, to[id]!))]).toEqual([text, true]);
    }
  }, 20000);
  test('centres right, pieces turned wrongly: rejected for every family', () => {
    for (const family of ALL_FAMILIES) {
      const name = FAMILIES[family]!.name;
      const mutant = wrongPieceTurn([family]);
      expect([name, turnFixtureLaw(mutant).length > 0]).toEqual([name, true]);
      expect([name, turnPoseLaw(mutant).length > 0]).toEqual([name, true]);
    }
    // turning pieces in their own frame is caught by the composed fixture `L F2` and by the pose law
    expect(turnFixtureLaw(WRONG_COMPOSITION).length).toBeGreaterThan(0);
    expect(turnPoseLaw(WRONG_COMPOSITION).length).toBeGreaterThan(0);
  }, 20000);
});

// ---- batch 1 to batch 2: the same puzzle turned a quarter about z ----

/** New coordinates from batch-1 coordinates: +90° about z, so old +x is new +y, old +y is new -x, z stays. */
const OLD_TO_NEW: Mat3 = [[0, -1, 0], [1, 0, 0], [0, 0, 1]];
/** Batch-1 piece id (`y z x`, y in `U E D`, x in `L l r R`) to the new id (`y z x`, y in `U u d D`, x in `L M R`). */
const NEW_Y_OF_OLD_X: Readonly<Record<string, string>> = {L: 'D', l: 'd', r: 'u', R: 'U'};
const NEW_X_OF_OLD_Y: Readonly<Record<string, string>> = {U: 'L', E: 'M', D: 'R'};
const newPieceId = (old: string) => `${NEW_Y_OF_OLD_X[old[2]!]}${old[1]}${NEW_X_OF_OLD_Y[old[0]!]}`;
/** Batch-1 family to the new family; `E` and `y` reverse direction (`E` = `M'`, `y` = `x'`) but only ever turn by half turns. */
const NEW_FAMILY: Readonly<Record<string, string>> = {
  U: 'L', D: 'R', R: 'U', L: 'D', F: 'F', B: 'B', Uw: 'Lw', Dw: 'Rw', Rw: 'Uw', Lw: 'Dw', '2R': '2U', '2L': '2D', E: 'M', x: 'y', y: 'x', z: 'z',
};
const newSequence = (old: string) => old.trim().split(/\s+/).map(t => {
  const m = /^(\d?[A-Za-z]w?)(.*)$/.exec(t)!;
  return `${NEW_FAMILY[m[1]!]}${m[2]}`;
}).join(' ');
const newCell = (old: string) => key(apply(OLD_TO_NEW, old.split(',').map(Number) as unknown as Vec3));

describe('batch-1 fixtures map onto these under the rotation', () => {
  test('pieces, families and the quarter-turn fixture', () => {
    const oldY: Readonly<Record<number, string>> = {[1]: 'U', [0]: 'E', [-1]: 'D'};
    const oldX: Readonly<Record<number, string>> = {[-1.5]: 'L', [-0.5]: 'l', [0.5]: 'r', [1.5]: 'R'};
    const OLD_IDS = [1, 0, -1].flatMap(y => [0.5, -0.5].flatMap(z => [-1.5, -0.5, 0.5, 1.5].map(x =>
      ({id: `${oldY[y]}${z > 0 ? 'F' : 'B'}${oldX[x]}`, home: [x, y, z] as Vec3}))));
    for (const {id, home} of OLD_IDS) expect([id, homeOf(newPieceId(id))]).toEqual([id, apply(OLD_TO_NEW, home)]);
    expect(new Set(OLD_IDS.map(p => newPieceId(p.id)))).toEqual(new Set(PIECE_IDS));
    // a family's carried half-space and turn direction are conjugated by the rotation (half-turn families may flip direction)
    const OLD_FAMILY = {U: [1, 1, 0.5, INF], R: [0, 1, 1, INF], Uw: [1, 1, -0.5, INF], Rw: [0, 1, 0, INF], '2R': [0, 1, 0, 1], E: [1, -1, -0.5, 0.5]} as const;
    for (const [old, [axis, dir, lo, hi]] of Object.entries(OLD_FAMILY)) {
      const f = FAMILIES[FAMILY_INDEX[NEW_FAMILY[old]!]!]!;
      const orient = apply(OLD_TO_NEW, AXES[axis]!.map(v => v * dir) as unknown as Vec3);
      expect([old, sameVec(f.orientVec, orient) || sameVec(f.orientVec, orient.map(v => -v) as unknown as Vec3)]).toEqual([old, true]);
      const probe = (t: number) => apply(OLD_TO_NEW, AXES[axis]!.map(v => v * t) as unknown as Vec3);
      for (const t of [-1.5, -0.75, -0.25, 0.25, 0.75, 1.5]) expect([old, t, carries(f, probe(t))]).toEqual([old, t, t > lo && t < hi]);
    }
    const OLD_U_QUARTER: Mat3 = [[0, 0, -1], [0, 1, 0], [1, 0, 0]];
    expect(mul(mul(OLD_TO_NEW, OLD_U_QUARTER), transpose(OLD_TO_NEW))).toEqual(L_QUARTER);
    expect(turnMatrix(FAMILIES[FAMILY_INDEX.L!]!, parse(REFERENCE, 'L')[0]!)).toEqual(L_QUARTER);
    const OLD_AFTER_U: Record<string, Vec3> = {
      UFL: [-0.5, 1, -1.5], UFl: [-0.5, 1, -0.5], UFr: [-0.5, 1, 0.5], UFR: [-0.5, 1, 1.5],
      UBL: [0.5, 1, -1.5], UBl: [0.5, 1, -0.5], UBr: [0.5, 1, 0.5], UBR: [0.5, 1, 1.5],
    };
    expect(Object.fromEntries(Object.entries(OLD_AFTER_U).map(([id, v]) => [newPieceId(id), apply(OLD_TO_NEW, v)]))).toEqual({...AFTER_L});
    expect(['-0.5,1.0,-1.5', '0.5,1.0,-1.5', '-0.5,1.0,1.5', '0.5,1.0,1.5'].map(newCell).sort()).toEqual([...STICKING_AFTER_L].sort());
    expect(['-1.5,1.0,0.5', '-1.5,1.0,-0.5', '1.5,1.0,0.5', '1.5,1.0,-0.5'].map(newCell).sort()).toEqual([...EMPTIED_AFTER_L].sort());
  });
  test('split fixture, jaap phase 1, sequences and identities', () => {
    const OLD_SPLIT = {R: ['DBR', 'DBr', 'DFR', 'DFr', 'EBR', 'EBr', 'EFR', 'EFr'], L: ['DBL', 'DBl', 'DFL', 'DFl', 'EBL', 'EBl', 'EFL', 'EFl']};
    expect(OLD_SPLIT.R.map(newPieceId).sort()).toEqual(SPLIT_AFTER_L.U);
    expect(OLD_SPLIT.L.map(newPieceId).sort()).toEqual(SPLIT_AFTER_L.D);
    expect(newSequence("D' F2 D Rw2 U' Rw2")).toBe(TWO_FRONT_CORNERS_SETUP);
    expect(newSequence("Rw2 U' B2 U B2 U")).toBe(JAAP_PHASE1_FIX);
    expect(['-0.5,1.0,1.5', '0.5,1.0,1.5'].map(newCell).sort()).toEqual([...TWO_FRONT_CORNERS_CELLS].sort());
    const OLD_SEQUENCES = ["D F2 Rw2 F2 D'", "F2 Rw2 D' Rw2 U F2 U2 Rw2 D Rw2 U", 'Rw2 U2 F2 U Rw2 F2 U2 F2 U F2 U2 Rw2 U', '2R2 D2 2R2 D2 2R2', 'R2 D2 F2 D2 F2 D2 F2 R2'];
    expect(OLD_SEQUENCES.map(newSequence)).toEqual(JAAP_CUBOID_SEQUENCES);
    const OLD_IDENTITIES = ['E2 U2 D2 y2', 'F2 B2 z2', 'Rw2 Lw2 x2', "U E2 U2 D2 y2 U'", 'U U U U', "U F2 U' F2 U F2 U' F2 U F2 U' F2 U F2 U' F2 U F2 U' F2"];
    expect(OLD_IDENTITIES.map(newSequence)).toEqual(IDENTITIES);
  });
});

test("sticker metadata uses the physical box face colors", () => {
  const expected: Record<string, string> = {U: "#f2c200", D: "#f4f4f4", F: "#d8342c", B: "#f08a00", R: "#1e9e4a", L: "#2457d6"};
  for (const [face, color] of Object.entries(expected)) {
    const pieces = BOX_2X3X4.pieces.filter(piece => piece.faces.includes(face));
    expect(pieces.length).toBeGreaterThan(0);
    for (const piece of pieces) expect(BOX_2X3X4.definition.describeSticker(piece.id + "/" + face)?.colorHex).toBe(color);
  }
});

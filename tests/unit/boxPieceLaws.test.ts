// Frozen laws and fixtures of the 2×3×4 box-piece model (issue 0014, docs/shape-shifting.md).
//
// Three subjects run through the same laws:
// - `BOX_2X3X4`, the real implementation (a throwing stub until it is built, so its tests fail by design);
// - `REFERENCE`, a small independent model written here from jaap's description, which must pass every law, proving the laws consistent;
// - two deliberately wrong models (every turn always legal; no turn legal out of cuboid shape), which the laws must reject, proving the
//   laws are not satisfied by inverse cancellation alone.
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

const XS = [-1.5, -0.5, 0.5, 1.5] as const;
const YS = [1, 0, -1] as const;
const ZS = [0.5, -0.5] as const;
const X_NAME: Readonly<Record<number, string>> = {[-1.5]: 'L', [-0.5]: 'l', [0.5]: 'r', [1.5]: 'R'};
const Y_NAME: Readonly<Record<number, string>> = {[1]: 'U', [0]: 'E', [-1]: 'D'};
const Z_NAME: Readonly<Record<number, string>> = {[0.5]: 'F', [-0.5]: 'B'};

/** Piece ids by home cell, in the order `pieces` lists them: y from top, then z from front, then x from left. */
const PIECE_IDS: readonly string[] = YS.flatMap(y => ZS.flatMap(z => XS.map(x => `${Y_NAME[y]}${Z_NAME[z]}${X_NAME[x]}`)));
const homeOf = (id: string): Vec3 => {
  const y = YS.find(v => Y_NAME[v] === id[0])!, z = ZS.find(v => Z_NAME[v] === id[1])!, x = XS.find(v => X_NAME[v] === id[2])!;
  return [x, y, z];
};
const facesOf = ([x, y, z]: Vec3): string => `${y === 1 ? 'U' : y === -1 ? 'D' : ''}${z > 0 ? 'F' : 'B'}${x === -1.5 ? 'L' : x === 1.5 ? 'R' : ''}`;

const INF = Number.POSITIVE_INFINITY;
type FamilyRow = readonly [name: string, axis: 0 | 1 | 2, dir: 1 | -1, group: BoxFamilySpec['group'], lo: number, hi: number, sign: 1 | -1, order: 2 | 4];
/** Every family of the 2×3×4: the `createCuboidPuzzle(4, 3, 2)` families, with U and D promoted to quarter turns. */
const FAMILY_TABLE: readonly FamilyRow[] = [
  ['U', 1, 1, 'face', 0.5, INF, -1, 4], ['D', 1, -1, 'face', -INF, -0.5, 1, 4],
  ['R', 0, 1, 'face', 1, INF, -1, 2], ['L', 0, -1, 'face', -INF, -1, 1, 2],
  ['F', 2, 1, 'face', 0, INF, -1, 2], ['B', 2, -1, 'face', -INF, 0, 1, 2],
  ['Uw', 1, 1, 'wide', -0.5, INF, -1, 2], ['Dw', 1, -1, 'wide', -INF, 0.5, 1, 2],
  ['Rw', 0, 1, 'wide', 0, INF, -1, 2], ['Lw', 0, -1, 'wide', -INF, 0, 1, 2],
  ['2R', 0, 1, 'inner', 0, 1, -1, 2], ['2L', 0, -1, 'inner', -1, 0, 1, 2],
  ['E', 1, -1, 'slice', -0.5, 0.5, 1, 2],
  ['x', 0, 1, 'rotation', -INF, INF, -1, 2], ['y', 1, 1, 'rotation', -INF, INF, -1, 2], ['z', 2, 1, 'rotation', -INF, INF, -1, 2],
];
const AXES: readonly Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const CORE_FAMILIES = ['U', 'D', 'F', 'B', 'Uw', 'Dw', 'Rw', 'Lw', 'E', 'x', 'y', 'z'] as const;
const OUTER_FAMILIES: Readonly<Record<string, 'L' | 'R'>> = {R: 'R', '2R': 'R', L: 'L', '2L': 'L'};

// ---- small exact math ----

const IDENTITY: Mat3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const clean = (v: number) => v + 0;
const mul = (a: Mat3, b: Mat3): Mat3 =>
  [0, 1, 2].map(i => [0, 1, 2].map(j => clean(a[i]![0] * b[0]![j]! + a[i]![1] * b[1]![j]! + a[i]![2] * b[2]![j]!))) as unknown as Mat3;
const apply = (m: Mat3, v: Vec3): Vec3 => [0, 1, 2].map(i => clean(m[i]![0] * v[0] + m[i]![1] * v[1] + m[i]![2] * v[2])) as unknown as Vec3;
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

const isCore = (p: Vec3) => Math.abs(p[0]) < 1 && Math.abs(p[2]) < 1;
/** The core cell an outer piece leans on: the neighbour one step toward the core along the axis it sticks out on. */
const inward = (p: Vec3): Vec3 => (Math.abs(p[0]) > 1 ? [Math.sign(p[0]) * 0.5, p[1], p[2]] : [p[0], p[1], Math.sign(p[2]) * 0.5]);
/** An outer layer (the x = ±1.5 slab of the solved shape) is complete when all six of its cells hold a piece. */
const outerLayerComplete = (positions: readonly Vec3[], side: 'L' | 'R') =>
  positions.filter(p => Math.abs(p[0] - (side === 'R' ? 1.5 : -1.5)) < 1e-9).length === 6;

/**
 * Bodies that turn as one: a piece of a complete outer layer alone; otherwise every outer piece together with the core piece it leans on.
 * Returns piece-index groups.
 */
function bodies(positions: readonly Vec3[]): number[][] {
  const complete = {L: outerLayerComplete(positions, 'L'), R: outerLayerComplete(positions, 'R')};
  const at = new Map(positions.map((p, i) => [key(p), i]));
  const owner = positions.map((_, i) => i);
  positions.forEach((p, i) => {
    if (isCore(p)) return;
    if (Math.abs(p[0]) > 1 && complete[p[0] > 0 ? 'R' : 'L']) return;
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

/** Turns regardless of legality, and asserts the turned pieces land in free cells. */
function referenceTurn(state: PuzzleState, move: Move): PuzzleState {
  const spec = FAMILIES[move.family];
  if (!spec) throw new RangeError(`unknown family ${move.family}`);
  const quarters = (turnCount(move, spec.order) * spec.sign * 4) / spec.order;
  const r = quarterRotation(spec.axisIndex, quarters);
  const {position, rotation} = asRef(state);
  const inside = position.map(p => p[spec.axisIndex] > spec.range[0] && p[spec.axisIndex] < spec.range[1]);
  const next: RefState = {
    position: position.map((p, i) => (inside[i] ? apply(r, p) : p)),
    rotation: rotation.map((m, i) => (inside[i] ? mul(r, m) : m)),
  };
  if (new Set(next.position.map(key)).size !== PIECES.length) throw new Error(`${spec.id} turned a piece into an occupied cell`);
  return asPuzzleState(next);
}

class IllegalMove extends RangeError {
  constructor(readonly index: number, readonly move: Move, readonly reason: string) {
    super(`move ${index + 1} is blocked: ${reason}`);
  }
}

function makeModel(check: (state: PuzzleState, move: Move) => BoxMoveCheck): Subject {
  const applyMove = (state: PuzzleState, move: Move) => {
    const c = check(state, move);
    if (!c.ok) throw new IllegalMove(0, move, c.reason);
    return referenceTurn(state, move);
  };
  return {
    pieces: PIECES,
    families: FAMILIES,
    familyIndex: FAMILY_INDEX,
    solved: asPuzzleState({position: PIECES.map(p => p.home), rotation: PIECES.map(() => IDENTITY)}),
    poses: state => asRef(state).position.map((position, i) => ({position, rotation: asRef(state).rotation[i]!})),
    isCuboid: state => asRef(state).position.every(p => SOLVED_CELLS.has(key(p))),
    checkMove: check,
    applyMove,
    applyMoves: (state, moves) => moves.reduce((cur, m, index) => {
      const c = check(cur, m);
      if (!c.ok) throw new IllegalMove(index, m, c.reason);
      return referenceTurn(cur, m);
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

// ---- notation helpers (furl layer notation; see docs/shape-shifting.md for jaap's letters) ----

/** `U`, `U'`, `U2` for quarter-turn families; `R2`, `Rw2`, `2R2`, `E2`, `x2` (or `R2'`) for half-turn families. */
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
/** Every distinct turn: U, U2, U', D, D2, D', and one half turn of each other family. */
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
const outerComplete = (subject: Subject, state: PuzzleState, side: 'L' | 'R') =>
  subject.poses(state).filter(p => Math.abs(p.position[0] - (side === 'R' ? 1.5 : -1.5)) < 1e-9).length === 6;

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

/** The core turns (U D F B Uw Dw Rw Lw E and rotations) are legal in every reachable state: off shape it acts like a 2×2×3. */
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

/** R, 2R, L, 2L never turn while their outer layer is incomplete, in any reachable state, and the block names the cut. */
const incompleteOuterBlockedLaw: Law = s => {
  const bad: string[] = [];
  for (const text of referenceWalks()) {
    let state = s.solved;
    for (const m of parse(s, text)) {
      for (const [name, side] of Object.entries(OUTER_FAMILIES)) {
        if (outerComplete(s, state, side)) continue;
        const c = s.checkMove(state, {family: s.familyIndex[name]!, amount: 1, reversed: false});
        const offset = side === 'R' ? 1 : -1;
        if (c.ok) bad.push(`${name}2 allowed with the ${side} layer incomplete`);
        else if (!c.blocked.some(b => b.plane.axisIndex === 0 && b.plane.offset === offset && b.split.length > 0)) bad.push(`${name}2 blocked without the x = ${offset} cut`);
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

const LAWS: Readonly<Record<string, Law>> = {
  solvedLaw, familyLaw, solvedAllLegalLaw, orderLaw, inverseLaw, coreAlwaysLegalLaw, incompleteOuterBlockedLaw, halfTurnStatesLaw,
};

// ---- fixtures ----

/** U from solved: the top layer turns a quarter about +y by -90° (clockwise seen from above): (x, z) -> (-z, x). */
const U_QUARTER: Mat3 = [[0, 0, -1], [0, 1, 0], [1, 0, 0]];
const AFTER_U: Readonly<Record<string, Vec3>> = {
  UFL: [-0.5, 1, -1.5], UFl: [-0.5, 1, -0.5], UFr: [-0.5, 1, 0.5], UFR: [-0.5, 1, 1.5],
  UBL: [0.5, 1, -1.5], UBl: [0.5, 1, -0.5], UBr: [0.5, 1, 0.5], UBR: [0.5, 1, 1.5],
};

function quarterTurnFixture(s: Subject): string[] {
  const bad: string[] = [];
  const state = play(s, 'U');
  for (const p of s.pieces) {
    const pose = poseOf(s, state, p.id);
    const want = AFTER_U[p.id] ?? p.home;
    if (!sameVec(pose.position, want)) bad.push(`${p.id} at ${key(pose.position)}, want ${key(want)}`);
    if (!sameMat(pose.rotation, AFTER_U[p.id] ? U_QUARTER : IDENTITY)) bad.push(`${p.id} rotation`);
  }
  if (s.isCuboid(state)) bad.push('U left the puzzle cuboid');
  const cells = occupied(s, state);
  for (const c of ['-0.5,1.0,-1.5', '0.5,1.0,-1.5', '-0.5,1.0,1.5', '0.5,1.0,1.5']) if (!cells.has(c)) bad.push(`cell ${c} empty after U`);
  for (const c of ['-1.5,1.0,0.5', '-1.5,1.0,-0.5', '1.5,1.0,0.5', '1.5,1.0,-0.5']) if (cells.has(c)) bad.push(`cell ${c} still filled after U`);
  return bad;
}

/** After U, the x = ±1 cuts cross the middle and bottom outer pieces welded to their core neighbours. */
const SPLIT_AFTER_U = {R: ['DBR', 'DBr', 'DFR', 'DFr', 'EBR', 'EBr', 'EFR', 'EFr'], L: ['DBL', 'DBl', 'DFL', 'DFl', 'EBL', 'EBl', 'EFL', 'EFl']};

function splitFixture(s: Subject): string[] {
  const bad: string[] = [];
  const state = play(s, 'U');
  for (const [name, side] of Object.entries(OUTER_FAMILIES)) {
    const c = s.checkMove(state, {family: s.familyIndex[name]!, amount: 1, reversed: false});
    const offset = side === 'R' ? 1 : -1;
    if (c.ok) { bad.push(`${name}2 legal after U`); continue; }
    if (typeof c.reason !== 'string' || c.reason.length === 0) bad.push(`${name}2 has no reason`);
    const cuts = c.blocked.map(b => `${b.plane.axisIndex}:${b.plane.offset}=${b.split.join(' ')}`);
    const want = [`0:${offset}=${SPLIT_AFTER_U[side].join(' ')}`];
    if (cuts.join('|') !== want.join('|')) bad.push(`${name}2 blocked by ${cuts.join('|')}, want ${want.join('|')}`);
    let threw = false;
    try { s.applyMove(state, {family: s.familyIndex[name]!, amount: 1, reversed: false}); } catch (e) { threw = e instanceof RangeError; }
    if (!threw) bad.push(`applying ${name}2 after U did not throw a RangeError`);
  }
  return bad;
}

/** Jaap's phase-1 case: two U corners sticking out to the front only, the rest cuboid; `Rw2 U' B2 U B2 U` restores the shape. */
const TWO_FRONT_CORNERS_SETUP = "D' F2 D Rw2 U' Rw2"; // found by search on the reference model
const JAAP_PHASE1_FIX = "Rw2 U' B2 U B2 U";

// ---- the real implementation: fails by design until built ----

describe('2×3×4 box puzzle (implementation)', () => {
  const real = () => BOX_2X3X4 as unknown as Subject;
  for (const [name, law] of Object.entries(LAWS)) test(name, () => expect(law(real())).toEqual([]));

  test('a quarter turn of a 2×4 side changes the shape: exact poses after U', () => expect(quarterTurnFixture(real())).toEqual([]));
  test('turns whose cut would split a piece are blocked with the cut and the split pieces', () => expect(splitFixture(real())).toEqual([]));

  test('legal in cuboid shape but not out of it, and the reverse', () => {
    const s = real();
    // the outer-layer turns work in cuboid shape and stop once a quarter turn of U or D has made the shape a 2×2×3 with extensions
    for (const name of Object.keys(OUTER_FAMILIES)) {
      const m = parse(s, `${name}2`)[0]!;
      expect(s.checkMove(s.solved, m).ok).toBe(true);
      expect(s.checkMove(play(s, 'U'), m).ok).toBe(false);
      expect(s.checkMove(play(s, "D'"), m).ok).toBe(false);
      expect(s.checkMove(play(s, 'U F2'), m).ok).toBe(false);
    }
    expect(() => play(s, 'F2 R2')).not.toThrow();
    expect(() => play(s, 'U F2 R2')).toThrow(RangeError);
    // the reverse does not occur on the 2×3×4: every turn is legal in the solved shape, so a turn legal out of shape is legal in it too
    for (const state of [play(s, 'U'), play(s, 'U F2'), play(s, TWO_FRONT_CORNERS_SETUP)])
      for (const m of allTurns(s)) if (s.checkMove(state, m).ok) expect(s.checkMove(s.solved, m).ok).toBe(true);
  });
  test('restoring the shape', () => {
    const s = real();
    expect(s.statesEqual(play(s, "U U'"), s.solved)).toBe(true);
    const twice = play(s, 'U U');
    expect(s.isCuboid(twice)).toBe(true);
    expect(s.statesEqual(twice, play(s, 'U2'))).toBe(true);
    expect(s.checkMove(twice, parse(s, 'R2')[0]!).ok).toBe(true);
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
    const a = p.analyzeEffect(play(real(), 'U'));
    expect(a.identity).toBe(false);
    expect(a.affected.map(e => e.id).sort()).toEqual(Object.keys(AFTER_U).sort());
  });

  test('simplify cancels, merges and keeps every step legal', () => {
    const p = BOX_2X3X4, s = real();
    expect(p.simplify(parse(s, "U U'"))).toEqual([]);
    const merged = p.simplify(parse(s, 'U U'));
    expect(merged.length).toBe(1);
    expect(s.statesEqual(s.applyMoves(s.solved, merged), play(s, 'U2'))).toBe(true);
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
    expect(p.definition.checkMove(play(real(), 'U'), parse(real(), 'R2')[0]!).ok).toBe(false);
    expect(() => p.definition.applyMoves(p.solved, parse(real(), 'U R2'))).toThrow(RangeError);
  });
});

/** Jaap's sequences applied in cuboid shape (his F, B, rR, r are half turns, written F2, B2, Rw2, 2R2 here). */
const JAAP_CUBOID_SEQUENCES = [
  'D F2 Rw2 F2 D\'', // phase 3 insertion
  "F2 Rw2 D' Rw2 U F2 U2 Rw2 D Rw2 U", // phase 4 step e
  'Rw2 U2 F2 U Rw2 F2 U2 F2 U F2 U2 Rw2 U', // phase 4 step f, phase 5 step 4
  '2R2 D2 2R2 D2 2R2', // phase 5 edge swap
  'R2 D2 F2 D2 F2 D2 F2 R2', // phase 6
];
/** M2 is "like doing U2 D2 and then turning the puzzle around" (jaap); the same holds for the other two axes, also out of shape. The last
 * one, `(U F2 U' F2)5`, is an order computed by the reference model here, not taken from a source. */
const IDENTITIES = ['E2 U2 D2 y2', 'F2 B2 z2', 'Rw2 Lw2 x2', "U E2 U2 D2 y2 U'", 'U U U U', "U F2 U' F2 U F2 U' F2 U F2 U' F2 U F2 U' F2 U F2 U' F2"];

// ---- the laws hold for the reference model and reject the wrong models ----

describe('laws are consistent: the reference model passes them', () => {
  for (const [name, law] of Object.entries(LAWS)) test(name, () => expect(law(REFERENCE)).toEqual([]));
  test('quarter-turn fixture', () => expect(quarterTurnFixture(REFERENCE)).toEqual([]));
  test('split fixture', () => expect(splitFixture(REFERENCE)).toEqual([]));
  test('jaap phase 1: two front corners sticking out, then the fix', () => {
    const twoFront = play(REFERENCE, TWO_FRONT_CORNERS_SETUP);
    const cells = occupied(REFERENCE, twoFront);
    const sticking = [...cells].filter(c => !SOLVED_CELLS.has(c));
    expect(sticking.sort()).toEqual(['-0.5,1.0,1.5', '0.5,1.0,1.5']);
    expect(REFERENCE.isCuboid(play(REFERENCE, JAAP_PHASE1_FIX, twoFront))).toBe(true);
  });
  test("jaap's sequences", () => {
    for (const text of JAAP_CUBOID_SEQUENCES) expect(REFERENCE.isCuboid(play(REFERENCE, text))).toBe(true);
  });
  test('identities', () => {
    for (const text of IDENTITIES) expect(REFERENCE.statesEqual(play(REFERENCE, text), REFERENCE.solved)).toBe(true);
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
});

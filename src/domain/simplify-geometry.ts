import {dot, rotateVec, type Vec3} from './rigid.ts';
import type {Move} from './sequence-types.ts';
import {frameToView, frameToWorld, IDENTITY_FRAME, type Frame} from './symmetry.ts';

export type SimplifyFamily = {
  readonly axisIndex: number;
  readonly axisVec: Vec3;
  readonly orientVec: Vec3;
  readonly order: number;
  readonly sign: 1 | -1;
  readonly group: string;
} & ({readonly layers: readonly number[]} | {readonly range: readonly [number, number]});

export const mod = (value: number, order: number) => ((value % order) + order) % order;
export const signed = (move: Move) => move.reversed ? -move.amount : move.amount;

export function fromSigned(family: number, amount: number, order: number): Move | null {
  const turns = mod(amount, order);
  return turns === 0 ? null : turns > order / 2
    ? {family, amount: order - turns, reversed: true}
    : {family, amount: turns, reversed: false};
}

export const compareMoves = (a: Move, b: Move) => a.family - b.family || a.amount - b.amount || Number(a.reversed) - Number(b.reversed);
export function compareWords(a: readonly Move[], b: readonly Move[]): number {
  if (a.length !== b.length) return a.length - b.length;
  for (let i = 0; i < a.length; i++) {
    const order = compareMoves(a[i]!, b[i]!);
    if (order) return order;
  }
  return 0;
}

const isRotation = (f: SimplifyFamily) => f.group === 'rotation' || f.group.startsWith('rot-');
const turnsOf = (f: SimplifyFamily, family: number) =>
  Array.from({length: f.order - 1}, (_, i) => fromSigned(family, i + 1, f.order)!).sort(compareMoves);

const frameKey = (f: Frame) => [f.right, f.up, f.front].join(',');
const compose = (a: Frame, b: Frame): Frame => ({
  right: frameToWorld(a, b.right), up: frameToWorld(a, b.up), front: frameToWorld(a, b.front),
});

function sameSupport(source: SimplifyFamily, target: SimplifyFamily, direction: number): boolean {
  if ('layers' in source && 'layers' in target) {
    return source.layers.length === target.layers.length && source.layers.every(l => target.layers.includes(l * direction));
  }
  if ('range' in source && 'range' in target) {
    return direction > 0 ? source.range[0] === target.range[0] && source.range[1] === target.range[1]
      : -source.range[1] === target.range[0] && -source.range[0] === target.range[1];
  }
  return false;
}

export function rotationAlgebra(families: readonly SimplifyFamily[]) {
  const angles = (move: Move) => {
    const f = families[move.family]!;
    return f.sign * signed(move) * 2 * Math.PI / f.order;
  };
  const rotations = families.flatMap((f, i) => isRotation(f) ? turnsOf(f, i) : []);
  const frames = new Map<string, Frame>();
  const moveKey = (move: Move) => `${move.family}:${mod(signed(move), families[move.family]!.order)}`;
  for (const move of rotations) {
    const axis = families[move.family]!.axisVec;
    const rotate = (v: Vec3) => rotateVec(v, axis, angles(move)).map(Math.round) as unknown as Vec3;
    frames.set(moveKey(move), {right: rotate(IDENTITY_FRAME.right), up: rotate(IDENTITY_FRAME.up), front: rotate(IDENTITY_FRAME.front)});
  }
  const append = (frame: Frame, move: Move): Frame => {
    const turn = frames.get(moveKey(move));
    return turn ? compose(turn, frame) : frame;
  };
  const word = new Map<string, readonly Move[]>([[frameKey(IDENTITY_FRAME), []]]);
  // The supported orthogonal rotation groups (cubic, square-section and rectangular)
  // have diameter two with these generators. Enumerate products by length, then family.
  for (const move of rotations) {
    const key = frameKey(append(IDENTITY_FRAME, move));
    if (!word.has(key)) word.set(key, [move]);
  }
  const pairs = rotations.flatMap(a => rotations.map(b => [a, b] as const));
  pairs.sort(([a, b], [c, d]) =>
    Math.min(a.family, b.family) - Math.min(c.family, d.family) ||
    Math.max(a.family, b.family) - Math.max(c.family, d.family) || compareMoves(a, c) || compareMoves(b, d));
  for (const [a, b] of pairs) {
    const key = frameKey(append(append(IDENTITY_FRAME, a), b));
    if (!word.has(key)) word.set(key, [a, b]);
  }

  type Image = {family: number; factor: number};
  const images = new Map<string, Image | null>();
  function conjugate(frame: Frame, move: Move, inverse: boolean): Move | null {
    const key = `${frameKey(frame)}:${move.family}:${inverse}`;
    let image = images.get(key);
    if (image === undefined) {
      const source = families[move.family]!;
      const carry = (v: Vec3) => inverse ? frameToView(frame, v) : frameToWorld(frame, v);
      const axis = carry(source.axisVec), orient = carry(source.orientVec);
      image = null;
      for (const facing of [1, -1]) {
        const family = families.findIndex(target => {
          const direction = dot(axis, target.axisVec);
          return source.group === target.group && source.order === target.order &&
            dot(orient, target.orientVec) === facing && Math.abs(direction) === 1 && sameSupport(source, target, direction);
        });
        if (family >= 0) {
          const target = families[family]!;
          image = {family, factor: source.sign * dot(axis, target.axisVec) * target.sign};
          break;
        }
      }
      images.set(key, image);
    }
    return image && fromSigned(image.family, signed(move) * image.factor, families[image.family]!.order);
  }
  return {
    isRotation: (move: Move) => isRotation(families[move.family]!),
    append,
    frame: (moves: readonly Move[]) => moves.reduce(append, IDENTITY_FRAME),
    word: (frame: Frame) => word.get(frameKey(frame)),
    conjugate,
  };
}

type Angles = readonly number[];
const add = (a: Angles, b: Angles, order: number) => a.map((v, i) => mod(v + b[i]!, order));

/** Linear layer angles, represented in units of the smallest base turn about this axis. */
export function layerAlgebra(families: readonly SimplifyFamily[], axis: number) {
  const entries = families.flatMap((f, i) => f.axisIndex === axis ? [{f, i}] : []);
  const bounds = [...new Set(entries.flatMap(({f}) => 'range' in f ? f.range.filter(Number.isFinite) : []))].sort((a, b) => a - b);
  // Box cuts use intervals even after shape shifting. Sample each interval between cut
  // planes, as well as the planes themselves (a box turn's range is open).
  const coords = bounds.length ? [
    bounds[0]! - 1, ...bounds.flatMap((v, i) => [v, (v + (bounds[i + 1] ?? v + 2)) / 2]),
  ] : [...new Set(entries.flatMap(({f}) => 'layers' in f ? f.layers : []))];
  const order = Math.max(...entries.map(({f}) => f.order), 1);
  const vectors = new Map(entries.map(({f, i}) => [
    i, coords.map(v => ('layers' in f ? f.layers.includes(v) : v > f.range[0] && v < f.range[1]) ? f.sign * order / f.order : 0),
  ]));
  const angles = (m: Move) => vectors.get(m.family)!.map(v => mod(v * signed(m), order));
  const zero = coords.map(() => 0);
  const turns = entries.flatMap(({f, i}) => turnsOf(f, i).map(move => ({move, vector: angles(move)})));
  const words = new Map<string, readonly Move[]>([[zero.join(","), []]]);
  const withRotation = new Map<string, readonly Move[]>();
  const remember = (table: typeof words, vector: Angles, moves: readonly Move[]) => {
    const key = vector.join(",");
    if (!table.has(key)) table.set(key, moves);
  };
  for (const a of turns) remember(words, a.vector, [a.move]);
  for (const a of turns) for (const b of turns) {
    if (compareMoves(a.move, b.move) >= 0) continue;
    const rotating = isRotation(families[a.move.family]!) || isRotation(families[b.move.family]!);
    remember(rotating ? withRotation : words, add(a.vector, b.vector, order), [a.move, b.move]);
  }
  return (moves: readonly Move[]) => {
    const key = moves.reduce((sum, move) => add(sum, angles(move), order), zero).join(",");
    const ordinary = words.get(key);
    // Two-turn words containing a rotation are eligible only when they shorten
    // the run. Choosing one on a tie can insert or move a rotation just to sort.
    const rotating = moves.length > 2 ? withRotation.get(key) : undefined;
    return [ordinary, rotating];
  };
}

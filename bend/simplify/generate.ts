// Regenerates LAWS.bend and PROOF.bend for the simplifier: `bun bend/simplify/generate.ts`.
import {join} from 'node:path';
const F = ['U', 'R', 'F', 'D', 'L', 'B', 'Uw', 'Rw', 'Fw', 'Dw', 'Lw', 'Bw', 'M', 'E', 'S', 'x', 'y', 'z'];
const AXES = [[1, 4, 7, 10, 12, 15], [0, 3, 6, 9, 13, 16], [2, 5, 8, 11, 14, 17]];
const V = (n: string) => n.replace('w', 'w');
type T = [number, number, boolean];
const q = (f: number): T => [f, 1, false], qi = (f: number): T => [f, 1, true], h = (f: number): T => [f, 2, false];
const word = (ts: T[]) => ts.reduceRight((rest, [f, a, r]) => `C.Next{M.mv(${f}n, ${a}n, ${r ? 'True' : 'False'}{}), ${rest}}`, 'C.End{}');
const run = (ts: T[]) => `M.run(${word(ts)}, s)`;
const slots = ['c', 'e', 'm'].flatMap(p => Array.from({length: p === 'c' ? 8 : p === 'e' ? 12 : 6}, (_, i) => Array.from({length: p === 'c' ? 3 : p === 'e' ? 2 : 4}, (_, j) => `${p}${i}s${j}`)).flat());
const pattern = `P.CubeState{${slots.join(', ')}}`;
const header = 'import Base\nimport ../sequence/core.bend as C\nimport ../puzzle3x3/puzzle.bend as P\nimport ./simplify.bend as M\n';
let laws = header, proof = header + 'import ./LAWS.bend as L\n';
let count = 0;
const stateLaw = (name: string, lhs: string, rhs: string) => {
  count++;
  laws += `\nlaw ${name}:\n  for +s: P.CubeState\n  {${lhs} == ${rhs} : P.CubeState}\n`;
  proof += `\ndef L.${name}(s):\n  match s:\n    case ${pattern}:\n      {==}\n`;
};
const wordLaw = (name: string, lhs: string, rhs: string) => {
  count++;
  laws += `\nlaw ${name}:\n  {${lhs} == ${rhs} : C.Moves}\n`;
  proof += `\ndef L.${name}():\n  {==}\n`;
};
F.forEach((n, f) => {
  stateLaw(`cancel_${n}`, run([q(f), qi(f)]), 's');
  stateLaw(`cancel_half_${n}`, run([h(f), h(f)]), 's');
  stateLaw(`cancel_four_${n}`, run([q(f), q(f), q(f), q(f)]), 's');
  stateLaw(`merge_double_${n}`, run([q(f), q(f)]), run([h(f)]));
  stateLaw(`merge_triple_${n}`, run([q(f), q(f), q(f)]), run([qi(f)]));
  stateLaw(`merge_half_quarter_${n}`, run([h(f), q(f)]), run([qi(f)]));
});
for (const axis of AXES)
  for (const [i, a] of axis.entries())
    for (const b of axis.slice(i + 1)) stateLaw(`commute_${F[a]}_${F[b]}`, run([q(a), q(b)]), run([q(b), q(a)]));
const idx = (n: string) => F.indexOf(n);
const fixtures: [string, T[], T[]][] = [
  ['inverse_pair', [q(1), qi(1)], []],
  ['double_turn', [q(1), q(1)], [h(1)]],
  ['triple_turn', [q(1), q(1), q(1)], [qi(1)]],
  ['opposite_sandwich', [q(1), q(4), qi(1)], [q(4)]],
  ['nested_cancel', [q(1), q(0), qi(0), qi(1)], []],
  ['opposite_nested_cancel', [q(1), q(4), qi(1), qi(4)], []],
  ['slice_sandwich', [q(1), q(12), qi(1)], [q(12)]],
  ['rotation_sandwich', [q(15), q(1), qi(15)], [q(1)]],
  ['cross_axis_kept', [q(1), q(0), qi(1)], [q(1), q(0), qi(1)]],
  ['mixed_run', [q(4), q(15), qi(4), q(1)], [q(1), q(15)]],
];
for (const [name, input, output] of fixtures) {
  wordLaw(`simplify_${name}`, `M.simplify_moves(${word(input)})`, word(output));
  wordLaw(`simplify_${name}_idempotent`, `M.simplify_moves(M.simplify_moves(${word(input)}))`, word(output));
  stateLaw(`preserve_${name}`, `M.run(M.simplify_moves(${word(input)}), s)`, run(input));
}
for (const [a, b] of [['R', 'L'], ['U', 'D'], ['F', 'B']] as const)
  stateLaw(`opposite_${a}${b}`, run([q(idx(a)), q(idx(b))]), run([q(idx(b)), q(idx(a))]));
await Bun.write(join(import.meta.dir, 'LAWS.bend'), laws);
await Bun.write(join(import.meta.dir, 'PROOF.bend'), proof);
console.log(`${count} laws`);

import tables from './move-tables.json';
import fixtures from './fixtures.json';
import { orbits,slots,widths,type Snapshot } from './shared';
import { mkdir } from 'node:fs/promises';
const dir=new URL('./generated/',import.meta.url).pathname;
await mkdir(dir,{recursive:true});
export const fields=orbits.flatMap(o=>slots[o].flatMap((_,i)=>Array.from({length:widths[o]},(_,j)=>`${(o==="CENTERS"?"m":o[0]!.toLowerCase())}${i}s${j}`)));
const state=(xs:(string|number)[])=>`State{${xs.join(', ')}}`;
const solved=orbits.flatMap(o=>slots[o].flatMap((_,i)=>Array.from({length:widths[o]},(_,j)=>i*4+j)));
let core=`import Base\n\n# Generated from the frozen move tables; research only.\ntype State is Data:\n  State{${fields.map(f=>`${f}: U32`).join(', ')}}\n\ndef solved() -> State:\n  ${state(solved)}\n`;
let laws='import Base\nimport ./core.bend as C\n';
let proof='import Base\nimport ./core.bend as C\nimport ./LAWS.bend as L\n';
for(const move of [...'URFDLB']) {
  const table=tables[move as keyof typeof tables];
  const permutation=orbits.flatMap(o=>slots[o].flatMap((_,i)=>Array.from({length:widths[o]},(_,j)=>`${(o==="CENTERS"?"m":o[0]!.toLowerCase())}${table[o].permutation[i]}s${(j-table[o].orientationDelta[i]!+widths[o])%widths[o]}`)));
  const inv=fields.map(f=>fields[permutation.indexOf(f)]!);
  const name=move.toLowerCase();
  for(const [suffix,values] of [['',permutation],['_inverse',inv]] as const) {
    core+=`\ndef ${name}${suffix}(s: State) -> State:\n  match s:\n    case ${state(fields)}:\n      ${state([...values])}\n`;
  }
  for(const [suffix,expr] of [
    ['inverse',`C.${name}_inverse(C.${name}(s))`],
    ['reverse_inverse',`C.${name}(C.${name}_inverse(s))`],
    ['four_turns',`C.${name}(C.${name}(C.${name}(C.${name}(s))))`],
  ]) {
    laws+=`\nlaw ${name}_${suffix}:\n  for +s: C.State\n  {${expr} == s : C.State}\n`;
    proof+=`\ndef L.${name}_${suffix}(s):\n  match s:\n    case C.${state(fields)}:\n      {==}\n`;
  }
}
const fixture=fixtures.find(f=>f.alg==="R U R' U'")!.state as Snapshot;
laws+='\nlaw sequence_inverse:\n  for +s: C.State\n  {C.r_inverse(C.u_inverse(C.r(C.u(C.u_inverse(C.r_inverse(C.u(C.r(s)))))))) == s : C.State}\n';
proof+=`\ndef L.sequence_inverse(s):\n  match s:\n    case C.${state(fields)}:\n      {==}\n`;
const values=orbits.flatMap(o=>slots[o].flatMap((_,i)=>Array.from({length:widths[o]},(_,j)=>fixture[o].pieces[i]!*4+(j-fixture[o].orientation[i]!+widths[o])%widths[o])));
laws+=`\nlaw expected_commutator:\n  {C.u_inverse(C.r_inverse(C.u(C.r(C.solved())))) == C.${state(values)} : C.State}\n`;
proof+='\ndef L.expected_commutator():\n  {==}\n';
await Bun.write(`${dir}core.bend`,core);
await Bun.write(`${dir}LAWS.bend`,laws);
await Bun.write(`${dir}PROOF.bend`,proof);
console.log(`generated ${fields.length} scalar slots; 20 laws`);

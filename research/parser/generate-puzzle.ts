import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import tables from './puzzle-tables.json';
import fixtures from './puzzle-fixtures.json';
const root=import.meta.dir;
const orbits=['CORNERS','EDGES','CENTERS'] as const;
const counts={CORNERS:8,EDGES:12,CENTERS:6},widths={CORNERS:3,EDGES:2,CENTERS:4};
const prefix=(o:string)=>o==='CENTERS'?'m':o[0]!.toLowerCase();
const fields=orbits.flatMap(o=>Array.from({length:counts[o]},(_,i)=>Array.from({length:widths[o]},(_,j)=>`${prefix(o)}${i}s${j}`)).flat());
const state=(values:(string|number)[])=>`CubeState{${values.join(', ')}}`;
const solved=orbits.flatMap(o=>Array.from({length:counts[o]},(_,i)=>Array.from({length:widths[o]},(_,j)=>i*4+j)).flat());
let core=`import Base\nimport ../core.bend as C\n\ntype CubeState is Data:\n  CubeState{${fields.map(f=>`${f}: U32`).join(', ')}}\n\ndef solved() -> CubeState:\n  ${state(solved)}\n`;
let laws='import Base\nimport ./puzzle.bend as P\n',proof='import Base\nimport ./puzzle.bend as P\nimport ./PUZZLE-LAWS.bend as L\n';
const names=Object.keys(tables) as (keyof typeof tables)[];
for(const [id,name] of names.entries()){
 const table=tables[name];
 const permutation=orbits.flatMap(o=>Array.from({length:counts[o]},(_,i)=>Array.from({length:widths[o]},(_,j)=>`${prefix(o)}${table[o].permutation[i]}s${(j-table[o].orientationDelta[i]!+widths[o])%widths[o]}`)).flat());
 const inv=fields.map(f=>fields[permutation.indexOf(f)]!);
 for(const [suffix,values] of [['',permutation],['_inverse',inv]] as const)core+=`\ndef m${id}${suffix}(s: CubeState) -> CubeState:\n  match s:\n    case ${state(fields)}:\n      ${state([...values])}\n`;
 for(const [suffix,expression] of [['inverse',`P.m${id}_inverse(P.m${id}(s))`],['reverse_inverse',`P.m${id}(P.m${id}_inverse(s))`],['four',`P.m${id}(P.m${id}(P.m${id}(P.m${id}(s))))`]]){
   laws+=`\nlaw m${id}_${suffix}:\n  for +s: P.CubeState\n  {${expression} == s : P.CubeState}\n`;
   proof+=`\ndef L.m${id}_${suffix}(s):\n  match s:\n    case P.${state(fields)}:\n      {==}\n`;
 }
}
core+='\ndef step(family: Nat, reversed: Bool, s: CubeState) -> CubeState:\n  match family reversed:\n';
for(const [id]of names.entries())core+=`    case ${id}n False{}: m${id}(s)\n    case ${id}n True{}: m${id}_inverse(s)\n`;
core+=`    case _ _: s\n\ndef repeated(n: Nat, +family: Nat, +reversed: Bool, s: CubeState) -> CubeState:\n  match n:\n    case 0n: s\n    case 1n+k: repeated(k, family, reversed, step(family, reversed, s))\n\ntype AppliedMove is Data:\n  AppliedMove{state: CubeState}\n  UnsupportedMove{}\n\ndef checked(supported: Bool, family: Nat, amount: Nat, reversed: Bool, s: CubeState) -> AppliedMove:\n  match supported:\n    case False{}: UnsupportedMove{}\n    case True{}: AppliedMove{repeated(Nat.mod(amount, 4n), family, reversed, s)}\n\ndef apply(move: C.Move, s: CubeState) -> AppliedMove:\n  match move:\n    case C.Primitive{+family, amount, reversed}: checked(Nat.is_le(family, ${names.length-1}n), family, amount, reversed, s)\n`;
const fixture=fixtures.find(f=>f.alg==="R U R' U'")!;
const expected=orbits.flatMap(o=>Array.from({length:counts[o]},(_,i)=>Array.from({length:widths[o]},(_,j)=>fixture.state[o].pieces[i]!*4+(j-fixture.state[o].orientation[i]!+widths[o])%widths[o])).flat());
laws+=`\nlaw commutator_state:\n  {P.m0_inverse(P.m1_inverse(P.m0(P.m1(P.solved())))) == P.${state(expected)} : P.CubeState}\n`;
proof+='\ndef L.commutator_state(): {==}\n';
await mkdir(join(root,'generated'),{recursive:true});
for(const [name,text]of [['puzzle.bend',core],['PUZZLE-LAWS.bend',laws],['PUZZLE-PROOF.bend',proof]])await Bun.write(join(root,'generated',name!),text!);
console.log('generated 18-family marked 3×3 puzzle and 55 laws');

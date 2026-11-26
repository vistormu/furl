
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
let core=`import Base\nimport ../sequence/core.bend as C\nimport ./slots.bend as S\n\ntype CubeState is Data:\n  CubeState{${fields.map(f=>`${f}: U32`).join(', ')}}\n\ndef solved() -> CubeState:\n  ${state(solved)}\n`;
let laws='import Base\nimport ./puzzle.bend as P\nimport ./slots.bend as S\n',proof='import Base\nimport ./puzzle.bend as P\nimport ./slots.bend as S\nimport ./LAWS.bend as L\n';

// Exact-state decoders and the analysis entry point (the analysis itself lives in slots.bend).
const names3=['a','b','c','d'];
core+=`\ndef zero_mark(t: U32) -> Bool:\n  U32.is_zero(U32.and(t, 3))\n\ndef piece_of(t: U32) -> Nat:\n  U32.to_nat(U32.shrn(t, 2n))\n\ndef pick(z: Bool, n: Nat, rest: Nat) -> Nat:\n  match z:\n    case True{}: n\n    case False{}: rest\n`;
for(const w of [2,3,4]){
  const ps=names3.slice(0,w).map(n=>n+': U32').join(', ');
  const twist=names3.slice(0,w).reduceRight((rest,n,i)=>i===w-1?String(i)+'n':`pick(zero_mark(${n}), ${i}n, ${rest})`,'');
  core+=`\ndef slot${w}(+a: U32, ${ps.split(', ').slice(1).map((p,i)=>'+'+p).join(', ')}) -> S.Slot:\n  S.Slot{piece_of(a), ${twist}}\n`;
}
const decodeName={CORNERS:'corner_slots',EDGES:'edge_slots',CENTERS:'center_slots'} as const;
for(const o of orbits){
  const slots=Array.from({length:counts[o]},(_,i)=>`slot${widths[o]}(${Array.from({length:widths[o]},(_,j)=>`${prefix(o)}${i}s${j}`).join(', ')})`);
  core+=`\ndef ${decodeName[o]}(s: CubeState) -> S.Slots:\n  match s:\n    case ${state(fields)}:\n      ${slots.reduceRight((rest,x)=>`S.Slots{${x}, ${rest}}`,'S.NoSlots{}')}\n`;
}
core+=`\ntype Analysis is Data:\n  Analysis{corners: S.Orbit, edges: S.Orbit, centers: S.Orbit}\n\ndef analyze(+s: CubeState) -> Analysis:\n  Analysis{S.analyze_orbit(corner_slots(s)), S.analyze_orbit(edge_slots(s)), S.analyze_orbit(center_slots(s))}\n\ndef corner_cycles(a: Analysis) -> S.Cycles:\n  match a:\n    case Analysis{corners, edges, centers}:\n      match corners:\n        case S.Orbit{cycles, effects, changes}: cycles\n\ndef center_changes(a: Analysis) -> S.Effects:\n  match a:\n    case Analysis{corners, edges, centers}:\n      match centers:\n        case S.Orbit{cycles, effects, changes}: changes\n`;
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

const none='S.Orbit{S.NoCycles{}, S.NoEffects{}, S.NoEffects{}}';
laws+=`\nlaw analysis_solved:\n  {P.analyze(P.solved()) == P.Analysis{${none}, ${none}, ${none}} : P.Analysis}\n`;
proof+='\ndef L.analysis_solved(): {==}\n';
laws+=`\nlaw analysis_fourth_power:\n  {P.analyze(P.m0(P.m0(P.m0(P.m0(P.solved()))))) == P.Analysis{${none}, ${none}, ${none}} : P.Analysis}\n`;
proof+='\ndef L.analysis_fourth_power(): {==}\n';
laws+=`\nlaw analysis_u_turn_corner_cycle:\n  {P.corner_cycles(P.analyze(P.m0(P.solved()))) == S.Cycles{S.Nats{0n, S.Nats{3n, S.Nats{2n, S.Nats{1n, S.NoNats{}}}}}, S.NoCycles{}} : S.Cycles}\n`;
proof+='\ndef L.analysis_u_turn_corner_cycle(): {==}\n';
laws+=`\nlaw analysis_u_turn_center_twist:\n  {P.center_changes(P.analyze(P.m0(P.solved()))) == S.Effects{S.Effect{0n, 0n, False{}, 1n}, S.NoEffects{}} : S.Effects}\n`;
proof+='\ndef L.analysis_u_turn_center_twist(): {==}\n';

for(const [name,text]of [['puzzle.bend',core],['LAWS.bend',laws],['PROOF.bend',proof]])await Bun.write(join(root,name!),text!);
console.log('generated 18-family marked 3×3 puzzle and 59 laws');

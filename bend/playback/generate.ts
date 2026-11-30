// Regenerates LAWS.bend and PROOF.bend for the playback machine: `bun bend/playback/generate.ts`.
import {join} from 'node:path';
type Slot = 'v' | 'c' | 'l' | 'p' | 'ok' | 'st' | 'tab' | 'si' | 'sp';
const ORDER: Slot[] = ['v', 'c', 'l', 'p', 'ok', 'st', 'tab', 'si', 'sp'];
const TYPES: Record<Slot, string> = {v: 'Nat', c: 'Nat', l: 'Nat', p: 'Bool', ok: 'Bool', st: 'Bool', tab: 'M.Tab', si: 'Bool', sp: 'Nat'};
const st = (over: Partial<Record<Slot, string>> = {}) => `M.State{${ORDER.map(s => over[s] ?? s).join(', ')}}`;
const fixed = (over: Partial<Record<Slot, string>>) => Object.keys(over) as Slot[];
let laws = 'import Base\nimport ./playback.bend as M\n', proof = 'import Base\nimport ./playback.bend as M\nimport ./LAWS.bend as L\n';
let count = 0;
const hyp = {ev: 'Nat', nc: 'Nat', nl: 'Nat', to: 'M.Tab', target: 'Nat', enabled: 'Bool', index: 'Nat'};
function law(name: string, over: Partial<Record<Slot, string>>, extra: (keyof typeof hyp)[], body: string, proofBody = '{==}', hypothesis = '') {
  count++;
  const params = [...ORDER.filter(s => !fixed(over).includes(s)), ...extra];
  const types = (n: string) => (n in hyp ? hyp[n as keyof typeof hyp] : TYPES[n as Slot]);
  laws += `\nlaw ${name}:\n${params.map(p => `  for ${p}: ${types(p)}\n`).join('')}${hypothesis ? `  for h: ${hypothesis}\n` : ''}  ${body}\n`;
  proof += `\ndef L.${name}(${[...params, ...(hypothesis ? ['h'] : [])].join(', ')}):\n  ${proofBody.replaceAll('\n', '\n  ')}\n`;
}
const eq = (a: string, b: string) => `{${a} == ${b} : M.PlaybackState}`;
const T = 'True{}', F = 'False{}';

// shared lemmas
laws += '\nlaw clamp_leq:\n  for x: Nat\n  for l: Nat\n  {M.leq(M.clamp(x, l), l) == True{} : Bool}\n';
proof += `\ndef L.clamp_leq(x, l):\n  match x:\n    case 0n: {==}\n    case 1n+y:\n      match l:\n        case 0n: {==}\n        case 1n+p:\n          %L.clamp_leq(y, p) : {M.leq(M.clamp(y, p), p) == _ : Bool}\n          {==}\n`;
laws += '\nlaw same_refl:\n  for n: Nat\n  {M.same(n, n) == True{} : Bool}\n';
proof += `\ndef L.same_refl(n):\n  match n:\n    case 0n: {==}\n    case 1n+p:\n      %L.same_refl(p) : {M.same(p, p) == _ : Bool}\n      {==}\n`;
count += 2;

law('init_state', {}, [], '{M.init() == M.State{0n, 0n, 0n, False{}, True{}, False{}, M.PlaybackTab{}, False{}, 1n} : M.PlaybackState}', '{==}');
laws = laws.replace(/\nlaw init_state:\n(?:  for .*\n)+/, '\nlaw init_state:\n');
proof = proof.replace(/def L\.init_state\([^)]*\)/, 'def L.init_state()');

law('edit_valid_keeps_cursor', {}, ['nl'], eq(`M.edit_valid(${st()}, nl)`, `M.State{1n+v, M.clamp(c, nl), nl, ${F}, ${T}, ${F}, tab, si, sp}`));
law('edit_invalid_marks_stale', {}, [], eq(`M.edit_invalid(${st()})`, `M.State{1n+v, c, l, ${F}, ${F}, ${T}, tab, si, sp}`));
law('switch_tab_pauses_keeps_cursor', {}, ['to'], eq(`M.switch_tab(${st()}, to)`, `M.State{1n+v, c, l, ${F}, ok, st, to, si, sp}`));
law('complete_invalid_noop', {ok: F}, ['ev', 'nc'], eq(`M.complete_step(${st({ok: F})}, ev, nc)`, st({ok: F})));
law('complete_stale_noop', {}, ['ev', 'nc'], eq(`M.complete_step(${st()}, ev, nc)`, st()),
  `match p:\n  case False{}:\n    match ok:\n      case False{}: {==}\n      case True{}: {==}\n  case True{}:\n    match ok:\n      case False{}: {==}\n      case True{}:\n        %Equal.sym(Bool, M.same(ev, v), False{}, h) : {M.complete_decided(_, ${st({ok: T, p: T})}, nc) == ${st({ok: T, p: T})} : M.PlaybackState}\n        {==}`,
  '{M.same(ev, v) == False{} : Bool}');
law('complete_paused_noop', {p: F}, ['ev', 'nc'], eq(`M.complete_step(${st({p: F})}, ev, nc)`, st({p: F})), 'match ok:\n  case False{}: {==}\n  case True{}: {==}');
law('complete_fresh_bounded', {ok: T, p: T}, ['nc'], `{M.leq(M.cursor(M.complete_step(${st({ok: T, p: T})}, v, nc)), l) == True{} : Bool}`,
  `%Equal.sym(Bool, M.same(v, v), True{}, L.same_refl(v)) : {M.leq(M.cursor(M.complete_decided(_, ${st({ok: T, p: T})}, nc)), l) == True{} : Bool}\nL.clamp_leq(nc, l)`);
for (const [name, call, target] of [['step_next', 'M.step_next', '1n+c'], ['step_prev', 'M.step_prev', 'M.pred(c)']] as const) {
  law(`${name}_valid`, {ok: T}, [], eq(`${call}(${st({ok: T})})`, `M.State{1n+v, M.clamp(${target}, l), l, ${F}, ${T}, st, tab, si, sp}`));
  law(`${name}_bounded`, {ok: T}, [], `{M.leq(M.cursor(${call}(${st({ok: T})})), l) == True{} : Bool}`, `L.clamp_leq(${target}, l)`);
  law(`${name}_invalid_noop`, {ok: F}, [], eq(`${call}(${st({ok: F})})`, st({ok: F})));
}
law('scrub_valid', {ok: T}, ['target'], eq(`M.scrub(${st({ok: T})}, target)`, `M.State{1n+v, M.clamp(target, l), l, ${F}, ${T}, st, tab, si, sp}`));
law('scrub_bounded', {ok: T}, ['target'], `{M.leq(M.cursor(M.scrub(${st({ok: T})}, target)), l) == True{} : Bool}`, `L.clamp_leq(target, l)`);
law('scrub_invalid_noop', {ok: F}, ['target'], eq(`M.scrub(${st({ok: F})}, target)`, st({ok: F})));
law('reset_valid', {ok: T}, [], eq(`M.reset(${st({ok: T})})`, `M.State{1n+v, 0n, l, ${F}, ${T}, st, tab, si, sp}`));
law('reset_invalid_noop', {ok: F}, [], eq(`M.reset(${st({ok: F})})`, st({ok: F})));
law('pause_bumps_version', {}, [], eq(`M.pause(${st()})`, `M.State{1n+v, M.clamp(c, l), l, ${F}, ok, st, tab, si, sp}`));
law('play_invalid_noop', {ok: F}, [], eq(`M.play(${st({ok: F})})`, st({ok: F})));
law('play_empty_noop', {l: '0n'}, [], eq(`M.play(${st({l: '0n'})})`, st({l: '0n'})), 'match ok:\n  case False{}: {==}\n  case True{}: {==}');
law('set_simplified_valid', {ok: T}, ['enabled', 'nl'], eq(`M.set_simplified(${st({ok: T})}, enabled, nl)`, `M.State{1n+v, M.keep_step(M.same(c, l), c, nl), nl, ${F}, ${T}, st, tab, enabled, sp}`));
law('set_simplified_invalid_noop', {ok: F}, ['enabled', 'nl'], eq(`M.set_simplified(${st({ok: F})}, enabled, nl)`, st({ok: F})));
await Bun.write(join(import.meta.dir, 'LAWS.bend'), laws);
await Bun.write(join(import.meta.dir, 'PROOF.bend'), proof);
console.log(`${count} laws`);

import Base
import ./playback.bend as M

law clamp_leq:
  for x: Nat
  for l: Nat
  {M.leq(M.clamp(x, l), l) == True{} : Bool}

law same_refl:
  for n: Nat
  {M.same(n, n) == True{} : Bool}

law init_state:
  {M.init() == M.State{0n, 0n, 0n, False{}, True{}, False{}, M.PlaybackTab{}, False{}, 2n} : M.PlaybackState}

law edit_valid_keeps_cursor:
  for v: Nat
  for c: Nat
  for l: Nat
  for p: Bool
  for ok: Bool
  for st: Bool
  for tab: M.Tab
  for si: Bool
  for sp: Nat
  for nl: Nat
  {M.edit_valid(M.State{v, c, l, p, ok, st, tab, si, sp}, nl) == M.State{1n+v, M.clamp(c, nl), nl, False{}, True{}, False{}, tab, si, sp} : M.PlaybackState}

law edit_invalid_marks_stale:
  for v: Nat
  for c: Nat
  for l: Nat
  for p: Bool
  for ok: Bool
  for st: Bool
  for tab: M.Tab
  for si: Bool
  for sp: Nat
  {M.edit_invalid(M.State{v, c, l, p, ok, st, tab, si, sp}) == M.State{1n+v, c, l, False{}, False{}, True{}, tab, si, sp} : M.PlaybackState}

law switch_tab_pauses_keeps_cursor:
  for v: Nat
  for c: Nat
  for l: Nat
  for p: Bool
  for ok: Bool
  for st: Bool
  for tab: M.Tab
  for si: Bool
  for sp: Nat
  for to: M.Tab
  {M.switch_tab(M.State{v, c, l, p, ok, st, tab, si, sp}, to) == M.State{1n+v, c, l, False{}, ok, st, to, si, sp} : M.PlaybackState}

law complete_invalid_noop:
  for v: Nat
  for c: Nat
  for l: Nat
  for p: Bool
  for st: Bool
  for tab: M.Tab
  for si: Bool
  for sp: Nat
  for ev: Nat
  for nc: Nat
  {M.complete_step(M.State{v, c, l, p, False{}, st, tab, si, sp}, ev, nc) == M.State{v, c, l, p, False{}, st, tab, si, sp} : M.PlaybackState}

law complete_stale_noop:
  for v: Nat
  for c: Nat
  for l: Nat
  for p: Bool
  for ok: Bool
  for st: Bool
  for tab: M.Tab
  for si: Bool
  for sp: Nat
  for ev: Nat
  for nc: Nat
  for h: {M.same(ev, v) == False{} : Bool}
  {M.complete_step(M.State{v, c, l, p, ok, st, tab, si, sp}, ev, nc) == M.State{v, c, l, p, ok, st, tab, si, sp} : M.PlaybackState}

law complete_paused_noop:
  for v: Nat
  for c: Nat
  for l: Nat
  for ok: Bool
  for st: Bool
  for tab: M.Tab
  for si: Bool
  for sp: Nat
  for ev: Nat
  for nc: Nat
  {M.complete_step(M.State{v, c, l, False{}, ok, st, tab, si, sp}, ev, nc) == M.State{v, c, l, False{}, ok, st, tab, si, sp} : M.PlaybackState}

law complete_fresh_bounded:
  for v: Nat
  for c: Nat
  for l: Nat
  for st: Bool
  for tab: M.Tab
  for si: Bool
  for sp: Nat
  for nc: Nat
  {M.leq(M.cursor(M.complete_step(M.State{v, c, l, True{}, True{}, st, tab, si, sp}, v, nc)), l) == True{} : Bool}

law step_next_valid:
  for v: Nat
  for c: Nat
  for l: Nat
  for p: Bool
  for st: Bool
  for tab: M.Tab
  for si: Bool
  for sp: Nat
  {M.step_next(M.State{v, c, l, p, True{}, st, tab, si, sp}) == M.State{1n+v, M.clamp(1n+c, l), l, False{}, True{}, st, tab, si, sp} : M.PlaybackState}

law step_next_bounded:
  for v: Nat
  for c: Nat
  for l: Nat
  for p: Bool
  for st: Bool
  for tab: M.Tab
  for si: Bool
  for sp: Nat
  {M.leq(M.cursor(M.step_next(M.State{v, c, l, p, True{}, st, tab, si, sp})), l) == True{} : Bool}

law step_next_invalid_noop:
  for v: Nat
  for c: Nat
  for l: Nat
  for p: Bool
  for st: Bool
  for tab: M.Tab
  for si: Bool
  for sp: Nat
  {M.step_next(M.State{v, c, l, p, False{}, st, tab, si, sp}) == M.State{v, c, l, p, False{}, st, tab, si, sp} : M.PlaybackState}

law step_prev_valid:
  for v: Nat
  for c: Nat
  for l: Nat
  for p: Bool
  for st: Bool
  for tab: M.Tab
  for si: Bool
  for sp: Nat
  {M.step_prev(M.State{v, c, l, p, True{}, st, tab, si, sp}) == M.State{1n+v, M.clamp(M.pred(c), l), l, False{}, True{}, st, tab, si, sp} : M.PlaybackState}

law step_prev_bounded:
  for v: Nat
  for c: Nat
  for l: Nat
  for p: Bool
  for st: Bool
  for tab: M.Tab
  for si: Bool
  for sp: Nat
  {M.leq(M.cursor(M.step_prev(M.State{v, c, l, p, True{}, st, tab, si, sp})), l) == True{} : Bool}

law step_prev_invalid_noop:
  for v: Nat
  for c: Nat
  for l: Nat
  for p: Bool
  for st: Bool
  for tab: M.Tab
  for si: Bool
  for sp: Nat
  {M.step_prev(M.State{v, c, l, p, False{}, st, tab, si, sp}) == M.State{v, c, l, p, False{}, st, tab, si, sp} : M.PlaybackState}

law scrub_valid:
  for v: Nat
  for c: Nat
  for l: Nat
  for p: Bool
  for st: Bool
  for tab: M.Tab
  for si: Bool
  for sp: Nat
  for target: Nat
  {M.scrub(M.State{v, c, l, p, True{}, st, tab, si, sp}, target) == M.State{1n+v, M.clamp(target, l), l, False{}, True{}, st, tab, si, sp} : M.PlaybackState}

law scrub_bounded:
  for v: Nat
  for c: Nat
  for l: Nat
  for p: Bool
  for st: Bool
  for tab: M.Tab
  for si: Bool
  for sp: Nat
  for target: Nat
  {M.leq(M.cursor(M.scrub(M.State{v, c, l, p, True{}, st, tab, si, sp}, target)), l) == True{} : Bool}

law scrub_invalid_noop:
  for v: Nat
  for c: Nat
  for l: Nat
  for p: Bool
  for st: Bool
  for tab: M.Tab
  for si: Bool
  for sp: Nat
  for target: Nat
  {M.scrub(M.State{v, c, l, p, False{}, st, tab, si, sp}, target) == M.State{v, c, l, p, False{}, st, tab, si, sp} : M.PlaybackState}

law reset_valid:
  for v: Nat
  for c: Nat
  for l: Nat
  for p: Bool
  for st: Bool
  for tab: M.Tab
  for si: Bool
  for sp: Nat
  {M.reset(M.State{v, c, l, p, True{}, st, tab, si, sp}) == M.State{1n+v, 0n, l, False{}, True{}, st, tab, si, sp} : M.PlaybackState}

law reset_invalid_noop:
  for v: Nat
  for c: Nat
  for l: Nat
  for p: Bool
  for st: Bool
  for tab: M.Tab
  for si: Bool
  for sp: Nat
  {M.reset(M.State{v, c, l, p, False{}, st, tab, si, sp}) == M.State{v, c, l, p, False{}, st, tab, si, sp} : M.PlaybackState}

law pause_bumps_version:
  for v: Nat
  for c: Nat
  for l: Nat
  for p: Bool
  for ok: Bool
  for st: Bool
  for tab: M.Tab
  for si: Bool
  for sp: Nat
  {M.pause(M.State{v, c, l, p, ok, st, tab, si, sp}) == M.State{1n+v, M.clamp(c, l), l, False{}, ok, st, tab, si, sp} : M.PlaybackState}

law play_invalid_noop:
  for v: Nat
  for c: Nat
  for l: Nat
  for p: Bool
  for st: Bool
  for tab: M.Tab
  for si: Bool
  for sp: Nat
  {M.play(M.State{v, c, l, p, False{}, st, tab, si, sp}) == M.State{v, c, l, p, False{}, st, tab, si, sp} : M.PlaybackState}

law play_empty_noop:
  for v: Nat
  for c: Nat
  for p: Bool
  for ok: Bool
  for st: Bool
  for tab: M.Tab
  for si: Bool
  for sp: Nat
  {M.play(M.State{v, c, 0n, p, ok, st, tab, si, sp}) == M.State{v, c, 0n, p, ok, st, tab, si, sp} : M.PlaybackState}

law set_simplified_valid:
  for v: Nat
  for c: Nat
  for l: Nat
  for p: Bool
  for st: Bool
  for tab: M.Tab
  for si: Bool
  for sp: Nat
  for enabled: Bool
  for nl: Nat
  {M.set_simplified(M.State{v, c, l, p, True{}, st, tab, si, sp}, enabled, nl) == M.State{1n+v, M.keep_step(M.same(c, l), c, nl), nl, False{}, True{}, st, tab, enabled, sp} : M.PlaybackState}

law set_simplified_invalid_noop:
  for v: Nat
  for c: Nat
  for l: Nat
  for p: Bool
  for st: Bool
  for tab: M.Tab
  for si: Bool
  for sp: Nat
  for enabled: Bool
  for nl: Nat
  {M.set_simplified(M.State{v, c, l, p, False{}, st, tab, si, sp}, enabled, nl) == M.State{v, c, l, p, False{}, st, tab, si, sp} : M.PlaybackState}

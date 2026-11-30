import Base
import ./playback.bend as M
import ./LAWS.bend as L

def L.clamp_leq(x, l):
  match x:
    case 0n: {==}
    case 1n+y:
      match l:
        case 0n: {==}
        case 1n+p:
          %L.clamp_leq(y, p) : {M.leq(M.clamp(y, p), p) == _ : Bool}
          {==}

def L.same_refl(n):
  match n:
    case 0n: {==}
    case 1n+p:
      %L.same_refl(p) : {M.same(p, p) == _ : Bool}
      {==}

def L.init_state():
  {==}

def L.edit_valid_keeps_cursor(v, c, l, p, ok, st, tab, si, sp, nl):
  {==}

def L.edit_invalid_marks_stale(v, c, l, p, ok, st, tab, si, sp):
  {==}

def L.switch_tab_pauses_keeps_cursor(v, c, l, p, ok, st, tab, si, sp, to):
  {==}

def L.complete_invalid_noop(v, c, l, p, st, tab, si, sp, ev, nc):
  {==}

def L.complete_stale_noop(v, c, l, p, ok, st, tab, si, sp, ev, nc, h):
  match p:
    case False{}:
      match ok:
        case False{}: {==}
        case True{}: {==}
    case True{}:
      match ok:
        case False{}: {==}
        case True{}:
          %Equal.sym(Bool, M.same(ev, v), False{}, h) : {M.complete_decided(_, M.State{v, c, l, True{}, True{}, st, tab, si, sp}, nc) == M.State{v, c, l, True{}, True{}, st, tab, si, sp} : M.PlaybackState}
          {==}

def L.complete_paused_noop(v, c, l, ok, st, tab, si, sp, ev, nc):
  match ok:
    case False{}: {==}
    case True{}: {==}

def L.complete_fresh_bounded(v, c, l, st, tab, si, sp, nc):
  %Equal.sym(Bool, M.same(v, v), True{}, L.same_refl(v)) : {M.leq(M.cursor(M.complete_decided(_, M.State{v, c, l, True{}, True{}, st, tab, si, sp}, nc)), l) == True{} : Bool}
  L.clamp_leq(nc, l)

def L.step_next_valid(v, c, l, p, st, tab, si, sp):
  {==}

def L.step_next_bounded(v, c, l, p, st, tab, si, sp):
  L.clamp_leq(1n+c, l)

def L.step_next_invalid_noop(v, c, l, p, st, tab, si, sp):
  {==}

def L.step_prev_valid(v, c, l, p, st, tab, si, sp):
  {==}

def L.step_prev_bounded(v, c, l, p, st, tab, si, sp):
  L.clamp_leq(M.pred(c), l)

def L.step_prev_invalid_noop(v, c, l, p, st, tab, si, sp):
  {==}

def L.scrub_valid(v, c, l, p, st, tab, si, sp, target):
  {==}

def L.scrub_bounded(v, c, l, p, st, tab, si, sp, target):
  L.clamp_leq(target, l)

def L.scrub_invalid_noop(v, c, l, p, st, tab, si, sp, target):
  {==}

def L.reset_valid(v, c, l, p, st, tab, si, sp):
  {==}

def L.reset_invalid_noop(v, c, l, p, st, tab, si, sp):
  {==}

def L.pause_bumps_version(v, c, l, p, ok, st, tab, si, sp):
  {==}

def L.play_invalid_noop(v, c, l, p, st, tab, si, sp):
  {==}

def L.play_empty_noop(v, c, p, ok, st, tab, si, sp):
  match ok:
    case False{}: {==}
    case True{}: {==}

def L.set_simplified_valid(v, c, l, p, st, tab, si, sp, enabled, nl):
  {==}

def L.set_simplified_invalid_noop(v, c, l, p, st, tab, si, sp, enabled, nl):
  {==}

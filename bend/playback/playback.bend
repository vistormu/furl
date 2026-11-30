import Base

# Authoritative discrete playback state. The browser only reports events (frame completions carry the edit
# version they were started under) and renders what this module says.

type Tab is Data:
  PlaybackTab{}
  AnalyticsTab{}

type PlaybackState is Data:
  State{edit_version: Nat, cursor: Nat, length: Nat, playing: Bool, valid: Bool, stale: Bool, tab: Tab, simplified: Bool, speed_index: Nat}

# --- structural number helpers (kept structural so the proofs can induct on them) ---

def same(a: Nat, b: Nat) -> Bool:
  match a:
    case 0n:
      match b:
        case 0n: True{}
        case 1n+q: False{}
    case 1n+p:
      match b:
        case 0n: False{}
        case 1n+q: same(p, q)

def leq(a: Nat, b: Nat) -> Bool:
  match a:
    case 0n: True{}
    case 1n+p:
      match b:
        case 0n: False{}
        case 1n+q: leq(p, q)

# min(x, limit)
def clamp(x: Nat, limit: Nat) -> Nat:
  match x:
    case 0n: 0n
    case 1n+y:
      match limit:
        case 0n: 0n
        case 1n+p: 1n+clamp(y, p)

def pred(x: Nat) -> Nat:
  match x:
    case 0n: 0n
    case 1n+p: p

def nonzero(x: Nat) -> Bool:
  match x:
    case 0n: False{}
    case 1n+p: True{}

def both(a: Bool, b: Bool) -> Bool:
  match a:
    case False{}: False{}
    case True{}: b

def not(a: Bool) -> Bool:
  match a:
    case False{}: True{}
    case True{}: False{}

# Highest index into the playback speed presets (four presets, owned by the TypeScript adapter).
def max_speed_index() -> Nat:
  3n

def default_speed_index() -> Nat:
  1n

# --- accessors ---

def edit_version(+s: PlaybackState) -> Nat:
  match s:
    case State{+v, +c, +l, +p, +ok, +st, +tab, +si, +sp}: v

def cursor(+s: PlaybackState) -> Nat:
  match s:
    case State{+v, +c, +l, +p, +ok, +st, +tab, +si, +sp}: c

def length(+s: PlaybackState) -> Nat:
  match s:
    case State{+v, +c, +l, +p, +ok, +st, +tab, +si, +sp}: l

def playing(+s: PlaybackState) -> Bool:
  match s:
    case State{+v, +c, +l, +p, +ok, +st, +tab, +si, +sp}: p

def valid(+s: PlaybackState) -> Bool:
  match s:
    case State{+v, +c, +l, +p, +ok, +st, +tab, +si, +sp}: ok

def stale(+s: PlaybackState) -> Bool:
  match s:
    case State{+v, +c, +l, +p, +ok, +st, +tab, +si, +sp}: st

def tab_of(+s: PlaybackState) -> Tab:
  match s:
    case State{+v, +c, +l, +p, +ok, +st, +tab, +si, +sp}: tab

def simplified(+s: PlaybackState) -> Bool:
  match s:
    case State{+v, +c, +l, +p, +ok, +st, +tab, +si, +sp}: si

def speed_index(+s: PlaybackState) -> Nat:
  match s:
    case State{+v, +c, +l, +p, +ok, +st, +tab, +si, +sp}: sp

# --- transitions ---

def init() -> PlaybackState:
  State{0n, 0n, 0n, False{}, True{}, False{}, PlaybackTab{}, False{}, default_speed_index()}

# Valid input: pause, keep the cursor (clamped to the new length so a shorter sequence shows its last step) and clear the out-of-date mark.
def edit_valid(+s: PlaybackState, +new_length: Nat) -> PlaybackState:
  match s:
    case State{+v, +c, +l, +p, +ok, +st, +tab, +si, +sp}: State{1n+v, clamp(c, new_length), new_length, False{}, True{}, False{}, tab, si, sp}

# Invalid input: pause and keep the last valid cursor and length visible, marked out of date.
def edit_invalid(+s: PlaybackState) -> PlaybackState:
  match s:
    case State{+v, +c, +l, +p, +ok, +st, +tab, +si, +sp}: State{1n+v, c, l, False{}, False{}, True{}, tab, si, sp}

def moved(+s: PlaybackState, +new_cursor: Nat, now_playing: Bool) -> PlaybackState:
  match s:
    case State{+v, +c, +l, +p, +ok, +st, +tab, +si, +sp}: State{1n+v, clamp(new_cursor, l), l, now_playing, ok, st, tab, si, sp}

# Applies `changed` only while the input is valid, else keeps `s`.
def when_valid(ok: Bool, +s: PlaybackState, changed: PlaybackState) -> PlaybackState:
  match ok:
    case True{}: changed
    case False{}: s

def begin(allowed: Bool, at_end: Bool, +s: PlaybackState) -> PlaybackState:
  match allowed:
    case False{}: s
    case True{}:
      match at_end:
        case True{}: moved(s, 0n, True{})
        case False{}: moved(s, cursor(s), True{})

def play(+s: PlaybackState) -> PlaybackState:
  begin(both(valid(s), nonzero(length(s))), same(cursor(s), length(s)), s)

def pause(+s: PlaybackState) -> PlaybackState:
  moved(s, cursor(s), False{})

def toggle_decided(is_playing: Bool, +s: PlaybackState) -> PlaybackState:
  match is_playing:
    case True{}: pause(s)
    case False{}: play(s)

def toggle_play(+s: PlaybackState) -> PlaybackState:
  toggle_decided(playing(s), s)

def step_next(+s: PlaybackState) -> PlaybackState:
  when_valid(valid(s), s, moved(s, 1n+cursor(s), False{}))

def step_prev(+s: PlaybackState) -> PlaybackState:
  when_valid(valid(s), s, moved(s, pred(cursor(s)), False{}))

def scrub(+s: PlaybackState, target: Nat) -> PlaybackState:
  when_valid(valid(s), s, moved(s, target, False{}))

def reset(+s: PlaybackState) -> PlaybackState:
  when_valid(valid(s), s, moved(s, 0n, False{}))

def switch_tab(+s: PlaybackState, to: Tab) -> PlaybackState:
  match s:
    case State{+v, +c, +l, +p, +ok, +st, +tab, +si, +sp}: State{1n+v, c, l, False{}, ok, st, to, si, sp}

# Simplify swaps the turn list under the cursor: the end stays the end (same final state), any other step is clamped.
def keep_step(at_end: Bool, c: Nat, +new_length: Nat) -> Nat:
  match at_end:
    case True{}: new_length
    case False{}: clamp(c, new_length)

def simplify_changed(+s: PlaybackState, enabled: Bool, +new_length: Nat) -> PlaybackState:
  match s:
    case State{+v, +c, +l, +p, +ok, +st, +tab, +si, +sp}: State{1n+v, keep_step(same(c, l), c, new_length), new_length, False{}, ok, st, tab, enabled, sp}

def set_simplified(+s: PlaybackState, enabled: Bool, +new_length: Nat) -> PlaybackState:
  when_valid(valid(s), s, simplify_changed(s, enabled, new_length))

def set_speed(+s: PlaybackState, index: Nat) -> PlaybackState:
  match s:
    case State{+v, +c, +l, +p, +ok, +st, +tab, +si, +sp}: State{v, c, l, p, ok, st, tab, si, clamp(index, max_speed_index())}

def advanced(+s: PlaybackState, +next_cursor: Nat) -> PlaybackState:
  match s:
    case State{+v, +c, +l, +p, +ok, +st, +tab, +si, +sp}: State{v, clamp(next_cursor, l), l, both(p, not(same(clamp(next_cursor, l), l))), ok, st, tab, si, sp}

# Every pause, play, navigation and tab switch bumps the edit version, so an animation started earlier cannot complete into the new state;
# completions are also ignored while paused.
# Stale-result guard: a completion from an older (or newer) edit version, or one arriving while the input is invalid, changes nothing.
def complete_decided(fresh: Bool, +s: PlaybackState, +next_cursor: Nat) -> PlaybackState:
  match fresh:
    case False{}: s
    case True{}: advanced(s, next_cursor)

def complete_step(+s: PlaybackState, event_version: Nat, +next_cursor: Nat) -> PlaybackState:
  complete_decided(both(valid(s), both(playing(s), same(event_version, edit_version(s)))), s, next_cursor)

import Base
import ../sequence/core.bend as C
import ../puzzle3x3/puzzle.bend as P

# Algebraic simplifier for the 18 primitive families of the 3x3x3.
#
# Every family turns a set of layers about one of three axes, so any two families on the same axis commute
# as exact piece-state transformations (orientation and marked centers included). Turns on different axes
# are never reordered. The simplifier therefore keeps each maximal same-axis run sorted by family index with
# one canonical turn per family (quarter counts added mod 4, zero counts dropped). Canonical turns are
# R (1 quarter), R2 (2 quarters, not reversed) and R' (3 quarters, written as one reversed quarter).
# Families outside the 3x3x3 table are left untouched and never merged or moved.

# 0 = x axis (R L Rw Lw M x), 1 = y axis (U D Uw Dw E y), 2 = z axis (F B Fw Bw S z), 3 = unsupported.
def axis(family: Nat) -> Nat:
  match family:
    case 0n: 1n
    case 1n: 0n
    case 2n: 2n
    case 3n: 1n
    case 4n: 0n
    case 5n: 2n
    case 6n: 1n
    case 7n: 0n
    case 8n: 2n
    case 9n: 1n
    case 10n: 0n
    case 11n: 2n
    case 12n: 0n
    case 13n: 1n
    case 14n: 2n
    case 15n: 0n
    case 16n: 1n
    case 17n: 2n
    case _: 3n

def negate_quarters(r: Nat) -> Nat:
  match r:
    case 1n: 3n
    case 2n: 2n
    case 3n: 1n
    case _: 0n

def reduce_quarters(r: Nat, reversed: Bool) -> Nat:
  match reversed:
    case False{}: r
    case True{}: negate_quarters(r)

# Net clockwise quarter turns of one primitive, in 0..3.
def quarters(amount: Nat, reversed: Bool) -> Nat:
  reduce_quarters(Nat.mod(amount, 4n), reversed)

# Prepends the canonical turn of `q` quarters (0..3) of `family`.
def with_turns(family: Nat, q: Nat, rest: C.Moves) -> C.Moves:
  match q:
    case 1n: C.Next{C.Primitive{family, 1n, False{}}, rest}
    case 2n: C.Next{C.Primitive{family, 2n, False{}}, rest}
    case 3n: C.Next{C.Primitive{family, 1n, True{}}, rest}
    case _: rest

def head_quarters(m: C.Move) -> Nat:
  match m:
    case C.Primitive{family, amount, reversed}: quarters(amount, reversed)

def head_family(m: C.Move) -> Nat:
  match m:
    case C.Primitive{family, amount, reversed}: family

# Decides where the new turn goes relative to the head `h` of the run; `rest` is the new turn inserted
# into the tail, used only when the head stays in front.
def choose(same_axis: Bool, same_family: Bool, before: Bool, family: Nat, q: Nat, h: C.Move, t: C.Moves, rest: C.Moves) -> C.Moves:
  match same_axis:
    case False{}: with_turns(family, q, C.Next{h, t})
    case True{}:
      match same_family:
        case True{}: with_turns(family, Nat.mod(Nat.add(q, head_quarters(h)), 4n), t)
        case False{}:
          match before:
            case True{}: with_turns(family, q, C.Next{h, t})
            case False{}: C.Next{h, rest}

# Inserts `q` quarters of `family` into the leading same-axis run of `ms`.
def insert_run(+family: Nat, +q: Nat, ms: C.Moves) -> C.Moves:
  match ms:
    case C.End{}: with_turns(family, q, C.End{})
    case C.Next{+h, +t}:
      choose(Nat.is_eq(axis(family), axis(head_family(h))), Nat.is_eq(family, head_family(h)), Nat.is_lt(family, head_family(h)), family, q, h, t, insert_run(family, q, t))

def insert(family: Nat, +q: Nat, ms: C.Moves) -> C.Moves:
  match q:
    case 0n: ms
    case 1n+p: insert_run(family, q, ms)

def place(supported: Bool, family: Nat, amount: Nat, reversed: Bool, tail: C.Moves) -> C.Moves:
  match supported:
    case False{}: C.Next{C.Primitive{family, amount, reversed}, tail}
    case True{}: insert(family, quarters(amount, reversed), tail)

# Pushes one move onto an already simplified word.
def push(m: C.Move, tail: C.Moves) -> C.Moves:
  match m:
    case C.Primitive{+family, amount, reversed}: place(Nat.is_le(family, 17n), family, amount, reversed, tail)

# One right-to-left pass is already a fixed point: each push keeps the simplified invariant, and a run that
# cancels away only exposes a different-axis neighbour that no earlier push could have merged with.
def simplify_moves(ms: C.Moves) -> C.Moves:
  match ms:
    case C.End{}: C.End{}
    case C.Next{m, tail}: push(m, simplify_moves(tail))

# Exact 3x3x3 execution of a word, used by the effect-preservation proofs.
def advance(applied: P.AppliedMove, fallback: P.CubeState) -> P.CubeState:
  match applied:
    case P.AppliedMove{state}: state
    case P.UnsupportedMove{}: fallback

def run(ms: C.Moves, +s: P.CubeState) -> P.CubeState:
  match ms:
    case C.End{}: s
    case C.Next{m, tail}: run(tail, advance(P.apply(m, s), s))

# Word builder used by the laws.
def mv(family: Nat, amount: Nat, reversed: Bool) -> C.Move:
  C.Primitive{family, amount, reversed}

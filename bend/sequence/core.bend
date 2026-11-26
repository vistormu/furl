import Base

# Puzzle-neutral signed primitive families.
type Move is Data:
  Primitive{family: Nat, amount: Nat, reversed: Bool}

type Direction is Data:
  Forward{}
  Backward{}

def opposite(d: Direction) -> Direction:
  match d:
    case Forward{}: Backward{}
    case Backward{}: Forward{}

def inverse_move(m: Move) -> Move:
  match m:
    case Primitive{family, amount, reversed}: Primitive{family, amount, Bool.not(reversed)}

def directed(d: Direction, m: Move) -> Move:
  match d:
    case Forward{}: m
    case Backward{}: inverse_move(m)

type Moves is Data:
  End{}
  Next{move: Move, tail: Moves}

def append(a: Moves, b: Moves) -> Moves:
  match a:
    case End{}: b
    case Next{m, tail}: Next{m, append(tail, b)}

def repeat_word(n: Nat, +w: Moves) -> Moves:
  match n:
    case 0n: End{}
    case 1n+p: append(w, repeat_word(p, w))

def join_word(d: Direction, a: Moves, b: Moves) -> Moves:
  match d:
    case Forward{}: append(a, b)
    case Backward{}: append(b, a)

def comm_word(d: Direction, a: Moves, b: Moves, ai: Moves, bi: Moves) -> Moves:
  match d:
    case Forward{}: append(a, append(b, append(ai, bi)))
    case Backward{}: append(b, append(a, append(bi, ai)))

type Expr is Data:
  Empty{}
  Atom{move: Move}
  Then{first: Expr, second: Expr}
  Inverse{body: Expr}
  Repeat{count: Nat, body: Expr}
  Conjugate{by: Expr, body: Expr}
  Commutator{left: Expr, right: Expr}

def expand(e: Expr, +d: Direction) -> Moves:
  match e:
    case Empty{}: End{}
    case Atom{m}: Next{directed(d, m), End{}}
    case Then{a, b}: join_word(d, expand(a, d), expand(b, d))
    case Inverse{body}: expand(body, opposite(d))
    case Repeat{n, body}: repeat_word(n, expand(body, d))
    case Conjugate{+a, b}:
      append(expand(a, Forward{}), append(expand(b, d), expand(a, Backward{})))
    case Commutator{+a, +b}:
      comm_word(d, expand(a, Forward{}), expand(b, Forward{}), expand(a, Backward{}), expand(b, Backward{}))


# Reverse a word and invert every primitive. The accumulating form is the runtime definition;
# invert_spec is the direct recursive specification that INVERSION-LAWS ties it to.
def invert_into(ms: Moves, acc: Moves) -> Moves:
  match ms:
    case End{}: acc
    case Next{m, tail}: invert_into(tail, Next{inverse_move(m), acc})

def invert_words(ms: Moves) -> Moves:
  invert_into(ms, End{})

def invert_spec(ms: Moves) -> Moves:
  match ms:
    case End{}: End{}
    case Next{m, tail}: append(invert_spec(tail), Next{inverse_move(m), End{}})

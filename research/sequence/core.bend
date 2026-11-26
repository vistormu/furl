import Base

# Toy puzzle vocabularies, not a proposed text syntax.
type Move is Data:
  Spin{}
  Unspin{}
  Swap{}
  Unswap{}

type Direction is Data:
  Forward{}
  Backward{}

def opposite(d: Direction) -> Direction:
  match d:
    case Forward{}: Backward{}
    case Backward{}: Forward{}

def inverse_move(m: Move) -> Move:
  match m:
    case Spin{}: Unspin{}
    case Unspin{}: Spin{}
    case Swap{}: Unswap{}
    case Unswap{}: Swap{}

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

# Transformations map the four distinguished positions to their destinations.
type Position is Data:
  A{}
  B{}
  C{}
  D{}

type Transform is Data:
  Transform{a: Position, b: Position, c: Position, d: Position}

def lookup(p: Position, t: Transform) -> Position:
  match p t:
    case A{} Transform{a, b, c, d}: a
    case B{} Transform{a, b, c, d}: b
    case C{} Transform{a, b, c, d}: c
    case D{} Transform{a, b, c, d}: d

def identity() -> Transform:
  Transform{A{}, B{}, C{}, D{}}

def chain(a: Transform, +b: Transform) -> Transform:
  match a:
    case Transform{a, c, d, e}:
      Transform{lookup(a, b), lookup(c, b), lookup(d, b), lookup(e, b)}

type Puzzle is Data:
  Quarter{}
  Third{}

def primitive(p: Puzzle, m: Move) -> Transform:
  match p m:
    case Quarter{} Spin{}: Transform{B{}, C{}, D{}, A{}}
    case Quarter{} Unspin{}: Transform{D{}, A{}, B{}, C{}}
    case Third{} Spin{}: Transform{B{}, C{}, A{}, D{}}
    case Third{} Unspin{}: Transform{C{}, A{}, B{}, D{}}
    case Quarter{} Swap{}: Transform{B{}, A{}, C{}, D{}}
    case Quarter{} Unswap{}: Transform{B{}, A{}, C{}, D{}}
    case Third{} Swap{}: Transform{B{}, A{}, C{}, D{}}
    case Third{} Unswap{}: Transform{B{}, A{}, C{}, D{}}

def run(w: Moves, +p: Puzzle) -> Transform:
  match w:
    case End{}: identity()
    case Next{m, tail}: chain(primitive(p, m), run(tail, p))

def power(n: Nat, +t: Transform) -> Transform:
  match n:
    case 0n: identity()
    case 1n+p: chain(t, power(p, t))

def join_transform(d: Direction, a: Transform, b: Transform) -> Transform:
  match d:
    case Forward{}: chain(a, b)
    case Backward{}: chain(b, a)

def comm_transform(d: Direction, a: Transform, b: Transform, ai: Transform, bi: Transform) -> Transform:
  match d:
    case Forward{}: chain(a, chain(b, chain(ai, bi)))
    case Backward{}: chain(b, chain(a, chain(bi, ai)))

# This evaluator never builds a Moves.
def evaluate(e: Expr, +d: Direction, +p: Puzzle) -> Transform:
  match e:
    case Empty{}: identity()
    case Atom{m}: primitive(p, directed(d, m))
    case Then{a, b}: join_transform(d, evaluate(a, d, p), evaluate(b, d, p))
    case Inverse{body}: evaluate(body, opposite(d), p)
    case Repeat{n, body}: power(n, evaluate(body, d, p))
    case Conjugate{+a, b}:
      chain(evaluate(a, Forward{}, p), chain(evaluate(b, d, p), evaluate(a, Backward{}, p)))
    case Commutator{+a, +b}:
      comm_transform(d, evaluate(a, Forward{}, p), evaluate(b, Forward{}, p), evaluate(a, Backward{}, p), evaluate(b, Backward{}, p))

def reverse_moves(w: Moves) -> Moves:
  match w:
    case End{}: End{}
    case Next{m, tail}: append(reverse_moves(tail), Next{inverse_move(m), End{}})

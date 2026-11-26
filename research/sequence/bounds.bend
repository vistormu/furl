import Base
import ./core.bend as C

type ExpansionTask is Data:
  Visit{expr: C.Expr, direction: C.Direction, depth: Nat}
  Again{count: Nat, expr: C.Expr, direction: C.Direction, depth: Nat}

type ExpansionTasks is Data:
  NoTasks{}
  Tasks{head: ExpansionTask, tail: ExpansionTasks}

type Limit is Data:
  WorkLimit{}
  DepthLimit{}
  OutputLimit{}

type Expansion is Data:
  Expanded{moves: C.Moves}
  Limited{reason: Limit}

type ExpansionState is Data:
  Working{tasks: ExpansionTasks, reversed: C.Moves, output_left: Nat}
  Stopped{reason: Limit}

def reverse_order(xs: C.Moves, acc: C.Moves) -> C.Moves:
  match xs:
    case C.End{}: acc
    case C.Next{m, tail}: reverse_order(tail, C.Next{m, acc})

def emit(left: Nat, m: C.Move, tasks: ExpansionTasks, acc: C.Moves) -> ExpansionState:
  match left:
    case 0n: Stopped{OutputLimit{}}
    case 1n+n: Working{tasks, C.Next{m, acc}, n}

def pair_tasks(d: C.Direction, a: C.Expr, b: C.Expr, +depth: Nat, tail: ExpansionTasks) -> ExpansionTasks:
  match d:
    case C.Forward{}: Tasks{Visit{a, C.Forward{}, depth}, Tasks{Visit{b, C.Forward{}, depth}, tail}}
    case C.Backward{}: Tasks{Visit{b, C.Backward{}, depth}, Tasks{Visit{a, C.Backward{}, depth}, tail}}

def comm_tasks(d: C.Direction, +a: C.Expr, +b: C.Expr, +depth: Nat, tail: ExpansionTasks) -> ExpansionTasks:
  match d:
    case C.Forward{}: Tasks{Visit{a, C.Forward{}, depth}, Tasks{Visit{b, C.Forward{}, depth}, Tasks{Visit{a, C.Backward{}, depth}, Tasks{Visit{b, C.Backward{}, depth}, tail}}}}
    case C.Backward{}: Tasks{Visit{b, C.Forward{}, depth}, Tasks{Visit{a, C.Forward{}, depth}, Tasks{Visit{b, C.Backward{}, depth}, Tasks{Visit{a, C.Backward{}, depth}, tail}}}}

def visit(+depth: Nat, e: C.Expr, d: C.Direction, tail: ExpansionTasks, acc: C.Moves, left: Nat) -> ExpansionState:
  match depth e:
    case 0n _: Stopped{DepthLimit{}}
    case 1n+n C.Empty{}: Working{tail, acc, left}
    case 1n+n C.Atom{m}: emit(left, C.directed(d, m), tail, acc)
    case 1n+n C.Then{a, b}: Working{pair_tasks(d, a, b, n, tail), acc, left}
    case 1n+n C.Inverse{body}: Working{Tasks{Visit{body, C.opposite(d), n}, tail}, acc, left}
    case 1n+n C.Repeat{count, body}: Working{Tasks{Again{count, body, d, n}, tail}, acc, left}
    case 1n+n C.Conjugate{+a, b}: Working{Tasks{Visit{a, C.Forward{}, n}, Tasks{Visit{b, d, n}, Tasks{Visit{a, C.Backward{}, n}, tail}}}, acc, left}
    case 1n+n C.Commutator{a, b}: Working{comm_tasks(d, a, b, n, tail), acc, left}

def expansion_step(task: ExpansionTask, tail: ExpansionTasks, acc: C.Moves, left: Nat) -> ExpansionState:
  match task:
    case Visit{e, d, depth}: visit(depth, e, d, tail, acc, left)
    case Again{0n, e, d, depth}: Working{tail, acc, left}
    case Again{1n+n, +e, +d, +depth}: Working{Tasks{Visit{e, d, depth}, Tasks{Again{n, e, d, depth}, tail}}, acc, left}

def expansion_loop(work: Nat, state: ExpansionState) -> Expansion:
  match work state:
    case 0n Stopped{why}: Limited{why}
    case 0n Working{NoTasks{}, acc, left}: Expanded{reverse_order(acc, C.End{})}
    case 0n Working{Tasks{task, tail}, acc, left}: Limited{WorkLimit{}}
    case 1n+n Stopped{why}: Limited{why}
    case 1n+n Working{NoTasks{}, acc, left}: Expanded{reverse_order(acc, C.End{})}
    case 1n+n Working{Tasks{task, tail}, acc, left}: expansion_loop(n, expansion_step(task, tail, acc, left))

def bounded(e: C.Expr, d: C.Direction, work: Nat, depth: Nat, output: Nat) -> Expansion:
  expansion_loop(work, Working{Tasks{Visit{e, d, depth}, NoTasks{}}, C.End{}, output})

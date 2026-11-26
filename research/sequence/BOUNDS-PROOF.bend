import Base
import ./core.bend as C
import ./bounds.bend as B
import ./semantics.bend as S
import ./BOUNDS-LAWS.bend as L

def L.append_associative(a, b, c):
  match a:
    case C.End{}: {==}
    case C.Next{m, tail}:
      %L.append_associative(tail, b, c) : {C.Next{m, C.append(C.append(tail, b), c)} == C.Next{m, _} : C.Moves}
      {==}

def L.pair_tasks(d, a, b, depth, tail):
  match d:
    case C.Forward{}:
      Equal.sym(C.Moves, C.append(C.append(C.expand(a, C.Forward{}), C.expand(b, C.Forward{})), S.tasks_meaning(tail)), C.append(C.expand(a, C.Forward{}), C.append(C.expand(b, C.Forward{}), S.tasks_meaning(tail))), L.append_associative(C.expand(a, C.Forward{}), C.expand(b, C.Forward{}), S.tasks_meaning(tail)))
    case C.Backward{}:
      Equal.sym(C.Moves, C.append(C.append(C.expand(b, C.Backward{}), C.expand(a, C.Backward{})), S.tasks_meaning(tail)), C.append(C.expand(b, C.Backward{}), C.append(C.expand(a, C.Backward{}), S.tasks_meaning(tail))), L.append_associative(C.expand(b, C.Backward{}), C.expand(a, C.Backward{}), S.tasks_meaning(tail)))

def L.append_right_identity(a):
  match a:
    case C.End{}: {==}
    case C.Next{m, tail}:
      %L.append_right_identity(tail) : {C.Next{m, C.append(tail, C.End{})} == C.Next{m, _} : C.Moves}
      {==}

def L.suffix_three(a, b, c, tail):
  %Equal.sym(C.Moves, C.append(C.append(a, C.append(b, c)), tail), C.append(a, C.append(C.append(b, c), tail)), L.append_associative(a, C.append(b, c), tail)) : {C.append(a, C.append(b, C.append(c, tail))) == _ : C.Moves}
  %Equal.sym(C.Moves, C.append(C.append(b, c), tail), C.append(b, C.append(c, tail)), L.append_associative(b, c, tail)) : {C.append(a, C.append(b, C.append(c, tail))) == C.append(a, _) : C.Moves}
  {==}

def L.suffix_four(a, b, c, d, tail):
  %Equal.sym(C.Moves, C.append(C.append(a, C.append(b, C.append(c, d))), tail), C.append(a, C.append(C.append(b, C.append(c, d)), tail)), L.append_associative(a, C.append(b, C.append(c, d)), tail)) : {C.append(a, C.append(b, C.append(c, C.append(d, tail)))) == _ : C.Moves}
  %Equal.sym(C.Moves, C.append(C.append(b, C.append(c, d)), tail), C.append(b, C.append(C.append(c, d), tail)), L.append_associative(b, C.append(c, d), tail)) : {C.append(a, C.append(b, C.append(c, C.append(d, tail)))) == C.append(a, _) : C.Moves}
  %Equal.sym(C.Moves, C.append(C.append(c, d), tail), C.append(c, C.append(d, tail)), L.append_associative(c, d, tail)) : {C.append(a, C.append(b, C.append(c, C.append(d, tail)))) == C.append(a, C.append(b, _)) : C.Moves}
  {==}

def L.comm_tasks(d, a, b, depth, tail):
  match d:
    case C.Forward{}: L.suffix_four(C.expand(a, C.Forward{}), C.expand(b, C.Forward{}), C.expand(a, C.Backward{}), C.expand(b, C.Backward{}), S.tasks_meaning(tail))
    case C.Backward{}: L.suffix_four(C.expand(b, C.Forward{}), C.expand(a, C.Forward{}), C.expand(b, C.Backward{}), C.expand(a, C.Backward{}), S.tasks_meaning(tail))

def L.visit_preserves_meaning(depth, e, d, tail, acc, left):
  match depth e:
    case 0n _: {==}
    case 1n+n C.Empty{}: {==}
    case 1n+n C.Atom{m}:
      match left:
        case 0n: {==}
        case 1n+k: {==}
    case 1n+n C.Then{a, b}:
      Equal.cong(C.Moves, C.Moves, x => B.reverse_order(acc, x), S.tasks_meaning(B.pair_tasks(d, a, b, n, tail)), C.append(C.join_word(d, C.expand(a, d), C.expand(b, d)), S.tasks_meaning(tail)), L.pair_tasks(d, a, b, n, tail))
    case 1n+n C.Inverse{body}: {==}
    case 1n+n C.Repeat{count, body}: {==}
    case 1n+n C.Conjugate{a, b}:
      Equal.cong(C.Moves, C.Moves, x => B.reverse_order(acc, x), C.append(C.expand(a, C.Forward{}), C.append(C.expand(b, d), C.append(C.expand(a, C.Backward{}), S.tasks_meaning(tail)))), C.append(C.append(C.expand(a, C.Forward{}), C.append(C.expand(b, d), C.expand(a, C.Backward{}))), S.tasks_meaning(tail)), L.suffix_three(C.expand(a, C.Forward{}), C.expand(b, d), C.expand(a, C.Backward{}), S.tasks_meaning(tail)))
    case 1n+n C.Commutator{a, b}:
      Equal.cong(C.Moves, C.Moves, x => B.reverse_order(acc, x), S.tasks_meaning(B.comm_tasks(d, a, b, n, tail)), C.append(C.comm_word(d, C.expand(a, C.Forward{}), C.expand(b, C.Forward{}), C.expand(a, C.Backward{}), C.expand(b, C.Backward{})), S.tasks_meaning(tail)), L.comm_tasks(d, a, b, n, tail))

def L.step_preserves_meaning(task, tail, acc, left):
  match task:
    case B.Visit{e, d, depth}: L.visit_preserves_meaning(depth, e, d, tail, acc, left)
    case B.Again{0n, e, d, depth}: {==}
    case B.Again{1n+n, e, d, depth}:
      Equal.cong(C.Moves, C.Moves, x => B.reverse_order(acc, x), C.append(C.expand(e, d), C.append(C.repeat_word(n, C.expand(e, d)), S.tasks_meaning(tail))), C.append(C.append(C.expand(e, d), C.repeat_word(n, C.expand(e, d))), S.tasks_meaning(tail)), Equal.sym(C.Moves, C.append(C.append(C.expand(e, d), C.repeat_word(n, C.expand(e, d))), S.tasks_meaning(tail)), C.append(C.expand(e, d), C.append(C.repeat_word(n, C.expand(e, d)), S.tasks_meaning(tail))), L.append_associative(C.expand(e, d), C.repeat_word(n, C.expand(e, d)), S.tasks_meaning(tail))))

def L.loop_preserves_meaning(work, state, fallback):
  match work state:
    case 0n B.Stopped{why}: {==}
    case 0n B.Working{B.NoTasks{}, acc, left}: {==}
    case 0n B.Working{B.Tasks{task, tail}, acc, left}: {==}
    case 1n+n B.Stopped{why}: {==}
    case 1n+n B.Working{B.NoTasks{}, acc, left}: {==}
    case 1n+n B.Working{B.Tasks{task, tail}, acc, left}:
      %L.step_preserves_meaning(task, tail, acc, left) : {S.output_or(B.expansion_loop(n, B.expansion_step(task, tail, acc, left)), _) == B.reverse_order(acc, C.append(S.task_meaning(task), S.tasks_meaning(tail))) : C.Moves}
      %L.step_preserves_meaning(task, tail, acc, left) : {S.output_or(B.expansion_loop(n, B.expansion_step(task, tail, acc, left)), S.state_meaning(B.expansion_step(task, tail, acc, left), B.reverse_order(acc, C.append(S.task_meaning(task), S.tasks_meaning(tail))))) == _ : C.Moves}
      L.loop_preserves_meaning(n, B.expansion_step(task, tail, acc, left), B.reverse_order(acc, C.append(S.task_meaning(task), S.tasks_meaning(tail))))

def L.bounded_preserves_expansion(e, d, work, depth, output):
  %L.append_right_identity(C.expand(e, d)) : {S.output_or(B.bounded(e, d, work, depth, output), _) == C.expand(e, d) : C.Moves}
  %L.append_right_identity(C.expand(e, d)) : {S.output_or(B.bounded(e, d, work, depth, output), C.append(C.expand(e, d), C.End{})) == _ : C.Moves}
  L.loop_preserves_meaning(work, B.Working{B.Tasks{B.Visit{e, d, depth}, B.NoTasks{}}, C.End{}, output}, C.End{})

def L.reserve_successor(acc, left):
  match acc:
    case C.End{}: {==}
    case C.Next{m, tail}:
      %L.reserve_successor(tail, left) : {1n+S.reserve(tail, 1n+left) == 1n+_ : Nat}
      {==}

def L.reverse_fits(acc, tail, left):
  match acc:
    case C.End{}: {==}
    case C.Next{m, rest}:
      %L.reserve_successor(rest, left) : {S.fits(B.reverse_order(rest, C.Next{m, tail}), _) == S.fits(tail, left) : Bool}
      L.reverse_fits(rest, C.Next{m, tail}, 1n+left)

def L.visit_capacity(depth, e, d, tail, acc, left):
  match depth e:
    case 0n _: {==}
    case 1n+n C.Empty{}: {==}
    case 1n+n C.Atom{m}:
      match left:
        case 0n: {==}
        case 1n+k: Equal.sym(Nat, S.reserve(acc, 1n+k), 1n+S.reserve(acc, k), L.reserve_successor(acc, k))
    case 1n+n C.Then{a, b}: {==}
    case 1n+n C.Inverse{body}: {==}
    case 1n+n C.Repeat{count, body}: {==}
    case 1n+n C.Conjugate{a, b}: {==}
    case 1n+n C.Commutator{a, b}: {==}

def L.step_capacity(task, tail, acc, left):
  match task:
    case B.Visit{e, d, depth}: L.visit_capacity(depth, e, d, tail, acc, left)
    case B.Again{0n, e, d, depth}: {==}
    case B.Again{1n+n, e, d, depth}: {==}

def L.loop_output_bound(work, state, fallback):
  match work state:
    case 0n B.Stopped{why}: {==}
    case 0n B.Working{B.NoTasks{}, acc, left}: L.reverse_fits(acc, C.End{}, left)
    case 0n B.Working{B.Tasks{task, tail}, acc, left}: {==}
    case 1n+n B.Stopped{why}: {==}
    case 1n+n B.Working{B.NoTasks{}, acc, left}: L.reverse_fits(acc, C.End{}, left)
    case 1n+n B.Working{B.Tasks{task, tail}, acc, left}:
      %L.step_capacity(task, tail, acc, left) : {S.result_fits(B.expansion_loop(n, B.expansion_step(task, tail, acc, left)), _) == True{} : Bool}
      L.loop_output_bound(n, B.expansion_step(task, tail, acc, left), S.reserve(acc, left))

def L.bounded_output_limit(e, d, work, depth, output):
  L.loop_output_bound(work, B.Working{B.Tasks{B.Visit{e, d, depth}, B.NoTasks{}}, C.End{}, output}, output)

import Base
import ./core.bend as C
import ./bounds.bend as B
import ./semantics.bend as S

law append_associative:
  for +a: C.Moves
  for +b: C.Moves
  for +c: C.Moves
  {C.append(C.append(a, b), c) == C.append(a, C.append(b, c)) : C.Moves}

law pair_tasks:
  for +d: C.Direction
  for +a: C.Expr
  for +b: C.Expr
  for +depth: Nat
  for +tail: B.ExpansionTasks
  {S.tasks_meaning(B.pair_tasks(d, a, b, depth, tail)) == C.append(C.join_word(d, C.expand(a, d), C.expand(b, d)), S.tasks_meaning(tail)) : C.Moves}

law comm_tasks:
  for +d: C.Direction
  for +a: C.Expr
  for +b: C.Expr
  for +depth: Nat
  for +tail: B.ExpansionTasks
  {S.tasks_meaning(B.comm_tasks(d, a, b, depth, tail)) == C.append(C.comm_word(d, C.expand(a, C.Forward{}), C.expand(b, C.Forward{}), C.expand(a, C.Backward{}), C.expand(b, C.Backward{})), S.tasks_meaning(tail)) : C.Moves}

law visit_preserves_meaning:
  for +depth: Nat
  for +e: C.Expr
  for +d: C.Direction
  for +tail: B.ExpansionTasks
  for +acc: C.Moves
  for +left: Nat
  {S.state_meaning(B.visit(depth, e, d, tail, acc, left), B.reverse_order(acc, C.append(C.expand(e, d), S.tasks_meaning(tail)))) == B.reverse_order(acc, C.append(C.expand(e, d), S.tasks_meaning(tail))) : C.Moves}

law step_preserves_meaning:
  for +task: B.ExpansionTask
  for +tail: B.ExpansionTasks
  for +acc: C.Moves
  for +left: Nat
  {S.state_meaning(B.expansion_step(task, tail, acc, left), S.state_meaning(B.Working{B.Tasks{task, tail}, acc, left}, C.End{})) == S.state_meaning(B.Working{B.Tasks{task, tail}, acc, left}, C.End{}) : C.Moves}

law loop_preserves_meaning:
  for +work: Nat
  for +state: B.ExpansionState
  for +fallback: C.Moves
  {S.output_or(B.expansion_loop(work, state), S.state_meaning(state, fallback)) == S.state_meaning(state, fallback) : C.Moves}

law bounded_preserves_expansion:
  for +e: C.Expr
  for +d: C.Direction
  for +work: Nat
  for +depth: Nat
  for +output: Nat
  {S.output_or(B.bounded(e, d, work, depth, output), C.expand(e, d)) == C.expand(e, d) : C.Moves}

law append_right_identity:
  for +a: C.Moves
  {C.append(a, C.End{}) == a : C.Moves}

law suffix_three:
  for +a: C.Moves
  for +b: C.Moves
  for +c: C.Moves
  for +tail: C.Moves
  {C.append(a, C.append(b, C.append(c, tail))) == C.append(C.append(a, C.append(b, c)), tail) : C.Moves}

law suffix_four:
  for +a: C.Moves
  for +b: C.Moves
  for +c: C.Moves
  for +d: C.Moves
  for +tail: C.Moves
  {C.append(a, C.append(b, C.append(c, C.append(d, tail)))) == C.append(C.append(a, C.append(b, C.append(c, d))), tail) : C.Moves}

law reserve_successor:
  for +acc: C.Moves
  for +left: Nat
  {S.reserve(acc, 1n+left) == 1n+S.reserve(acc, left) : Nat}

law reverse_fits:
  for +acc: C.Moves
  for +tail: C.Moves
  for +left: Nat
  {S.fits(B.reverse_order(acc, tail), S.reserve(acc, left)) == S.fits(tail, left) : Bool}

law visit_capacity:
  for +depth: Nat
  for +e: C.Expr
  for +d: C.Direction
  for +tail: B.ExpansionTasks
  for +acc: C.Moves
  for +left: Nat
  {S.capacity(B.visit(depth, e, d, tail, acc, left), S.reserve(acc, left)) == S.reserve(acc, left) : Nat}

law step_capacity:
  for +task: B.ExpansionTask
  for +tail: B.ExpansionTasks
  for +acc: C.Moves
  for +left: Nat
  {S.capacity(B.expansion_step(task, tail, acc, left), S.reserve(acc, left)) == S.reserve(acc, left) : Nat}

law loop_output_bound:
  for +work: Nat
  for +state: B.ExpansionState
  for +fallback: Nat
  {S.result_fits(B.expansion_loop(work, state), S.capacity(state, fallback)) == True{} : Bool}

law bounded_output_limit:
  for +e: C.Expr
  for +d: C.Direction
  for +work: Nat
  for +depth: Nat
  for +output: Nat
  {S.result_fits(B.bounded(e, d, work, depth, output), output) == True{} : Bool}

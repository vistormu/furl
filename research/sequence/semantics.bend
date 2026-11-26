import Base
import ./core.bend as C
import ./bounds.bend as B

# Proof-only denotation: deliberately ignores resource limits.
def task_meaning(task: B.ExpansionTask) -> C.Moves:
  match task:
    case B.Visit{e, d, depth}: C.expand(e, d)
    case B.Again{n, e, d, depth}: C.repeat_word(n, C.expand(e, d))

def tasks_meaning(tasks: B.ExpansionTasks) -> C.Moves:
  match tasks:
    case B.NoTasks{}: C.End{}
    case B.Tasks{task, tail}: C.append(task_meaning(task), tasks_meaning(tail))

def state_meaning(state: B.ExpansionState, fallback: C.Moves) -> C.Moves:
  match state:
    case B.Stopped{why}: fallback
    case B.Working{tasks, acc, left}: B.reverse_order(acc, tasks_meaning(tasks))

# A failure asserts no successful result. It never counts as a truncated success.
def output_or(result: B.Expansion, fallback: C.Moves) -> C.Moves:
  match result:
    case B.Limited{why}: fallback
    case B.Expanded{moves}: moves

def reserve(acc: C.Moves, left: Nat) -> Nat:
  match acc:
    case C.End{}: left
    case C.Next{m, tail}: 1n+reserve(tail, left)

def fits(moves: C.Moves, budget: Nat) -> Bool:
  match moves budget:
    case C.End{} _: True{}
    case C.Next{m, tail} 0n: False{}
    case C.Next{m, tail} 1n+n: fits(tail, n)

def capacity(state: B.ExpansionState, fallback: Nat) -> Nat:
  match state:
    case B.Stopped{why}: fallback
    case B.Working{tasks, acc, left}: reserve(acc, left)

def result_fits(result: B.Expansion, budget: Nat) -> Bool:
  match result:
    case B.Limited{why}: True{}
    case B.Expanded{moves}: fits(moves, budget)

import Base
import ./resolve.bend as R
import ./lower.bend as N

# Dependency-graph validation. Edges run from a binding to every key it refers to, plus, for a saved
# sequence (SavedKey id, where id is also its scope), every name bound in its own scope even when the
# expression never uses it. A binding on a cycle is invalid; no moves are added by unused names.
type Edges is Data:
  NoEdges{}
  Edges{from: R.Key, to: R.Key, tail: Edges}

def source_edges(+from: R.Key, source: R.Source, tail: Edges) -> Edges:
  match source:
    case R.Blank{}: tail
    case R.Single{move}: tail
    case R.Pair{a, b}: source_edges(from, a, source_edges(from, b, tail))
    case R.Negated{a}: source_edges(from, a, tail)
    case R.Times{count, a}: source_edges(from, a, tail)
    case R.Conj{a, b}: source_edges(from, a, source_edges(from, b, tail))
    case R.Comm{a, b}: source_edges(from, a, source_edges(from, b, tail))
    case R.Reference{key}: Edges{from, key, tail}

def scope_edge(same: Bool, from: R.Key, key: R.Key, tail: Edges) -> Edges:
  match same:
    case True{}: Edges{from, key, tail}
    case False{}: tail

def scope_edges(+from: R.Key, +scope: Nat, symbols: N.Symbols, tail: Edges) -> Edges:
  match symbols:
    case N.NoSymbols{}: tail
    case N.Symbols{owner, name, key, rest}: scope_edges(from, scope, rest, scope_edge(Nat.is_eq(scope, owner), from, key, tail))

def key_edges(key: R.Key, +value: R.Source, +symbols: N.Symbols, tail: Edges) -> Edges:
  match key:
    case R.LocalKey{scope, id}: source_edges(R.LocalKey{scope, id}, value, tail)
    case R.SavedKey{+id}: source_edges(R.SavedKey{id}, value, scope_edges(R.SavedKey{id}, id, symbols, tail))

def graph_edges(+symbols: N.Symbols, env: R.Bindings) -> Edges:
  match env:
    case R.NoBindings{}: NoEdges{}
    case R.Binding{key, value, tail}: key_edges(key, value, symbols, graph_edges(symbols, tail))

type CycleCheck is Data:
  Acyclic{}
  Cyclic{}
  CycleWork{}

type Reach is Data:
  Reaching{frontier: R.Seen, visited: R.Seen}
  Found{}

def add_successor(same: Bool, to: R.Key, rest: R.Seen) -> R.Seen:
  match same:
    case True{}: R.Keys{to, rest}
    case False{}: rest

def successors(+k: R.Key, edges: Edges, rest: R.Seen) -> R.Seen:
  match edges:
    case NoEdges{}: rest
    case Edges{from, to, tail}: successors(k, tail, add_successor(R.key_equal(k, from), to, rest))

def reach_visit(hit: Bool, known: Bool, +k: R.Key, rest: R.Seen, visited: R.Seen, edges: Edges) -> Reach:
  match hit known:
    case True{} _: Found{}
    case False{} True{}: Reaching{rest, visited}
    case False{} False{}: Reaching{successors(k, edges, rest), R.Keys{k, visited}}

def reach_step(frontier: R.Seen, +visited: R.Seen, +target: R.Key, edges: Edges) -> Reach:
  match frontier:
    case R.NoKeys{}: Reaching{R.NoKeys{}, visited}
    case R.Keys{+k, rest}: reach_visit(R.key_equal(k, target), R.contains(k, visited), k, rest, visited, edges)

def reach_loop(work: Nat, state: Reach, +target: R.Key, +edges: Edges) -> CycleCheck:
  match work state:
    case _ Found{}: Cyclic{}
    case 0n Reaching{R.NoKeys{}, visited}: Acyclic{}
    case 0n Reaching{frontier, visited}: CycleWork{}
    case 1n+n Reaching{R.NoKeys{}, visited}: Acyclic{}
    case 1n+n Reaching{frontier, visited}: reach_loop(n, reach_step(frontier, visited, target, edges), target, edges)

# Does `key` lie on a cycle of the graph? `work` bounds the number of nodes examined.
def on_cycle(work: Nat, +key: R.Key, +edges: Edges) -> CycleCheck:
  reach_loop(work, Reaching{successors(key, edges, R.NoKeys{}), R.NoKeys{}}, key, edges)

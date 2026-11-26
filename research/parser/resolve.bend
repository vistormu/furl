import Base
import ./core.bend as C

# Local bindings are qualified by owning sequence; library IDs remain global.
type Key is Data:
  LocalKey{scope: Nat, id: Nat}
  SavedKey{id: Nat}

def key_equal(a: Key, b: Key) -> Bool:
  match a b:
    case LocalKey{sa, x} LocalKey{sb, y}: Nat.is_eq(sa, sb) && Nat.is_eq(x, y)
    case SavedKey{x} SavedKey{y}: Nat.is_eq(x, y)
    case LocalKey{s, x} SavedKey{y}: False{}
    case SavedKey{x} LocalKey{s, y}: False{}

type Source is Data:
  Blank{}
  Single{move: C.Move}
  Pair{first: Source, second: Source}
  Negated{body: Source}
  Times{count: Nat, body: Source}
  Conj{by: Source, body: Source}
  Comm{left: Source, right: Source}
  Reference{key: Key}

type Bindings is Data:
  NoBindings{}
  Binding{key: Key, value: Source, tail: Bindings}

type FoundSource is Data:
  Missing{}
  Found{value: Source}

def choose_source(equal: Bool, value: Source, rest: FoundSource) -> FoundSource:
  match equal:
    case True{}: Found{value}
    case False{}: rest

def find_more(env: Bindings, +key: Key, found: FoundSource) -> FoundSource:
  match env found:
    case NoBindings{} _: found
    case Binding{k, ignored, tail} Found{value}: Found{value}
    case Binding{k, value, tail} Missing{}: find_more(tail, key, choose_source(key_equal(key, k), value, Missing{}))

def find(key: Key, env: Bindings) -> FoundSource:
  find_more(env, key, Missing{})

type Seen is Data:
  NoKeys{}
  Keys{key: Key, tail: Seen}

def contains(+key: Key, seen: Seen) -> Bool:
  match seen:
    case NoKeys{}: False{}
    case Keys{k, tail}: key_equal(key, k) || contains(key, tail)

type Build is Data:
  BuildPair{}
  BuildNegated{}
  BuildTimes{count: Nat}
  BuildConj{}
  BuildComm{}

type ResolveTask is Data:
  VisitSource{source: Source, depth: Nat, path: Seen}
  Assemble{build: Build}

type ResolveTasks is Data:
  NoTasks{}
  Tasks{head: ResolveTask, tail: ResolveTasks}

type Values is Data:
  NoValues{}
  Values{head: C.Expr, tail: Values}

type ResolveError is Data:
  MissingReference{}
  ReferenceCycle{}
  ResolveDepth{}
  ResolveWork{}
  InvalidStack{}

type ResolutionState is Data:
  Pending{tasks: ResolveTasks, values: Values}
  Rejected{reason: ResolveError}

type Resolution is Data:
  Resolved{expr: C.Expr}
  Failed{reason: ResolveError}

def assemble(build: Build, values: Values, tasks: ResolveTasks) -> ResolutionState:
  match build values:
    case BuildPair{} Values{b, Values{a, tail}}: Pending{tasks, Values{C.Then{a, b}, tail}}
    case BuildNegated{} Values{a, tail}: Pending{tasks, Values{C.Inverse{a}, tail}}
    case BuildTimes{n} Values{a, tail}: Pending{tasks, Values{C.Repeat{n, a}, tail}}
    case BuildConj{} Values{b, Values{a, tail}}: Pending{tasks, Values{C.Conjugate{a, b}, tail}}
    case BuildComm{} Values{b, Values{a, tail}}: Pending{tasks, Values{C.Commutator{a, b}, tail}}
    case _ _: Rejected{InvalidStack{}}

def on_reference(cyclic: Bool, found: FoundSource, key: Key, depth: Nat, path: Seen, tasks: ResolveTasks, values: Values) -> ResolutionState:
  match cyclic found:
    case True{} _: Rejected{ReferenceCycle{}}
    case False{} Missing{}: Rejected{MissingReference{}}
    case False{} Found{value}: Pending{Tasks{VisitSource{value, depth, Keys{key, path}}, tasks}, values}

def visit_source(+depth: Nat, source: Source, +path: Seen, tasks: ResolveTasks, values: Values, env: Bindings) -> ResolutionState:
  match depth source:
    case 0n _: Rejected{ResolveDepth{}}
    case 1n+n Blank{}: Pending{tasks, Values{C.Empty{}, values}}
    case 1n+n Single{m}: Pending{tasks, Values{C.Atom{m}, values}}
    case 1n+n Pair{a, b}: Pending{Tasks{VisitSource{a, n, path}, Tasks{VisitSource{b, n, path}, Tasks{Assemble{BuildPair{}}, tasks}}}, values}
    case 1n+n Negated{a}: Pending{Tasks{VisitSource{a, n, path}, Tasks{Assemble{BuildNegated{}}, tasks}}, values}
    case 1n+n Times{count, a}: Pending{Tasks{VisitSource{a, n, path}, Tasks{Assemble{BuildTimes{count}}, tasks}}, values}
    case 1n+n Conj{a, b}: Pending{Tasks{VisitSource{a, n, path}, Tasks{VisitSource{b, n, path}, Tasks{Assemble{BuildConj{}}, tasks}}}, values}
    case 1n+n Comm{a, b}: Pending{Tasks{VisitSource{a, n, path}, Tasks{VisitSource{b, n, path}, Tasks{Assemble{BuildComm{}}, tasks}}}, values}
    case 1n+n Reference{+key}: on_reference(contains(key, path), find(key, env), key, n, path, tasks, values)

def resolution_step(task: ResolveTask, tasks: ResolveTasks, values: Values, env: Bindings) -> ResolutionState:
  match task:
    case VisitSource{source, depth, path}: visit_source(depth, source, path, tasks, values, env)
    case Assemble{build}: assemble(build, values, tasks)

def finish(values: Values) -> Resolution:
  match values:
    case Values{expr, NoValues{}}: Resolved{expr}
    case _: Failed{InvalidStack{}}

def resolution_loop(work: Nat, state: ResolutionState, +env: Bindings) -> Resolution:
  match work state:
    case 0n Rejected{why}: Failed{why}
    case 0n Pending{NoTasks{}, values}: finish(values)
    case 0n Pending{Tasks{task, tail}, values}: Failed{ResolveWork{}}
    case 1n+n Rejected{why}: Failed{why}
    case 1n+n Pending{NoTasks{}, values}: finish(values)
    case 1n+n Pending{Tasks{task, tail}, values}: resolution_loop(n, resolution_step(task, tail, values, env), env)

def resolve(source: Source, env: Bindings, work: Nat, depth: Nat) -> Resolution:
  resolution_loop(work, Pending{Tasks{VisitSource{source, depth, NoKeys{}}, NoTasks{}}, NoValues{}}, env)

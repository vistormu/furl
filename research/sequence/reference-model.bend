import Base
import ./core.bend as C
import ./resolve.bend as R

type Request is Data:
  SourceRequest{source: R.Source, path: R.Seen}
  SourceRejected{reason: R.ResolveError}

def reference_request(cyclic: Bool, found: R.FoundSource, key: R.Key, path: R.Seen) -> Request:
  match cyclic found:
    case True{} _: SourceRejected{R.ReferenceCycle{}}
    case False{} R.Missing{}: SourceRejected{R.MissingReference{}}
    case False{} R.Found{source}: SourceRequest{source, R.Keys{key, path}}

def unary_result(build: R.Build, a: R.Resolution) -> R.Resolution:
  match build a:
    case R.BuildNegated{} R.Resolved{a}: R.Resolved{C.Inverse{a}}
    case R.BuildTimes{n} R.Resolved{a}: R.Resolved{C.Repeat{n, a}}
    case _ R.Failed{why}: R.Failed{why}
    case _ _: R.Failed{R.InvalidStack{}}

def binary_result(build: R.Build, a: R.Resolution, b: R.Resolution) -> R.Resolution:
  match build a b:
    case _ R.Failed{why} _: R.Failed{why}
    case _ R.Resolved{a} R.Failed{why}: R.Failed{why}
    case R.BuildPair{} R.Resolved{a} R.Resolved{b}: R.Resolved{C.Then{a, b}}
    case R.BuildConj{} R.Resolved{a} R.Resolved{b}: R.Resolved{C.Conjugate{a, b}}
    case R.BuildComm{} R.Resolved{a} R.Resolved{b}: R.Resolved{C.Commutator{a, b}}
    case _ _ _: R.Failed{R.InvalidStack{}}

# Independent recursive specification; never invoked by the runtime resolver.
def model_request(+depth: Nat, request: Request, +env: R.Bindings) -> R.Resolution:
  match depth request:
    case 0n SourceRejected{why}: R.Failed{why}
    case 0n SourceRequest{source, path}: R.Failed{R.ResolveDepth{}}
    case 1n+n SourceRejected{why}: R.Failed{why}
    case 1n+n SourceRequest{R.Blank{}, path}: R.Resolved{C.Empty{}}
    case 1n+n SourceRequest{R.Single{m}, path}: R.Resolved{C.Atom{m}}
    case 1n+n SourceRequest{R.Pair{a, b}, +path}: binary_result(R.BuildPair{}, model_request(n, SourceRequest{a, path}, env), model_request(n, SourceRequest{b, path}, env))
    case 1n+n SourceRequest{R.Negated{a}, path}: unary_result(R.BuildNegated{}, model_request(n, SourceRequest{a, path}, env))
    case 1n+n SourceRequest{R.Times{count, a}, path}: unary_result(R.BuildTimes{count}, model_request(n, SourceRequest{a, path}, env))
    case 1n+n SourceRequest{R.Conj{a, b}, +path}: binary_result(R.BuildConj{}, model_request(n, SourceRequest{a, path}, env), model_request(n, SourceRequest{b, path}, env))
    case 1n+n SourceRequest{R.Comm{a, b}, +path}: binary_result(R.BuildComm{}, model_request(n, SourceRequest{a, path}, env), model_request(n, SourceRequest{b, path}, env))
    case 1n+n SourceRequest{R.Reference{+key}, +path}: model_request(n, reference_request(R.contains(key, path), R.find(key, env), key, path), env)

def model(depth: Nat, source: R.Source, env: R.Bindings, path: R.Seen) -> R.Resolution:
  model_request(depth, SourceRequest{source, path}, env)

type Instruction is Data:
  Provide{result: R.Resolution}
  Assemble{build: R.Build}

type Program is Data:
  ProgramEnd{}
  More{instruction: Instruction, tail: Program}

type ValueState is Data:
  Good{values: R.Values}
  Bad{reason: R.ResolveError}

def take_values(state: R.ResolutionState) -> ValueState:
  match state:
    case R.Pending{tasks, values}: Good{values}
    case R.Rejected{why}: Bad{why}

def instruction_step(instruction: Instruction, values: ValueState) -> ValueState:
  match instruction values:
    case _ Bad{why}: Bad{why}
    case Provide{R.Resolved{expr}} Good{values}: Good{R.Values{expr, values}}
    case Provide{R.Failed{why}} Good{values}: Bad{why}
    case Assemble{build} Good{values}: take_values(R.assemble(build, values, R.NoTasks{}))

def compile_tasks(tasks: R.ResolveTasks, +env: R.Bindings) -> Program:
  match tasks:
    case R.NoTasks{}: ProgramEnd{}
    case R.Tasks{R.VisitSource{source, depth, path}, tail}: More{Provide{model(depth, source, env, path)}, compile_tasks(tail, env)}
    case R.Tasks{R.Assemble{build}, tail}: More{Assemble{build}, compile_tasks(tail, env)}

def execute(program: Program, values: ValueState) -> ValueState:
  match program:
    case ProgramEnd{}: values
    case More{instruction, tail}: execute(tail, instruction_step(instruction, values))

def finish_values(values: ValueState) -> R.Resolution:
  match values:
    case Good{values}: R.finish(values)
    case Bad{why}: R.Failed{why}

def state_meaning(state: R.ResolutionState, env: R.Bindings) -> R.Resolution:
  match state:
    case R.Rejected{why}: R.Failed{why}
    case R.Pending{tasks, values}: finish_values(execute(compile_tasks(tasks, env), Good{values}))

# Resource exhaustion is inconclusive; every success must match the specification.
def success_or(result: R.Resolution, fallback: R.Resolution) -> R.Resolution:
  match result:
    case R.Resolved{expr}: R.Resolved{expr}
    case R.Failed{why}: fallback

# First-match lookup specification, independent of the runtime lookup accumulator.
def expected_find(+key: R.Key, env: R.Bindings) -> R.FoundSource:
  match env:
    case R.NoBindings{}: R.Missing{}
    case R.Binding{k, value, tail}: R.choose_source(R.key_equal(key, k), value, expected_find(key, tail))

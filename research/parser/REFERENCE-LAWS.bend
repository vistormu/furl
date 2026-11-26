import Base
import ./core.bend as C
import ./resolve.bend as R
import ./reference-model.bend as S

law instruction_bad:
  for +instruction: S.Instruction
  for +why: R.ResolveError
  {S.instruction_step(instruction, S.Bad{why}) == S.Bad{why} : S.ValueState}

law execute_bad:
  for +program: S.Program
  for +why: R.ResolveError
  {S.execute(program, S.Bad{why}) == S.Bad{why} : S.ValueState}

law failure_tail:
  for +program: S.Program
  for +why: R.ResolveError
  {R.Failed{why} == S.finish_values(S.execute(program, S.Bad{why})) : R.Resolution}

law model_rejected:
  for +depth: Nat
  for +why: R.ResolveError
  {S.model_request(depth, S.SourceRejected{why}, R.NoBindings{}) == R.Failed{why} : R.Resolution}

law negate_value:
  for +a: R.Resolution
  for +values: R.Values
  {S.instruction_step(S.Assemble{R.BuildNegated{}}, S.instruction_step(S.Provide{a}, S.Good{values})) == S.instruction_step(S.Provide{S.unary_result(R.BuildNegated{}, a)}, S.Good{values}) : S.ValueState}

law repeat_value:
  for +n: Nat
  for +a: R.Resolution
  for +values: R.Values
  {S.instruction_step(S.Assemble{R.BuildTimes{n}}, S.instruction_step(S.Provide{a}, S.Good{values})) == S.instruction_step(S.Provide{S.unary_result(R.BuildTimes{n}, a)}, S.Good{values}) : S.ValueState}

law pair_value:
  for +a: R.Resolution
  for +b: R.Resolution
  for +values: R.Values
  {S.instruction_step(S.Assemble{R.BuildPair{}}, S.instruction_step(S.Provide{b}, S.instruction_step(S.Provide{a}, S.Good{values}))) == S.instruction_step(S.Provide{S.binary_result(R.BuildPair{}, a, b)}, S.Good{values}) : S.ValueState}

law conjugate_value:
  for +a: R.Resolution
  for +b: R.Resolution
  for +values: R.Values
  {S.instruction_step(S.Assemble{R.BuildConj{}}, S.instruction_step(S.Provide{b}, S.instruction_step(S.Provide{a}, S.Good{values}))) == S.instruction_step(S.Provide{S.binary_result(R.BuildConj{}, a, b)}, S.Good{values}) : S.ValueState}

law commutator_value:
  for +a: R.Resolution
  for +b: R.Resolution
  for +values: R.Values
  {S.instruction_step(S.Assemble{R.BuildComm{}}, S.instruction_step(S.Provide{b}, S.instruction_step(S.Provide{a}, S.Good{values}))) == S.instruction_step(S.Provide{S.binary_result(R.BuildComm{}, a, b)}, S.Good{values}) : S.ValueState}

law assemble_meaning:
  for +build: R.Build
  for +values: R.Values
  for +tail: R.ResolveTasks
  for +env: R.Bindings
  {S.state_meaning(R.assemble(build, values, tail), env) == S.state_meaning(R.Pending{R.Tasks{R.Assemble{build}, tail}, values}, env) : R.Resolution}

law reference_meaning:
  for +cyclic: Bool
  for +found: R.FoundSource
  for +key: R.Key
  for +depth: Nat
  for +path: R.Seen
  for +tail: R.ResolveTasks
  for +values: R.Values
  for +env: R.Bindings
  {S.state_meaning(R.on_reference(cyclic, found, key, depth, path, tail, values), env) == S.finish_values(S.execute(S.compile_tasks(tail, env), S.instruction_step(S.Provide{S.model_request(depth, S.reference_request(cyclic, found, key, path), env)}, S.Good{values}))) : R.Resolution}

law visit_meaning:
  for +depth: Nat
  for +source: R.Source
  for +path: R.Seen
  for +tail: R.ResolveTasks
  for +values: R.Values
  for +env: R.Bindings
  {S.state_meaning(R.visit_source(depth, source, path, tail, values, env), env) == S.state_meaning(R.Pending{R.Tasks{R.VisitSource{source, depth, path}, tail}, values}, env) : R.Resolution}

law step_meaning:
  for +task: R.ResolveTask
  for +tail: R.ResolveTasks
  for +values: R.Values
  for +env: R.Bindings
  {S.state_meaning(R.resolution_step(task, tail, values, env), env) == S.state_meaning(R.Pending{R.Tasks{task, tail}, values}, env) : R.Resolution}

law loop_matches_model:
  for +work: Nat
  for +state: R.ResolutionState
  for +env: R.Bindings
  {S.success_or(R.resolution_loop(work, state, env), S.state_meaning(state, env)) == S.state_meaning(state, env) : R.Resolution}

law resolution_matches_model:
  for +source: R.Source
  for +env: R.Bindings
  for +work: Nat
  for +depth: Nat
  {S.success_or(R.resolve(source, env, work, depth), S.model(depth, source, env, R.NoKeys{})) == S.model(depth, source, env, R.NoKeys{}) : R.Resolution}

law success_or_self:
  for +result: R.Resolution
  {S.success_or(result, result) == result : R.Resolution}

law finish_provide:
  for +result: R.Resolution
  {S.finish_values(S.instruction_step(S.Provide{result}, S.Good{R.NoValues{}})) == result : R.Resolution}

law initial_meaning:
  for +source: R.Source
  for +env: R.Bindings
  for +depth: Nat
  {S.state_meaning(R.Pending{R.Tasks{R.VisitSource{source, depth, R.NoKeys{}}, R.NoTasks{}}, R.NoValues{}}, env) == S.model(depth, source, env, R.NoKeys{}) : R.Resolution}

law key_reflexive:
  for +key: R.Key
  {R.key_equal(key, key) == True{} : Bool}

law namespaces_distinct:
  for +scope: Nat
  for +a: Nat
  for +b: Nat
  {R.key_equal(R.LocalKey{scope, a}, R.SavedKey{b}) == False{} : Bool}

law nat_compare_reflexive:
  for +n: Nat
  {Nat.cmp(n, n) == EQ{} : Cmp}

law nat_equal_reflexive:
  for +n: Nat
  {Nat.is_eq(n, n) == True{} : Bool}

law find_known:
  for +env: R.Bindings
  for +key: R.Key
  for +value: R.Source
  {R.find_more(env, key, R.Found{value}) == R.Found{value} : R.FoundSource}

law find_choice:
  for +equal: Bool
  for +env: R.Bindings
  for +key: R.Key
  for +value: R.Source
  {R.find_more(env, key, R.choose_source(equal, value, R.Missing{})) == R.choose_source(equal, value, R.find(key, env)) : R.FoundSource}

law find_matches_specification:
  for +key: R.Key
  for +env: R.Bindings
  {R.find(key, env) == S.expected_find(key, env) : R.FoundSource}

law contains_head:
  for +key: R.Key
  for +tail: R.Seen
  {R.contains(key, R.Keys{key, tail}) == True{} : Bool}

law or_true_right:
  for +b: Bool
  {(b || True{}) == True{} : Bool}

law contains_tail:
  for +key: R.Key
  for +other: R.Key
  for +tail: R.Seen
  for present: {R.contains(key, tail) == True{} : Bool}
  {R.contains(key, R.Keys{other, tail}) == True{} : Bool}

law cycle_rejected:
  for +key: R.Key
  for +path: R.Seen
  for +depth: Nat
  for +tail: R.ResolveTasks
  for +values: R.Values
  for +env: R.Bindings
  for present: {R.contains(key, path) == True{} : Bool}
  {R.visit_source(1n+depth, R.Reference{key}, path, tail, values, env) == R.Rejected{R.ReferenceCycle{}} : R.ResolutionState}

law missing_rejected:
  for +key: R.Key
  for +path: R.Seen
  for +depth: Nat
  for +tail: R.ResolveTasks
  for +values: R.Values
  for +env: R.Bindings
  for absent: {R.contains(key, path) == False{} : Bool}
  for missing: {R.find(key, env) == R.Missing{} : R.FoundSource}
  {R.visit_source(1n+depth, R.Reference{key}, path, tail, values, env) == R.Rejected{R.MissingReference{}} : R.ResolutionState}

law reference_inlined:
  for +key: R.Key
  for +path: R.Seen
  for +depth: Nat
  for +tail: R.ResolveTasks
  for +values: R.Values
  for +env: R.Bindings
  for +body: R.Source
  for absent: {R.contains(key, path) == False{} : Bool}
  for found: {R.find(key, env) == R.Found{body} : R.FoundSource}
  {R.visit_source(1n+depth, R.Reference{key}, path, tail, values, env) == R.Pending{R.Tasks{R.VisitSource{body, depth, R.Keys{key, path}}, tail}, values} : R.ResolutionState}

law single_success:
  for +move: C.Move
  {R.resolve(R.Single{move}, R.NoBindings{}, 1n, 1n) == R.Resolved{C.Atom{move}} : R.Resolution}

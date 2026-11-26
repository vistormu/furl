import Base
import ./core.bend as C
import ./resolve.bend as R
import ./reference-model.bend as S
import ./REFERENCE-LAWS.bend as L

def L.instruction_bad(instruction, why):
  match instruction:
    case S.Provide{R.Resolved{expr}}: {==}
    case S.Provide{R.Failed{reason}}: {==}
    case S.Assemble{build}: {==}

def L.execute_bad(program, why):
  match program:
    case S.ProgramEnd{}: {==}
    case S.More{instruction, tail}:
      %Equal.sym(S.ValueState, S.instruction_step(instruction, S.Bad{why}), S.Bad{why}, L.instruction_bad(instruction, why)) : {S.execute(tail, _) == S.Bad{why} : S.ValueState}
      L.execute_bad(tail, why)

def L.failure_tail(program, why):
  Equal.sym(R.Resolution, S.finish_values(S.execute(program, S.Bad{why})), R.Failed{why}, Equal.cong(S.ValueState, R.Resolution, x => S.finish_values(x), S.execute(program, S.Bad{why}), S.Bad{why}, L.execute_bad(program, why)))

def L.model_rejected(depth, why):
  match depth:
    case 0n: {==}
    case 1n+n: {==}

def L.negate_value(a, values):
  match a:
    case R.Resolved{a}: {==}
    case R.Failed{why}: {==}

def L.repeat_value(n, a, values):
  match a:
    case R.Resolved{a}: {==}
    case R.Failed{why}: {==}

def L.pair_value(a, b, values):
  match a b:
    case R.Resolved{a} R.Resolved{b}: {==}
    case R.Resolved{a} R.Failed{why}: {==}
    case R.Failed{why} R.Resolved{b}: {==}
    case R.Failed{why} R.Failed{other}: {==}

def L.conjugate_value(a, b, values):
  match a b:
    case R.Resolved{a} R.Resolved{b}: {==}
    case R.Resolved{a} R.Failed{why}: {==}
    case R.Failed{why} R.Resolved{b}: {==}
    case R.Failed{why} R.Failed{other}: {==}

def L.commutator_value(a, b, values):
  match a b:
    case R.Resolved{a} R.Resolved{b}: {==}
    case R.Resolved{a} R.Failed{why}: {==}
    case R.Failed{why} R.Resolved{b}: {==}
    case R.Failed{why} R.Failed{other}: {==}

def L.assemble_meaning(build, values, tail, env):
  match build values:
    case R.BuildPair{} R.Values{b, R.Values{a, rest}}: {==}
    case R.BuildPair{} R.Values{b, R.NoValues{}}: L.failure_tail(S.compile_tasks(tail, env), R.InvalidStack{})
    case R.BuildPair{} R.NoValues{}: L.failure_tail(S.compile_tasks(tail, env), R.InvalidStack{})
    case R.BuildNegated{} R.Values{a, rest}: {==}
    case R.BuildNegated{} R.NoValues{}: L.failure_tail(S.compile_tasks(tail, env), R.InvalidStack{})
    case R.BuildTimes{n} R.Values{a, rest}: {==}
    case R.BuildTimes{n} R.NoValues{}: L.failure_tail(S.compile_tasks(tail, env), R.InvalidStack{})
    case R.BuildConj{} R.Values{b, R.Values{a, rest}}: {==}
    case R.BuildConj{} R.Values{b, R.NoValues{}}: L.failure_tail(S.compile_tasks(tail, env), R.InvalidStack{})
    case R.BuildConj{} R.NoValues{}: L.failure_tail(S.compile_tasks(tail, env), R.InvalidStack{})
    case R.BuildComm{} R.Values{b, R.Values{a, rest}}: {==}
    case R.BuildComm{} R.Values{b, R.NoValues{}}: L.failure_tail(S.compile_tasks(tail, env), R.InvalidStack{})
    case R.BuildComm{} R.NoValues{}: L.failure_tail(S.compile_tasks(tail, env), R.InvalidStack{})

def L.reference_meaning(cyclic, found, key, depth, path, tail, values, env):
  match cyclic found depth:
    case True{} _ 0n: L.failure_tail(S.compile_tasks(tail, env), R.ReferenceCycle{})
    case True{} _ 1n+n: L.failure_tail(S.compile_tasks(tail, env), R.ReferenceCycle{})
    case False{} R.Missing{} 0n: L.failure_tail(S.compile_tasks(tail, env), R.MissingReference{})
    case False{} R.Missing{} 1n+n: L.failure_tail(S.compile_tasks(tail, env), R.MissingReference{})
    case False{} R.Found{source} 0n: {==}
    case False{} R.Found{source} 1n+n: {==}

def L.visit_meaning(depth, source, path, tail, values, env):
  match depth source:
    case 0n _: L.failure_tail(S.compile_tasks(tail, env), R.ResolveDepth{})
    case 1n+n R.Blank{}: {==}
    case 1n+n R.Single{m}: {==}
    case 1n+n R.Pair{a, b}:
      Equal.cong(S.ValueState, R.Resolution, x => S.finish_values(S.execute(S.compile_tasks(tail, env), x)), S.instruction_step(S.Assemble{R.BuildPair{}}, S.instruction_step(S.Provide{S.model(n, b, env, path)}, S.instruction_step(S.Provide{S.model(n, a, env, path)}, S.Good{values}))), S.instruction_step(S.Provide{S.binary_result(R.BuildPair{}, S.model(n, a, env, path), S.model(n, b, env, path))}, S.Good{values}), L.pair_value(S.model(n, a, env, path), S.model(n, b, env, path), values))
    case 1n+n R.Negated{a}:
      Equal.cong(S.ValueState, R.Resolution, x => S.finish_values(S.execute(S.compile_tasks(tail, env), x)), S.instruction_step(S.Assemble{R.BuildNegated{}}, S.instruction_step(S.Provide{S.model(n, a, env, path)}, S.Good{values})), S.instruction_step(S.Provide{S.unary_result(R.BuildNegated{}, S.model(n, a, env, path))}, S.Good{values}), L.negate_value(S.model(n, a, env, path), values))
    case 1n+n R.Times{count, a}:
      Equal.cong(S.ValueState, R.Resolution, x => S.finish_values(S.execute(S.compile_tasks(tail, env), x)), S.instruction_step(S.Assemble{R.BuildTimes{count}}, S.instruction_step(S.Provide{S.model(n, a, env, path)}, S.Good{values})), S.instruction_step(S.Provide{S.unary_result(R.BuildTimes{count}, S.model(n, a, env, path))}, S.Good{values}), L.repeat_value(count, S.model(n, a, env, path), values))
    case 1n+n R.Conj{a, b}:
      Equal.cong(S.ValueState, R.Resolution, x => S.finish_values(S.execute(S.compile_tasks(tail, env), x)), S.instruction_step(S.Assemble{R.BuildConj{}}, S.instruction_step(S.Provide{S.model(n, b, env, path)}, S.instruction_step(S.Provide{S.model(n, a, env, path)}, S.Good{values}))), S.instruction_step(S.Provide{S.binary_result(R.BuildConj{}, S.model(n, a, env, path), S.model(n, b, env, path))}, S.Good{values}), L.conjugate_value(S.model(n, a, env, path), S.model(n, b, env, path), values))
    case 1n+n R.Comm{a, b}:
      Equal.cong(S.ValueState, R.Resolution, x => S.finish_values(S.execute(S.compile_tasks(tail, env), x)), S.instruction_step(S.Assemble{R.BuildComm{}}, S.instruction_step(S.Provide{S.model(n, b, env, path)}, S.instruction_step(S.Provide{S.model(n, a, env, path)}, S.Good{values}))), S.instruction_step(S.Provide{S.binary_result(R.BuildComm{}, S.model(n, a, env, path), S.model(n, b, env, path))}, S.Good{values}), L.commutator_value(S.model(n, a, env, path), S.model(n, b, env, path), values))
    case 1n+n R.Reference{key}:
      L.reference_meaning(R.contains(key, path), R.find(key, env), key, n, path, tail, values, env)

def L.step_meaning(task, tail, values, env):
  match task:
    case R.VisitSource{source, depth, path}: L.visit_meaning(depth, source, path, tail, values, env)
    case R.Assemble{build}: L.assemble_meaning(build, values, tail, env)

def L.success_or_self(result):
  match result:
    case R.Resolved{expr}: {==}
    case R.Failed{why}: {==}

def L.finish_provide(result):
  match result:
    case R.Resolved{expr}: {==}
    case R.Failed{why}: {==}

def L.initial_meaning(source, env, depth):
  L.finish_provide(S.model(depth, source, env, R.NoKeys{}))

def L.loop_matches_model(work, state, env):
  match work state:
    case 0n R.Rejected{why}: {==}
    case 0n R.Pending{R.NoTasks{}, values}: L.success_or_self(R.finish(values))
    case 0n R.Pending{R.Tasks{task, tail}, values}: {==}
    case 1n+n R.Rejected{why}: {==}
    case 1n+n R.Pending{R.NoTasks{}, values}: L.success_or_self(R.finish(values))
    case 1n+n R.Pending{R.Tasks{task, tail}, values}:
      %L.step_meaning(task, tail, values, env) : {S.success_or(R.resolution_loop(n, R.resolution_step(task, tail, values, env), env), _) == S.state_meaning(R.Pending{R.Tasks{task, tail}, values}, env) : R.Resolution}
      %L.step_meaning(task, tail, values, env) : {S.success_or(R.resolution_loop(n, R.resolution_step(task, tail, values, env), env), S.state_meaning(R.resolution_step(task, tail, values, env), env)) == _ : R.Resolution}
      L.loop_matches_model(n, R.resolution_step(task, tail, values, env), env)

def L.resolution_matches_model(source, env, work, depth):
  %L.initial_meaning(source, env, depth) : {S.success_or(R.resolve(source, env, work, depth), _) == S.model(depth, source, env, R.NoKeys{}) : R.Resolution}
  %L.initial_meaning(source, env, depth) : {S.success_or(R.resolve(source, env, work, depth), S.state_meaning(R.Pending{R.Tasks{R.VisitSource{source, depth, R.NoKeys{}}, R.NoTasks{}}, R.NoValues{}}, env)) == _ : R.Resolution}
  L.loop_matches_model(work, R.Pending{R.Tasks{R.VisitSource{source, depth, R.NoKeys{}}, R.NoTasks{}}, R.NoValues{}}, env)

def L.nat_compare_reflexive(n):
  match n:
    case 0n: {==}
    case 1n+p: L.nat_compare_reflexive(p)

def L.nat_equal_reflexive(n):
  Equal.cong(Cmp, Bool, x => Cmp.is_eq(x), Nat.cmp(n, n), EQ{}, L.nat_compare_reflexive(n))

def L.key_reflexive(key):
  match key:
    case R.LocalKey{scope, id}:
      %Equal.sym(Bool, Nat.is_eq(scope, scope), True{}, L.nat_equal_reflexive(scope)) : {(_ && Nat.is_eq(id, id)) == True{} : Bool}
      %Equal.sym(Bool, Nat.is_eq(id, id), True{}, L.nat_equal_reflexive(id)) : {(True{} && _) == True{} : Bool}
      {==}
    case R.SavedKey{id}: L.nat_equal_reflexive(id)

def L.namespaces_distinct(scope, a, b): {==}


def L.find_known(env, key, value):
  match env:
    case R.NoBindings{}: {==}
    case R.Binding{k, source, tail}: {==}

def L.find_choice(equal, env, key, value):
  match equal:
    case True{}: L.find_known(env, key, value)
    case False{}: {==}

def L.find_matches_specification(key, env):
  match env:
    case R.NoBindings{}: {==}
    case R.Binding{k, source, tail}:
      %L.find_matches_specification(key, tail) : {R.find(key, R.Binding{k, source, tail}) == R.choose_source(R.key_equal(key, k), source, _) : R.FoundSource}
      L.find_choice(R.key_equal(key, k), tail, key, source)

def L.contains_head(key, tail):
  %Equal.sym(Bool, R.key_equal(key, key), True{}, L.key_reflexive(key)) : {( _ || R.contains(key, tail)) == True{} : Bool}
  {==}

def L.or_true_right(b):
  match b:
    case True{}: {==}
    case False{}: {==}

def L.contains_tail(key, other, tail, present):
  %Equal.sym(Bool, R.contains(key, tail), True{}, present) : {(R.key_equal(key, other) || _) == True{} : Bool}
  L.or_true_right(R.key_equal(key, other))

def L.cycle_rejected(key, path, depth, tail, values, env, present):
  %Equal.sym(Bool, R.contains(key, path), True{}, present) : {R.on_reference(_, R.find(key, env), key, depth, path, tail, values) == R.Rejected{R.ReferenceCycle{}} : R.ResolutionState}
  {==}

def L.missing_rejected(key, path, depth, tail, values, env, absent, missing):
  %Equal.sym(Bool, R.contains(key, path), False{}, absent) : {R.on_reference(_, R.find(key, env), key, depth, path, tail, values) == R.Rejected{R.MissingReference{}} : R.ResolutionState}
  %Equal.sym(R.FoundSource, R.find(key, env), R.Missing{}, missing) : {R.on_reference(False{}, _, key, depth, path, tail, values) == R.Rejected{R.MissingReference{}} : R.ResolutionState}
  {==}

def L.reference_inlined(key, path, depth, tail, values, env, body, absent, found):
  %Equal.sym(Bool, R.contains(key, path), False{}, absent) : {R.on_reference(_, R.find(key, env), key, depth, path, tail, values) == R.Pending{R.Tasks{R.VisitSource{body, depth, R.Keys{key, path}}, tail}, values} : R.ResolutionState}
  %Equal.sym(R.FoundSource, R.find(key, env), R.Found{body}, found) : {R.on_reference(False{}, _, key, depth, path, tail, values) == R.Pending{R.Tasks{R.VisitSource{body, depth, R.Keys{key, path}}, tail}, values} : R.ResolutionState}
  {==}

def L.single_success(move): {==}

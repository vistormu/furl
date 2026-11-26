import Base
import ./core.bend as C
import ./parse.bend as P
import ./resolve.bend as R

type Symbols is Data:
  NoSymbols{}
  Symbols{scope: Nat, name: String, key: R.Key, tail: Symbols}

type SymbolLookup is Data:
  NoSymbol{}
  HasSymbol{key: R.Key}

def symbol_choice(same: Bool, key: R.Key, rest: SymbolLookup) -> SymbolLookup:
  match same:
    case True{}: HasSymbol{key}
    case False{}: rest

def find_symbol(+scope: Nat, +name: String, symbols: Symbols) -> SymbolLookup:
  match symbols:
    case NoSymbols{}: NoSymbol{}
    case Symbols{owner, alias, key, tail}: symbol_choice(Nat.is_eq(scope, owner) && String.eq(name, alias), key, find_symbol(scope, name, tail))

type LowerTask is Data:
  VisitParsed{expr: P.SyntaxExpr}
  AssembleSource{build: R.Build}

type LowerTasks is Data:
  NoLowerTasks{}
  LowerTasks{head: LowerTask, tail: LowerTasks}

type SourceValues is Data:
  NoSources{}
  SourceValues{head: R.Source, tail: SourceValues}

type LowerIssue is Data:
  MissingBinding{scope: Nat, name: String, start: Nat, end: Nat}
  LowerWorkLimit{}
  LowerStackError{}

type LowerState is Data:
  Lowering{tasks: LowerTasks, values: SourceValues}
  LowerError{issue: LowerIssue}

type LowerResult is Data:
  Lowered{source: R.Source}
  LowerFailed{issue: LowerIssue}

def lower_reference(found: SymbolLookup, scope: Nat, name: String, start: Nat, end: Nat, tail: LowerTasks, values: SourceValues) -> LowerState:
  match found:
    case NoSymbol{}: LowerError{MissingBinding{scope, name, start, end}}
    case HasSymbol{key}: Lowering{tail, SourceValues{R.Reference{key}, values}}

def lower_assemble(build: R.Build, values: SourceValues, tail: LowerTasks) -> LowerState:
  match build values:
    case R.BuildPair{} SourceValues{b, SourceValues{a, rest}}: Lowering{tail, SourceValues{R.Pair{a, b}, rest}}
    case R.BuildNegated{} SourceValues{a, rest}: Lowering{tail, SourceValues{R.Negated{a}, rest}}
    case R.BuildTimes{n} SourceValues{a, rest}: Lowering{tail, SourceValues{R.Times{n, a}, rest}}
    case R.BuildConj{} SourceValues{b, SourceValues{a, rest}}: Lowering{tail, SourceValues{R.Conj{a, b}, rest}}
    case R.BuildComm{} SourceValues{b, SourceValues{a, rest}}: Lowering{tail, SourceValues{R.Comm{a, b}, rest}}
    case _ _: LowerError{LowerStackError{}}

def lower_step(task: LowerTask, tail: LowerTasks, values: SourceValues, +scope: Nat, symbols: Symbols) -> LowerState:
  match task:
    case AssembleSource{build}: lower_assemble(build, values, tail)
    case VisitParsed{P.EmptyText{}}: Lowering{tail, SourceValues{R.Blank{}, values}}
    case VisitParsed{P.PrimitiveText{family, amount}}: Lowering{tail, SourceValues{R.Single{C.Primitive{family, amount, False{}}}, values}}
    case VisitParsed{P.ReferenceText{+name, start, end}}: lower_reference(find_symbol(scope, name, symbols), scope, name, start, end, tail, values)
    case VisitParsed{P.SequenceText{a, b}}: Lowering{LowerTasks{VisitParsed{a}, LowerTasks{VisitParsed{b}, LowerTasks{AssembleSource{R.BuildPair{}}, tail}}}, values}
    case VisitParsed{P.InverseText{body}}: Lowering{LowerTasks{VisitParsed{body}, LowerTasks{AssembleSource{R.BuildNegated{}}, tail}}, values}
    case VisitParsed{P.RepeatText{n, body}}: Lowering{LowerTasks{VisitParsed{body}, LowerTasks{AssembleSource{R.BuildTimes{n}}, tail}}, values}
    case VisitParsed{P.ConjugateText{a, b}}: Lowering{LowerTasks{VisitParsed{a}, LowerTasks{VisitParsed{b}, LowerTasks{AssembleSource{R.BuildConj{}}, tail}}}, values}
    case VisitParsed{P.CommutatorText{a, b}}: Lowering{LowerTasks{VisitParsed{a}, LowerTasks{VisitParsed{b}, LowerTasks{AssembleSource{R.BuildComm{}}, tail}}}, values}

def lower_finish(values: SourceValues) -> LowerResult:
  match values:
    case SourceValues{source, NoSources{}}: Lowered{source}
    case _: LowerFailed{LowerStackError{}}

def lower_loop(work: Nat, state: LowerState, +scope: Nat, +symbols: Symbols) -> LowerResult:
  match work state:
    case 0n LowerError{issue}: LowerFailed{issue}
    case 0n Lowering{NoLowerTasks{}, values}: lower_finish(values)
    case 0n Lowering{LowerTasks{task, tail}, values}: LowerFailed{LowerWorkLimit{}}
    case 1n+n LowerError{issue}: LowerFailed{issue}
    case 1n+n Lowering{NoLowerTasks{}, values}: lower_finish(values)
    case 1n+n Lowering{LowerTasks{task, tail}, values}: lower_loop(n, lower_step(task, tail, values, scope, symbols), scope, symbols)

def lower(expr: P.SyntaxExpr, scope: Nat, symbols: Symbols, work: Nat) -> LowerResult:
  lower_loop(work, Lowering{LowerTasks{VisitParsed{expr}, NoLowerTasks{}}, NoSources{}}, scope, symbols)

# Graph validation includes stored but unused bindings without adding their moves
# to the expression that is actually executed.
def add_dependency(same: Bool, key: R.Key, source: R.Source) -> R.Source:
  match same:
    case True{}: R.Pair{source, R.Reference{key}}
    case False{}: source

def graph_source(symbols: Symbols, +scope: Nat, source: R.Source) -> R.Source:
  match symbols:
    case NoSymbols{}: source
    case Symbols{owner, name, key, tail}: graph_source(tail, scope, add_dependency(Nat.is_eq(scope, owner), key, source))

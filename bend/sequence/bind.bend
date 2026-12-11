import Base
import ./lex.bend as X
import ./lower.bend as N
import ./resolve.bend as R

# Binding-name grammar and one-scope duplicate detection. The platform adapter classifies characters;
# the grammar (one or more letters, digits, underscores or hyphens) lives here.
def valid_tail(runes: X.Runes) -> Bool:
  match runes:
    case X.NoRunes{}: True{}
    case X.Runes{X.Rune{c, X.LetterRune{}, start, end}, tail}: valid_tail(tail)
    case X.Runes{X.Rune{c, X.NameDigitRune{}, start, end}, tail}: valid_tail(tail)
    case X.Runes{X.Rune{c, X.DigitRune{digit}, start, end}, tail}: valid_tail(tail)
    case other: False{}

def valid_name(runes: X.Runes) -> Bool:
  match runes:
    case X.Runes{X.Rune{c, X.LetterRune{}, start, end}, tail}: valid_tail(tail)
    case X.Runes{X.Rune{c, X.NameDigitRune{}, start, end}, tail}: valid_tail(tail)
    case X.Runes{X.Rune{c, X.DigitRune{digit}, start, end}, tail}: valid_tail(tail)
    case other: False{}

type Binder is Data:
  LocalBinder{name: String, id: Nat}
  LinkBinder{alias: String, target: Nat}

type Binders is Data:
  NoBinders{}
  Binders{head: Binder, tail: Binders}

# index of each binder whose name repeats an earlier binder in the same scope
type Duplicates is Data:
  NoDuplicates{}
  Duplicates{index: Nat, tail: Duplicates}

type Bound is Data:
  Bound{symbols: N.Symbols, duplicates: Duplicates}

type BindState is Data:
  Binding{binders: Binders, index: Nat, symbols: N.Symbols, duplicates: Duplicates}

def reverse_duplicates(xs: Duplicates, acc: Duplicates) -> Duplicates:
  match xs:
    case NoDuplicates{}: acc
    case Duplicates{index, tail}: reverse_duplicates(tail, Duplicates{index, acc})

def bind_choice(found: N.SymbolLookup, scope: Nat, name: String, key: R.Key, +index: Nat, tail: Binders, symbols: N.Symbols, duplicates: Duplicates) -> BindState:
  match found:
    case N.HasSymbol{existing}: Binding{tail, Nat.add(index, 1n), symbols, Duplicates{index, duplicates}}
    case N.NoSymbol{}: Binding{tail, Nat.add(index, 1n), N.Symbols{scope, name, key, symbols}, duplicates}

def bind_step(binder: Binder, tail: Binders, +scope: Nat, index: Nat, +symbols: N.Symbols, duplicates: Duplicates) -> BindState:
  match binder:
    case LocalBinder{+name, id}: bind_choice(N.find_symbol(scope, name, symbols), scope, name, R.LocalKey{scope, id}, index, tail, symbols, duplicates)
    case LinkBinder{+alias, target}: bind_choice(N.find_symbol(scope, alias, symbols), scope, alias, R.SavedKey{target}, index, tail, symbols, duplicates)

def bind_loop(work: Nat, state: BindState, +scope: Nat) -> Bound:
  match work state:
    case 0n Binding{binders, index, symbols, duplicates}: Bound{symbols, reverse_duplicates(duplicates, NoDuplicates{})}
    case 1n+n Binding{NoBinders{}, index, symbols, duplicates}: Bound{symbols, reverse_duplicates(duplicates, NoDuplicates{})}
    case 1n+n Binding{Binders{binder, tail}, index, symbols, duplicates}: bind_loop(n, bind_step(binder, tail, scope, index, symbols, duplicates), scope)

# Adds one scope's bindings to `symbols`; a repeated name keeps the first binding and is reported by index.
# work: at least the number of binders.
def bind_scope(work: Nat, scope: Nat, binders: Binders, symbols: N.Symbols) -> Bound:
  bind_loop(Nat.add(work, 1n), Binding{binders, 0n, symbols, NoDuplicates{}}, scope)

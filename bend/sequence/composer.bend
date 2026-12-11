import Base
import ./lex.bend as X

# Multi-line composer text: `$name = expression` lines are local definitions, a line holding only `---`
# (blanks and comments aside) is a setup separator, and every other line belongs to the sequence. The platform adapter classifies each UTF-16 character; this module owns
# the line structure, the definition-line grammar and the (absolute) source ranges.
type LineKind is Data:
  NewlineChar{}
  BlankChar{}
  DollarChar{}
  NameStartChar{}
  NameDigitChar{}
  DashChar{}
  EqualsChar{}
  OtherChar{}

type Cell is Data:
  Cell{rune: X.Rune, kind: LineKind}

type Cells is Data:
  NoCells{}
  Cells{head: Cell, tail: Cells}

type Definition is Data:
  Definition{name: String, name_start: Nat, name_end: Nat, expr: X.Runes, expr_start: Nat, expr_end: Nat, line_start: Nat, line_end: Nat}

type Definitions is Data:
  NoDefinitions{}
  Definitions{head: Definition, tail: Definitions}

# a `---` separator line; ranges are absolute half-open UTF-16 offsets of the line without its terminator.
type Separator is Data:
  Separator{line_start: Nat, line_end: Nat}

type Separators is Data:
  NoSeparators{}
  Separators{head: Separator, tail: Separators}

# main: every non-definition, non-separator line; those lines are blanked so ranges stay absolute.
# separators: every separator line in source order. the first splits setup from main; any further one is a diagnostic.
type Composer is Data:
  Composer{definitions: Definitions, separators: Separators, main: X.Runes, main_units: Nat}

type MaybeDefinition is Data:
  NotDefinition{}
  IsDefinition{definition: Definition}

type Taken is Data:
  Taken{line: Cells, terminator: Cells, rest: Cells}

def reverse_cells(xs: Cells, acc: Cells) -> Cells:
  match xs:
    case NoCells{}: acc
    case Cells{head, tail}: reverse_cells(tail, Cells{head, acc})

def reverse_runes(xs: X.Runes, acc: X.Runes) -> X.Runes:
  match xs:
    case X.NoRunes{}: acc
    case X.Runes{head, tail}: reverse_runes(tail, X.Runes{head, acc})

def reverse_definitions(xs: Definitions, acc: Definitions) -> Definitions:
  match xs:
    case NoDefinitions{}: acc
    case Definitions{head, tail}: reverse_definitions(tail, Definitions{head, acc})

def reverse_separators(xs: Separators, acc: Separators) -> Separators:
  match xs:
    case NoSeparators{}: acc
    case Separators{head, tail}: reverse_separators(tail, Separators{head, acc})

def to_runes(cells: Cells) -> X.Runes:
  match cells:
    case NoCells{}: X.NoRunes{}
    case Cells{Cell{rune, kind}, tail}: X.Runes{rune, to_runes(tail)}

def take_line(cells: Cells, acc: Cells) -> Taken:
  match cells:
    case NoCells{}: Taken{reverse_cells(acc, NoCells{}), NoCells{}, NoCells{}}
    case Cells{Cell{rune, NewlineChar{}}, tail}: Taken{reverse_cells(acc, NoCells{}), Cells{Cell{rune, NewlineChar{}}, NoCells{}}, tail}
    case Cells{cell, tail}: take_line(tail, Cells{cell, acc})

def first_start(cells: Cells) -> Nat:
  match cells:
    case NoCells{}: 0n
    case Cells{Cell{X.Rune{c, k, start, end}, kind}, tail}: start

def last_end(cells: Cells, at: Nat) -> Nat:
  match cells:
    case NoCells{}: at
    case Cells{Cell{X.Rune{c, k, start, end}, kind}, tail}: last_end(tail, end)

def blanks(cells: Cells) -> Cells:
  match cells:
    case Cells{Cell{rune, BlankChar{}}, tail}: blanks(tail)
    case other: other

def parse_equals(cells: Cells, name: String, name_start: Nat, name_end: Nat, line_start: Nat, +line_end: Nat) -> MaybeDefinition:
  match cells:
    case Cells{Cell{X.Rune{c, k, start, end}, EqualsChar{}}, tail}: IsDefinition{Definition{name, name_start, name_end, to_runes(tail), end, line_end, line_start, line_end}}
    case other: NotDefinition{}

def parse_name(cells: Cells, text: String, name_start: Nat, name_end: Nat, line_start: Nat, line_end: Nat) -> MaybeDefinition:
  match cells:
    case Cells{Cell{X.Rune{c, k, start, end}, NameStartChar{}}, tail}: parse_name(tail, SCon{c, text}, name_start, end, line_start, line_end)
    case Cells{Cell{X.Rune{c, k, start, end}, NameDigitChar{}}, tail}: parse_name(tail, SCon{c, text}, name_start, end, line_start, line_end)
    case Cells{Cell{X.Rune{c, k, start, end}, DashChar{}}, tail}: parse_name(tail, SCon{c, text}, name_start, end, line_start, line_end)
    case other: parse_equals(blanks(other), String.reverse(text), name_start, name_end, line_start, line_end)

def parse_after_dollar(cells: Cells, dollar_start: Nat, line_start: Nat, line_end: Nat) -> MaybeDefinition:
  match cells:
    case Cells{Cell{X.Rune{c, k, start, end}, NameStartChar{}}, tail}: parse_name(tail, Char.show(c), dollar_start, end, line_start, line_end)
    case Cells{Cell{X.Rune{c, k, start, end}, NameDigitChar{}}, tail}: parse_name(tail, Char.show(c), dollar_start, end, line_start, line_end)
    case Cells{Cell{X.Rune{c, k, start, end}, DashChar{}}, tail}: parse_name(tail, Char.show(c), dollar_start, end, line_start, line_end)
    case other: NotDefinition{}

def parse_dollar(cells: Cells, line_start: Nat, line_end: Nat) -> MaybeDefinition:
  match cells:
    case Cells{Cell{X.Rune{c, k, start, end}, DollarChar{}}, tail}: parse_after_dollar(tail, start, line_start, line_end)
    case other: NotDefinition{}

def parse_definition(cells: Cells, line_start: Nat, line_end: Nat) -> MaybeDefinition:
  parse_dollar(blanks(cells), line_start, line_end)

# a separator line is exactly three dashes, optionally surrounded by blanks (comments classify as blanks).
def is_empty(cells: Cells) -> Bool:
  match cells:
    case NoCells{}: True{}
    case other: False{}

def separator_end(cells: Cells) -> Bool:
  is_empty(blanks(cells))

def separator_dash3(cells: Cells) -> Bool:
  match cells:
    case Cells{Cell{rune, DashChar{}}, tail}: separator_end(tail)
    case other: False{}

def separator_dash2(cells: Cells) -> Bool:
  match cells:
    case Cells{Cell{rune, DashChar{}}, tail}: separator_dash3(tail)
    case other: False{}

def separator_dash1(cells: Cells) -> Bool:
  match cells:
    case Cells{Cell{rune, DashChar{}}, tail}: separator_dash2(tail)
    case other: False{}

def is_separator(cells: Cells) -> Bool:
  separator_dash1(blanks(cells))

def push_line(cells: Cells, main: X.Runes) -> X.Runes:
  match cells:
    case NoCells{}: main
    case Cells{Cell{rune, kind}, tail}: push_line(tail, X.Runes{rune, main})

def push_blank(cells: Cells, main: X.Runes) -> X.Runes:
  match cells:
    case NoCells{}: main
    case Cells{Cell{X.Rune{c, k, start, end}, kind}, tail}: push_blank(tail, X.Runes{X.Rune{c, X.SpaceRune{}, start, end}, main})

def definition_length(d: Definition) -> Nat:
  match d:
    case Definition{name, ns, ne, expr, es, ee, line_start, line_end}: Nat.sub(line_end, line_start)

type SplitState is Data:
  Splitting{cells: Cells, defs: Definitions, seps: Separators, main: X.Runes, removed: Nat}

def split_line(found: MaybeDefinition, line: Cells, terminator: Cells, rest: Cells, defs: Definitions, seps: Separators, main: X.Runes, removed: Nat) -> SplitState:
  match found:
    case IsDefinition{+d}: Splitting{rest, Definitions{d, defs}, seps, push_line(terminator, push_blank(line, main)), Nat.add(removed, definition_length(d))}
    case NotDefinition{}: Splitting{rest, defs, seps, push_line(terminator, push_line(line, main)), removed}

def split_separator_line(+start: Nat, +end: Nat, line: Cells, terminator: Cells, rest: Cells, defs: Definitions, seps: Separators, main: X.Runes, removed: Nat) -> SplitState:
  Splitting{rest, defs, Separators{Separator{start, end}, seps}, push_line(terminator, push_blank(line, main)), Nat.add(removed, Nat.sub(end, start))}

def split_separator(separator: Bool, +line: Cells, terminator: Cells, rest: Cells, defs: Definitions, seps: Separators, main: X.Runes, removed: Nat) -> SplitState:
  match separator:
    case True{}: split_separator_line(first_start(line), last_end(line, 0n), line, terminator, rest, defs, seps, main, removed)
    case False{}: split_line(parse_definition(line, first_start(line), last_end(line, 0n)), line, terminator, rest, defs, seps, main, removed)

def split_taken(taken: Taken, defs: Definitions, seps: Separators, main: X.Runes, removed: Nat) -> SplitState:
  match taken:
    case Taken{+line, terminator, rest}: split_separator(is_separator(line), line, terminator, rest, defs, seps, main, removed)

def split_next(cells: Cells, defs: Definitions, seps: Separators, main: X.Runes, removed: Nat) -> SplitState:
  split_taken(take_line(cells, NoCells{}), defs, seps, main, removed)

def split_finish(defs: Definitions, seps: Separators, main: X.Runes, removed: Nat, units: Nat) -> Composer:
  Composer{reverse_definitions(defs, NoDefinitions{}), reverse_separators(seps, NoSeparators{}), reverse_runes(main, X.NoRunes{}), Nat.sub(units, removed)}

def split_loop(work: Nat, state: SplitState, +units: Nat) -> Composer:
  match work state:
    case 0n Splitting{cells, defs, seps, main, removed}: split_finish(defs, seps, main, removed, units)
    case 1n+n Splitting{NoCells{}, defs, seps, main, removed}: split_finish(defs, seps, main, removed, units)
    case 1n+n Splitting{Cells{head, tail}, defs, seps, main, removed}: split_loop(n, split_next(Cells{head, tail}, defs, seps, main, removed), units)

# units: UTF-16 length of the whole text; every line holds at least one cell, so units+1 steps always suffice
def split_composer(cells: Cells, +units: Nat) -> Composer:
  split_loop(Nat.add(units, 1n), Splitting{cells, NoDefinitions{}, NoSeparators{}, X.NoRunes{}, 0n}, units)

import Base
import ./lex.bend as L

type SyntaxExpr is Data:
  EmptyText{}
  PrimitiveText{family: Nat, amount: Nat}
  ReferenceText{name: String, start: Nat, end: Nat}
  SequenceText{first: SyntaxExpr, second: SyntaxExpr}
  InverseText{body: SyntaxExpr}
  RepeatText{count: Nat, body: SyntaxExpr}
  ConjugateText{by: SyntaxExpr, body: SyntaxExpr}
  CommutatorText{left: SyntaxExpr, right: SyntaxExpr}

type Chunks is Data:
  NoChunks{}
  Chunks{rank: Nat, expr: SyntaxExpr, tail: Chunks}

type Insertion is Data:
  Carry{rank: Nat, expr: SyntaxExpr}
  Placed{chunks: Chunks}

def insert_choice(same: Bool, rank: Nat, expr: SyntaxExpr, head_rank: Nat, head: SyntaxExpr, tail: Chunks) -> Insertion:
  match same:
    case True{}: Carry{1n+rank, SequenceText{head, expr}}
    case False{}: Placed{Chunks{rank, expr, Chunks{head_rank, head, tail}}}

def insert_loop(chunks: Chunks, insertion: Insertion) -> Chunks:
  match chunks insertion:
    case _ Placed{chunks}: chunks
    case NoChunks{} Carry{rank, expr}: Chunks{rank, expr, NoChunks{}}
    case Chunks{+head_rank, head, +tail} Carry{+rank, expr}: insert_loop(tail, insert_choice(Nat.is_eq(rank, head_rank), rank, expr, head_rank, head, tail))

def chunks_tree(chunks: Chunks, acc: SyntaxExpr) -> SyntaxExpr:
  match chunks acc:
    case NoChunks{} acc: acc
    case Chunks{rank, expr, tail} EmptyText{}: chunks_tree(tail, expr)
    case Chunks{rank, expr, tail} acc: chunks_tree(tail, SequenceText{expr, acc})

type LastExpr is Data:
  NoLast{}
  LastExpr{expr: SyntaxExpr, repeatable: Bool}

type SequenceParts is Data:
  SequenceParts{chunks: Chunks, last: LastExpr}

def blank_sequence() -> SequenceParts:
  SequenceParts{NoChunks{}, NoLast{}}

def push_expr(sequence: SequenceParts, expr: SyntaxExpr, repeatable: Bool) -> SequenceParts:
  match sequence:
    case SequenceParts{chunks, NoLast{}}: SequenceParts{chunks, LastExpr{expr, repeatable}}
    case SequenceParts{chunks, LastExpr{previous, old}}: SequenceParts{insert_loop(chunks, Carry{0n, previous}), LastExpr{expr, repeatable}}

def sequence_tree(sequence: SequenceParts) -> SyntaxExpr:
  match sequence:
    case SequenceParts{chunks, NoLast{}}: chunks_tree(chunks, EmptyText{})
    case SequenceParts{chunks, LastExpr{expr, repeatable}}: chunks_tree(insert_loop(chunks, Carry{0n, expr}), EmptyText{})

type BracketKind is Data:
  CommutatorKind{}
  ConjugateKind{}

type Frames is Data:
  NoFrames{}
  ParenFrame{outer: SequenceParts, tail: Frames}
  LeftFrame{outer: SequenceParts, tail: Frames}
  RightFrame{outer: SequenceParts, left: SyntaxExpr, kind: BracketKind, tail: Frames}

type Aliases is Data:
  NoAliases{}
  Aliases{alias: String, family: Nat, tail: Aliases}

type FamilyLookup is Data:
  NoFamily{}
  HasFamily{family: Nat}

def choose_family(same: Bool, family: Nat, rest: FamilyLookup) -> FamilyLookup:
  match same:
    case True{}: HasFamily{family}
    case False{}: rest

def find_family(+alias: String, aliases: Aliases) -> FamilyLookup:
  match aliases:
    case NoAliases{}: NoFamily{}
    case Aliases{name, family, tail}: choose_family(String.eq(alias, name), family, find_family(alias, tail))

type ParseState is Data:
  Parsing{tokens: L.Tokens, sequence: SequenceParts, frames: Frames, depth_left: Nat}
  ParseError{diagnostic: L.Diagnostic}

type ParseResult is Data:
  Parsed{expr: SyntaxExpr}
  ParseFailed{diagnostic: L.Diagnostic}

def push_primitive(found: FamilyLookup, amount: Nat, start: Nat, end: Nat, tail: L.Tokens, sequence: SequenceParts, frames: Frames, depth: Nat) -> ParseState:
  match found:
    case NoFamily{}: ParseError{L.Diagnostic{L.UnknownPrimitive{}, start, end, False{}}}
    case HasFamily{family}: Parsing{tail, push_expr(sequence, PrimitiveText{family, amount}, False{}), frames, depth}

def open_frame(mark: L.Mark, depth: Nat, tail: L.Tokens, sequence: SequenceParts, frames: Frames, start: Nat, end: Nat) -> ParseState:
  match mark depth:
    case _ 0n: ParseError{L.Diagnostic{L.ParseDepthLimit{}, start, end, False{}}}
    case L.ParenOpen{} 1n+n: Parsing{tail, blank_sequence(), ParenFrame{sequence, frames}, n}
    case L.SquareOpen{} 1n+n: Parsing{tail, blank_sequence(), LeftFrame{sequence, frames}, n}
    case _ 1n+n: ParseError{L.Diagnostic{L.WrongClose{}, start, end, False{}}}

def prime(sequence: SequenceParts, tail: L.Tokens, frames: Frames, depth: Nat, start: Nat, end: Nat) -> ParseState:
  match sequence:
    case SequenceParts{chunks, NoLast{}}: ParseError{L.Diagnostic{L.MissingOperand{}, start, end, False{}}}
    case SequenceParts{chunks, LastExpr{expr, repeatable}}: Parsing{tail, SequenceParts{chunks, LastExpr{InverseText{expr}, repeatable}}, frames, depth}

def count(sequence: SequenceParts, n: Nat, tail: L.Tokens, frames: Frames, depth: Nat, start: Nat, end: Nat) -> ParseState:
  match sequence:
    case SequenceParts{chunks, LastExpr{expr, True{}}}: Parsing{tail, SequenceParts{chunks, LastExpr{RepeatText{n, expr}, True{}}}, frames, depth}
    case _: ParseError{L.Diagnostic{L.UnexpectedCount{}, start, end, False{}}}

def split_bracket(frames: Frames, sequence: SequenceParts, kind: BracketKind, tail: L.Tokens, depth: Nat, start: Nat, end: Nat) -> ParseState:
  match frames sequence:
    case LeftFrame{outer, rest} SequenceParts{chunks, LastExpr{expr, repeatable}}: Parsing{tail, blank_sequence(), RightFrame{outer, sequence_tree(SequenceParts{chunks, LastExpr{expr, repeatable}}), kind, rest}, depth}
    case LeftFrame{outer, rest} SequenceParts{chunks, NoLast{}}: ParseError{L.Diagnostic{L.MissingOperand{}, start, end, False{}}}
    case _ _: ParseError{L.Diagnostic{L.MissingSeparator{}, start, end, False{}}}

def bracket_expr(kind: BracketKind, a: SyntaxExpr, b: SyntaxExpr) -> SyntaxExpr:
  match kind:
    case CommutatorKind{}: CommutatorText{a, b}
    case ConjugateKind{}: ConjugateText{a, b}

def close_paren(frames: Frames, sequence: SequenceParts, tail: L.Tokens, depth: Nat, start: Nat, end: Nat) -> ParseState:
  match frames:
    case ParenFrame{outer, rest}: Parsing{tail, push_expr(outer, sequence_tree(sequence), True{}), rest, 1n+depth}
    case _: ParseError{L.Diagnostic{L.WrongClose{}, start, end, False{}}}

def close_square(frames: Frames, sequence: SequenceParts, tail: L.Tokens, depth: Nat, start: Nat, end: Nat) -> ParseState:
  match frames sequence:
    case RightFrame{outer, a, kind, rest} SequenceParts{chunks, LastExpr{expr, repeatable}}: Parsing{tail, push_expr(outer, bracket_expr(kind, a, sequence_tree(SequenceParts{chunks, LastExpr{expr, repeatable}})), True{}), rest, 1n+depth}
    case RightFrame{outer, a, kind, rest} SequenceParts{chunks, NoLast{}}: ParseError{L.Diagnostic{L.MissingOperand{}, start, end, False{}}}
    case LeftFrame{outer, rest} _: ParseError{L.Diagnostic{L.MissingSeparator{}, start, end, False{}}}
    case _ _: ParseError{L.Diagnostic{L.WrongClose{}, start, end, False{}}}

def parse_step(token: L.Token, tail: L.Tokens, sequence: SequenceParts, frames: Frames, depth: Nat, aliases: Aliases) -> ParseState:
  match token:
    case L.MoveToken{alias, amount, start, end}: push_primitive(find_family(alias, aliases), amount, start, end, tail, sequence, frames, depth)
    case L.NameToken{name, start, end}: Parsing{tail, push_expr(sequence, ReferenceText{name, start, end}, False{}), frames, depth}
    case L.CountToken{n, start, end}: count(sequence, n, tail, frames, depth, start, end)
    case L.MarkToken{L.PrimeMark{}, start, end}: prime(sequence, tail, frames, depth, start, end)
    case L.MarkToken{L.ParenOpen{}, start, end}: open_frame(L.ParenOpen{}, depth, tail, sequence, frames, start, end)
    case L.MarkToken{L.SquareOpen{}, start, end}: open_frame(L.SquareOpen{}, depth, tail, sequence, frames, start, end)
    case L.MarkToken{L.ParenClose{}, start, end}: close_paren(frames, sequence, tail, depth, start, end)
    case L.MarkToken{L.SquareClose{}, start, end}: close_square(frames, sequence, tail, depth, start, end)
    case L.MarkToken{L.CommaMark{}, start, end}: split_bracket(frames, sequence, CommutatorKind{}, tail, depth, start, end)
    case L.MarkToken{L.ColonMark{}, start, end}: split_bracket(frames, sequence, ConjugateKind{}, tail, depth, start, end)

def parse_loop(work: Nat, state: ParseState, +aliases: Aliases, +eof: Nat) -> ParseResult:
  match work state:
    case 0n ParseError{d}: ParseFailed{d}
    case 0n Parsing{L.NoTokens{}, sequence, NoFrames{}, depth}: Parsed{sequence_tree(sequence)}
    case 0n Parsing{L.NoTokens{}, sequence, frames, depth}: ParseFailed{L.Diagnostic{L.MissingClose{}, eof, eof, True{}}}
    case 0n Parsing{L.Tokens{token, tail}, sequence, frames, depth}: ParseFailed{L.Diagnostic{L.ParseWorkLimit{}, eof, eof, False{}}}
    case 1n+n ParseError{d}: ParseFailed{d}
    case 1n+n Parsing{L.NoTokens{}, sequence, NoFrames{}, depth}: Parsed{sequence_tree(sequence)}
    case 1n+n Parsing{L.NoTokens{}, sequence, frames, depth}: ParseFailed{L.Diagnostic{L.MissingClose{}, eof, eof, True{}}}
    case 1n+n Parsing{L.Tokens{token, tail}, sequence, frames, depth}: parse_loop(n, parse_step(token, tail, sequence, frames, depth, aliases), aliases, eof)

def parse(tokens: L.Tokens, aliases: Aliases, eof: Nat, work: Nat, depth: Nat) -> ParseResult:
  parse_loop(work, Parsing{tokens, blank_sequence(), NoFrames{}, depth}, aliases, eof)

import Base

type Mark is Data:
  ParenOpen{}
  ParenClose{}
  SquareOpen{}
  SquareClose{}
  CommaMark{}
  ColonMark{}
  PrimeMark{}

type RuneKind is Data:
  LetterRune{}
  NameDigitRune{}
  DigitRune{digit: Nat}
  SpaceRune{}
  DollarRune{}
  MarkRune{mark: Mark}
  BadRune{}

type Rune is Data:
  Rune{char: Char, kind: RuneKind, start: Nat, end: Nat}

type Runes is Data:
  NoRunes{}
  Runes{head: Rune, tail: Runes}

type Token is Data:
  MoveToken{alias: String, amount: Nat, start: Nat, end: Nat}
  NameToken{name: String, start: Nat, end: Nat}
  CountToken{count: Nat, start: Nat, end: Nat}
  MarkToken{mark: Mark, start: Nat, end: Nat}

type Tokens is Data:
  NoTokens{}
  Tokens{head: Token, tail: Tokens}

type Issue is Data:
  BadCharacter{}
  ExpectedName{}
  NumericLimit{}
  LexWorkLimit{}
  ParseWorkLimit{}
  MissingOperand{}
  WrongClose{}
  MissingSeparator{}
  MissingClose{}
  UnknownPrimitive{}
  ParseDepthLimit{}
  UnexpectedCount{}

type Diagnostic is Data:
  Diagnostic{issue: Issue, start: Nat, end: Nat, incomplete: Bool}

type LexResult is Data:
  Lexed{tokens: Tokens}
  LexFailed{diagnostic: Diagnostic}

type LexMode is Data:
  IdleLex{}
  AwaitName{start: Nat}
  NameLex{reversed: String, start: Nat, end: Nat}
  MoveLex{reversed: String, start: Nat, end: Nat}
  MoveAmountLex{reversed: String, count: Nat, start: Nat, end: Nat}
  CountLex{reversed: String, count: Nat, start: Nat, end: Nat}

type LexState is Data:
  Scanning{runes: Runes, mode: LexMode, reversed: Tokens}
  LexError{diagnostic: Diagnostic}

def reverse_tokens(xs: Tokens, acc: Tokens) -> Tokens:
  match xs:
    case NoTokens{}: acc
    case Tokens{token, tail}: reverse_tokens(tail, Tokens{token, acc})

def lex_finish(mode: LexMode, reversed: Tokens, eof: Nat) -> LexResult:
  match mode:
    case IdleLex{}: Lexed{reverse_tokens(reversed, NoTokens{})}
    case AwaitName{start}: LexFailed{Diagnostic{ExpectedName{}, start, eof, True{}}}
    case NameLex{text, start, end}: Lexed{reverse_tokens(Tokens{NameToken{String.reverse(text), start, end}, reversed}, NoTokens{})}
    case MoveLex{text, start, end}: Lexed{reverse_tokens(Tokens{MoveToken{String.reverse(text), 1n, start, end}, reversed}, NoTokens{})}
    case MoveAmountLex{text, n, start, end}: Lexed{reverse_tokens(Tokens{MoveToken{String.reverse(text), n, start, end}, reversed}, NoTokens{})}
    case CountLex{text, n, start, end}: Lexed{reverse_tokens(Tokens{CountToken{n, start, end}, reversed}, NoTokens{})}

def counted(ok: Bool, text: String, n: Nat, start: Nat, end: Nat, tail: Runes, tokens: Tokens) -> LexState:
  match ok:
    case True{}: Scanning{tail, CountLex{text, n, start, end}, tokens}
    case False{}: LexError{Diagnostic{NumericLimit{}, start, end, False{}}}

def move_counted(ok: Bool, text: String, n: Nat, start: Nat, end: Nat, tail: Runes, tokens: Tokens) -> LexState:
  match ok:
    case True{}: Scanning{tail, MoveAmountLex{text, n, start, end}, tokens}
    case False{}: LexError{Diagnostic{NumericLimit{}, start, end, False{}}}

def lex_step(mode: LexMode, rune: Rune, tail: Runes, tokens: Tokens) -> LexState:
  match mode rune:
    case IdleLex{} Rune{c, SpaceRune{}, start, end}: Scanning{tail, IdleLex{}, tokens}
    case IdleLex{} Rune{c, LetterRune{}, start, end}: Scanning{tail, MoveLex{Char.show(c), start, end}, tokens}
    case IdleLex{} Rune{c, DigitRune{n}, start, end}: Scanning{tail, CountLex{Char.show(c), n, start, end}, tokens}
    case IdleLex{} Rune{c, DollarRune{}, start, end}: Scanning{tail, AwaitName{start}, tokens}
    case IdleLex{} Rune{c, MarkRune{mark}, start, end}: Scanning{tail, IdleLex{}, Tokens{MarkToken{mark, start, end}, tokens}}
    case IdleLex{} Rune{c, kind, start, end}: LexError{Diagnostic{BadCharacter{}, start, end, False{}}}
    case AwaitName{start} Rune{c, LetterRune{}, at, end}: Scanning{tail, NameLex{Char.show(c), start, end}, tokens}
    case AwaitName{start} Rune{c, NameDigitRune{}, at, end}: Scanning{tail, NameLex{Char.show(c), start, end}, tokens}
    case AwaitName{start} Rune{c, DigitRune{n}, at, end}: Scanning{tail, NameLex{Char.show(c), start, end}, tokens}
    case AwaitName{start} Rune{c, kind, at, end}: LexError{Diagnostic{ExpectedName{}, start, end, False{}}}
    case NameLex{text, start, previous} Rune{c, LetterRune{}, at, end}: Scanning{tail, NameLex{SCon{c, text}, start, end}, tokens}
    case NameLex{text, start, previous} Rune{c, NameDigitRune{}, at, end}: Scanning{tail, NameLex{SCon{c, text}, start, end}, tokens}
    case NameLex{text, start, previous} Rune{c, DigitRune{n}, at, end}: Scanning{tail, NameLex{SCon{c, text}, start, end}, tokens}
    case NameLex{text, start, previous} rune: Scanning{Runes{rune, tail}, IdleLex{}, Tokens{NameToken{String.reverse(text), start, previous}, tokens}}
    case MoveLex{text, start, previous} Rune{c, LetterRune{}, at, end}: Scanning{tail, MoveLex{SCon{c, text}, start, end}, tokens}
    case MoveLex{text, start, previous} Rune{c, DigitRune{n}, at, end}: Scanning{tail, MoveAmountLex{text, n, start, end}, tokens}
    case MoveAmountLex{text, +n, start, previous} Rune{c, DigitRune{+digit}, at, end}: move_counted(Nat.is_le(Nat.add(Nat.mul(n, 10n), digit), 1000000n), text, Nat.add(Nat.mul(n, 10n), digit), start, end, tail, tokens)
    case MoveAmountLex{text, n, start, previous} rune: Scanning{Runes{rune, tail}, IdleLex{}, Tokens{MoveToken{String.reverse(text), n, start, previous}, tokens}}
    case MoveLex{text, start, previous} rune: Scanning{Runes{rune, tail}, IdleLex{}, Tokens{MoveToken{String.reverse(text), 1n, start, previous}, tokens}}
    case CountLex{text, +n, +start, previous} Rune{c, DigitRune{+digit}, at, +end}: counted(Nat.is_le(Nat.add(Nat.mul(n, 10n), digit), 10000n), SCon{c, text}, Nat.add(Nat.mul(n, 10n), digit), start, end, tail, tokens)
    case CountLex{text, n, start, previous} Rune{c, LetterRune{}, at, end}: Scanning{tail, MoveLex{SCon{c, text}, start, end}, tokens}
    case CountLex{text, n, start, previous} rune: Scanning{Runes{rune, tail}, IdleLex{}, Tokens{CountToken{n, start, previous}, tokens}}

def lex_loop(work: Nat, state: LexState, +eof: Nat) -> LexResult:
  match work state:
    case 0n LexError{d}: LexFailed{d}
    case 0n Scanning{NoRunes{}, mode, tokens}: lex_finish(mode, tokens, eof)
    case 0n Scanning{Runes{r, tail}, mode, tokens}: LexFailed{Diagnostic{LexWorkLimit{}, eof, eof, False{}}}
    case 1n+n LexError{d}: LexFailed{d}
    case 1n+n Scanning{NoRunes{}, mode, tokens}: lex_finish(mode, tokens, eof)
    case 1n+n Scanning{Runes{r, tail}, mode, tokens}: lex_loop(n, lex_step(mode, r, tail, tokens), eof)

def lex(runes: Runes, eof: Nat, work: Nat) -> LexResult:
  lex_loop(work, Scanning{runes, IdleLex{}, NoTokens{}}, eof)

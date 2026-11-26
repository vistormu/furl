import Base
import ./core.bend as C
import ./lex.bend as X
import ./parse.bend as P
import ./lower.bend as N
import ./resolve.bend as R

law inverse_move_involution:
  for +m: C.Move
  {C.inverse_move(C.inverse_move(m)) == m : C.Move}


law private_symbol_fixture:
  {N.find_symbol(2n, "setup", N.Symbols{1n, "setup", R.LocalKey{1n, 0n}, N.Symbols{2n, "setup", R.LocalKey{2n, 0n}, N.NoSymbols{}}}) == N.HasSymbol{R.LocalKey{2n, 0n}} : N.SymbolLookup}

law half_turn_fixture:
  {P.parse(X.Tokens{X.MoveToken{"R", 2n, 0n, 2n}, X.NoTokens{}}, P.Aliases{"R", 1n, P.NoAliases{}}, 2n, 1n, 128n) == P.Parsed{P.PrimitiveText{1n, 2n}} : P.ParseResult}

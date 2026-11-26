import Base
import ./core.bend as C

law append_associative:
  for +a: C.Moves
  for +b: C.Moves
  for +c: C.Moves
  {C.append(C.append(a, b), c) == C.append(a, C.append(b, c)) : C.Moves}

law append_right_identity:
  for +a: C.Moves
  {C.append(a, C.End{}) == a : C.Moves}

law invert_into_spec:
  for +ms: C.Moves
  for +acc: C.Moves
  {C.invert_into(ms, acc) == C.append(C.invert_spec(ms), acc) : C.Moves}

law invert_words_spec:
  for +ms: C.Moves
  {C.invert_words(ms) == C.invert_spec(ms) : C.Moves}

law invert_words_atom:
  for +m: C.Move
  {C.invert_words(C.Next{m, C.End{}}) == C.Next{C.inverse_move(m), C.End{}} : C.Moves}

law invert_words_pair:
  for +a: C.Move
  for +b: C.Move
  {C.invert_words(C.Next{a, C.Next{b, C.End{}}}) == C.Next{C.inverse_move(b), C.Next{C.inverse_move(a), C.End{}}} : C.Moves}

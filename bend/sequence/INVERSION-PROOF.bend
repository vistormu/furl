import Base
import ./core.bend as C
import ./INVERSION-LAWS.bend as L

def L.append_associative(a, b, c):
  match a:
    case C.End{}: {==}
    case C.Next{m, tail}:
      %L.append_associative(tail, b, c) : {C.Next{m, C.append(C.append(tail, b), c)} == C.Next{m, _} : C.Moves}
      {==}

def L.append_right_identity(a):
  match a:
    case C.End{}: {==}
    case C.Next{m, tail}:
      %L.append_right_identity(tail) : {C.Next{m, C.append(tail, C.End{})} == C.Next{m, _} : C.Moves}
      {==}

def L.invert_into_spec(ms, acc):
  match ms:
    case C.End{}: {==}
    case C.Next{m, tail}:
      Equal.trans(C.Moves, C.invert_into(tail, C.Next{C.inverse_move(m), acc}), C.append(C.invert_spec(tail), C.Next{C.inverse_move(m), acc}), C.append(C.append(C.invert_spec(tail), C.Next{C.inverse_move(m), C.End{}}), acc), L.invert_into_spec(tail, C.Next{C.inverse_move(m), acc}), Equal.sym(C.Moves, C.append(C.append(C.invert_spec(tail), C.Next{C.inverse_move(m), C.End{}}), acc), C.append(C.invert_spec(tail), C.Next{C.inverse_move(m), acc}), L.append_associative(C.invert_spec(tail), C.Next{C.inverse_move(m), C.End{}}, acc)))

def L.invert_words_spec(ms):
  Equal.trans(C.Moves, C.invert_into(ms, C.End{}), C.append(C.invert_spec(ms), C.End{}), C.invert_spec(ms), L.invert_into_spec(ms, C.End{}), L.append_right_identity(C.invert_spec(ms)))

def L.invert_words_atom(m): {==}

def L.invert_words_pair(a, b): {==}

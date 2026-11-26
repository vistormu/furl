import Base
import ./BOUNDS-PROOF.bend as BP
import ./REFERENCE-PROOF.bend as RP
import ./core.bend as C
import ./LAWS.bend as L
import ./bounds.bend as B
import ./resolve.bend as R

def L.lookup_identity(p):
  match p:
    case C.A{}: {==}
    case C.B{}: {==}
    case C.C{}: {==}
    case C.D{}: {==}

def L.lookup_chain(p, a, b):
  match p a:
    case C.A{} C.Transform{a, c, d, e}: {==}
    case C.B{} C.Transform{a, c, d, e}: {==}
    case C.C{} C.Transform{a, c, d, e}: {==}
    case C.D{} C.Transform{a, c, d, e}: {==}

def L.identity_left(t):
  match t:
    case C.Transform{a, b, c, d}: {==}

def L.identity_right(t):
  match t:
    case C.Transform{a, b, c, d}:
      %L.lookup_identity(a) : {C.chain(C.Transform{a, b, c, d}, C.identity()) == C.Transform{_, b, c, d} : C.Transform}
      %L.lookup_identity(b) : {C.chain(C.Transform{a, b, c, d}, C.identity()) == C.Transform{C.lookup(a, C.identity()), _, c, d} : C.Transform}
      %L.lookup_identity(c) : {C.chain(C.Transform{a, b, c, d}, C.identity()) == C.Transform{C.lookup(a, C.identity()), C.lookup(b, C.identity()), _, d} : C.Transform}
      %L.lookup_identity(d) : {C.chain(C.Transform{a, b, c, d}, C.identity()) == C.Transform{C.lookup(a, C.identity()), C.lookup(b, C.identity()), C.lookup(c, C.identity()), _} : C.Transform}
      {==}

def L.associative(a, b, c):
  match a:
    case C.Transform{w, x, y, z}:
      %L.lookup_chain(w, b, c) : {C.chain(C.chain(C.Transform{w, x, y, z}, b), c) == C.Transform{_, C.lookup(x, C.chain(b, c)), C.lookup(y, C.chain(b, c)), C.lookup(z, C.chain(b, c))} : C.Transform}
      %L.lookup_chain(x, b, c) : {C.chain(C.chain(C.Transform{w, x, y, z}, b), c) == C.Transform{C.lookup(C.lookup(w, b), c), _, C.lookup(y, C.chain(b, c)), C.lookup(z, C.chain(b, c))} : C.Transform}
      %L.lookup_chain(y, b, c) : {C.chain(C.chain(C.Transform{w, x, y, z}, b), c) == C.Transform{C.lookup(C.lookup(w, b), c), C.lookup(C.lookup(x, b), c), _, C.lookup(z, C.chain(b, c))} : C.Transform}
      %L.lookup_chain(z, b, c) : {C.chain(C.chain(C.Transform{w, x, y, z}, b), c) == C.Transform{C.lookup(C.lookup(w, b), c), C.lookup(C.lookup(x, b), c), C.lookup(C.lookup(y, b), c), _} : C.Transform}
      {==}

def L.run_append(a, b, p):
  match a:
    case C.End{}:
      Equal.sym(C.Transform, C.chain(C.identity(), C.run(b, p)), C.run(b, p), L.identity_left(C.run(b, p)))
    case C.Next{m, tail}:
      %Equal.sym(C.Transform, C.chain(C.chain(C.primitive(p, m), C.run(tail, p)), C.run(b, p)), C.chain(C.primitive(p, m), C.chain(C.run(tail, p), C.run(b, p))), L.associative(C.primitive(p, m), C.run(tail, p), C.run(b, p))) : {C.run(C.append(C.Next{m, tail}, b), p) == _ : C.Transform}
      %L.run_append(tail, b, p) : {C.run(C.append(C.Next{m, tail}, b), p) == C.chain(C.primitive(p, m), _) : C.Transform}
      {==}

def L.run_repeat(n, w, p):
  match n:
    case 0n: {==}
    case 1n+k:
      %L.run_repeat(k, w, p) : {C.run(C.repeat_word(1n+k, w), p) == C.chain(C.run(w, p), _) : C.Transform}
      L.run_append(w, C.repeat_word(k, w), p)

def L.run_join(d, a, b, p):
  match d:
    case C.Forward{}: L.run_append(a, b, p)
    case C.Backward{}: L.run_append(b, a, p)

def L.run_comm(d, a, b, ai, bi, p):
  match d:
    case C.Forward{}:
      %L.run_append(ai, bi, p) : {C.run(C.comm_word(C.Forward{}, a, b, ai, bi), p) == C.chain(C.run(a, p), C.chain(C.run(b, p), _)) : C.Transform}
      %L.run_append(b, C.append(ai, bi), p) : {C.run(C.comm_word(C.Forward{}, a, b, ai, bi), p) == C.chain(C.run(a, p), _) : C.Transform}
      L.run_append(a, C.append(b, C.append(ai, bi)), p)
    case C.Backward{}:
      %L.run_append(bi, ai, p) : {C.run(C.comm_word(C.Backward{}, a, b, ai, bi), p) == C.chain(C.run(b, p), C.chain(C.run(a, p), _)) : C.Transform}
      %L.run_append(a, C.append(bi, ai), p) : {C.run(C.comm_word(C.Backward{}, a, b, ai, bi), p) == C.chain(C.run(b, p), _) : C.Transform}
      L.run_append(b, C.append(a, C.append(bi, ai)), p)

def L.expansion_preserves_effect(e, d, p):
  match e:
    case C.Empty{}: {==}
    case C.Atom{m}: L.identity_right(C.primitive(p, C.directed(d, m)))
    case C.Then{a, b}:
      %L.expansion_preserves_effect(a, d, p) : {C.run(C.expand(C.Then{a, b}, d), p) == C.join_transform(d, _, C.evaluate(b, d, p)) : C.Transform}
      %L.expansion_preserves_effect(b, d, p) : {C.run(C.expand(C.Then{a, b}, d), p) == C.join_transform(d, C.run(C.expand(a, d), p), _) : C.Transform}
      L.run_join(d, C.expand(a, d), C.expand(b, d), p)
    case C.Inverse{body}: L.expansion_preserves_effect(body, C.opposite(d), p)
    case C.Repeat{n, body}:
      %L.expansion_preserves_effect(body, d, p) : {C.run(C.expand(C.Repeat{n, body}, d), p) == C.power(n, _) : C.Transform}
      L.run_repeat(n, C.expand(body, d), p)
    case C.Conjugate{a, b}:
      %L.expansion_preserves_effect(a, C.Forward{}, p) : {C.run(C.expand(C.Conjugate{a, b}, d), p) == C.chain(_, C.chain(C.evaluate(b, d, p), C.evaluate(a, C.Backward{}, p))) : C.Transform}
      %L.expansion_preserves_effect(b, d, p) : {C.run(C.expand(C.Conjugate{a, b}, d), p) == C.chain(C.run(C.expand(a, C.Forward{}), p), C.chain(_, C.evaluate(a, C.Backward{}, p))) : C.Transform}
      %L.expansion_preserves_effect(a, C.Backward{}, p) : {C.run(C.expand(C.Conjugate{a, b}, d), p) == C.chain(C.run(C.expand(a, C.Forward{}), p), C.chain(C.run(C.expand(b, d), p), _)) : C.Transform}
      %L.run_append(C.expand(b, d), C.expand(a, C.Backward{}), p) : {C.run(C.expand(C.Conjugate{a, b}, d), p) == C.chain(C.run(C.expand(a, C.Forward{}), p), _) : C.Transform}
      L.run_append(C.expand(a, C.Forward{}), C.append(C.expand(b, d), C.expand(a, C.Backward{})), p)
    case C.Commutator{a, b}:
      %L.expansion_preserves_effect(a, C.Forward{}, p) : {C.run(C.expand(C.Commutator{a, b}, d), p) == C.comm_transform(d, _, C.evaluate(b, C.Forward{}, p), C.evaluate(a, C.Backward{}, p), C.evaluate(b, C.Backward{}, p)) : C.Transform}
      %L.expansion_preserves_effect(b, C.Forward{}, p) : {C.run(C.expand(C.Commutator{a, b}, d), p) == C.comm_transform(d, C.run(C.expand(a, C.Forward{}), p), _, C.evaluate(a, C.Backward{}, p), C.evaluate(b, C.Backward{}, p)) : C.Transform}
      %L.expansion_preserves_effect(a, C.Backward{}, p) : {C.run(C.expand(C.Commutator{a, b}, d), p) == C.comm_transform(d, C.run(C.expand(a, C.Forward{}), p), C.run(C.expand(b, C.Forward{}), p), _, C.evaluate(b, C.Backward{}, p)) : C.Transform}
      %L.expansion_preserves_effect(b, C.Backward{}, p) : {C.run(C.expand(C.Commutator{a, b}, d), p) == C.comm_transform(d, C.run(C.expand(a, C.Forward{}), p), C.run(C.expand(b, C.Forward{}), p), C.run(C.expand(a, C.Backward{}), p), _) : C.Transform}
      L.run_comm(d, C.expand(a, C.Forward{}), C.expand(b, C.Forward{}), C.expand(a, C.Backward{}), C.expand(b, C.Backward{}), p)

def L.primitive_inverse(p, m):
  match p m:
    case C.Quarter{} C.Spin{}: {==}
    case C.Quarter{} C.Unspin{}: {==}
    case C.Quarter{} C.Swap{}: {==}
    case C.Quarter{} C.Unswap{}: {==}
    case C.Third{} C.Spin{}: {==}
    case C.Third{} C.Unspin{}: {==}
    case C.Third{} C.Swap{}: {==}
    case C.Third{} C.Unswap{}: {==}

def L.cancel_pairs(a, ai, b, bi, aai, bbi):
  %aai : {C.chain(C.chain(a, b), C.chain(bi, ai)) == _ : C.Transform}
  %L.identity_left(ai) : {C.chain(C.chain(a, b), C.chain(bi, ai)) == C.chain(a, _) : C.Transform}
  %bbi : {C.chain(C.chain(a, b), C.chain(bi, ai)) == C.chain(a, C.chain(_, ai)) : C.Transform}
  %Equal.sym(C.Transform, C.chain(C.chain(b, bi), ai), C.chain(b, C.chain(bi, ai)), L.associative(b, bi, ai)) : {C.chain(C.chain(a, b), C.chain(bi, ai)) == C.chain(a, _) : C.Transform}
  L.associative(a, b, C.chain(bi, ai))

def L.moves_inverse(w, p):
  match w:
    case C.End{}: {==}
    case C.Next{m, tail}:
      %Equal.sym(C.Transform, C.run(C.append(C.reverse_moves(tail), C.Next{C.inverse_move(m), C.End{}}), p), C.chain(C.run(C.reverse_moves(tail), p), C.run(C.Next{C.inverse_move(m), C.End{}}, p)), L.run_append(C.reverse_moves(tail), C.Next{C.inverse_move(m), C.End{}}, p)) : {C.chain(C.run(C.Next{m, tail}, p), _) == C.identity() : C.Transform}
      %Equal.sym(C.Transform, C.chain(C.primitive(p, C.inverse_move(m)), C.identity()), C.primitive(p, C.inverse_move(m)), L.identity_right(C.primitive(p, C.inverse_move(m)))) : {C.chain(C.run(C.Next{m, tail}, p), C.chain(C.run(C.reverse_moves(tail), p), _)) == C.identity() : C.Transform}
      L.cancel_pairs(C.primitive(p, m), C.primitive(p, C.inverse_move(m)), C.run(tail, p), C.run(C.reverse_moves(tail), p), L.primitive_inverse(p, m), L.moves_inverse(tail, p))

def L.expanded_inverse(e, d, p):
  L.moves_inverse(C.expand(e, d), p)


def L.inverse_move_involution(m):
  match m:
    case C.Spin{}: {==}
    case C.Unspin{}: {==}
    case C.Swap{}: {==}
    case C.Unswap{}: {==}

def L.quarter_spin(): {==}
def L.third_spin(): {==}
def L.no_output_budget(d, m): {==}

import Base
import ./core.bend as C
import ./bounds.bend as B

law lookup_identity:
  for +p: C.Position
  {C.lookup(p, C.identity()) == p : C.Position}

law lookup_chain:
  for +p: C.Position
  for +a: C.Transform
  for +b: C.Transform
  {C.lookup(C.lookup(p, a), b) == C.lookup(p, C.chain(a, b)) : C.Position}

law identity_left:
  for +t: C.Transform
  {C.chain(C.identity(), t) == t : C.Transform}

law identity_right:
  for +t: C.Transform
  {C.chain(t, C.identity()) == t : C.Transform}

law associative:
  for +a: C.Transform
  for +b: C.Transform
  for +c: C.Transform
  {C.chain(C.chain(a, b), c) == C.chain(a, C.chain(b, c)) : C.Transform}

law run_append:
  for +a: C.Moves
  for +b: C.Moves
  for +p: C.Puzzle
  {C.run(C.append(a, b), p) == C.chain(C.run(a, p), C.run(b, p)) : C.Transform}

law run_repeat:
  for +n: Nat
  for +w: C.Moves
  for +p: C.Puzzle
  {C.run(C.repeat_word(n, w), p) == C.power(n, C.run(w, p)) : C.Transform}

law run_join:
  for +d: C.Direction
  for +a: C.Moves
  for +b: C.Moves
  for +p: C.Puzzle
  {C.run(C.join_word(d, a, b), p) == C.join_transform(d, C.run(a, p), C.run(b, p)) : C.Transform}

law run_comm:
  for +d: C.Direction
  for +a: C.Moves
  for +b: C.Moves
  for +ai: C.Moves
  for +bi: C.Moves
  for +p: C.Puzzle
  {C.run(C.comm_word(d, a, b, ai, bi), p) == C.comm_transform(d, C.run(a, p), C.run(b, p), C.run(ai, p), C.run(bi, p)) : C.Transform}

law expansion_preserves_effect:
  for +e: C.Expr
  for +d: C.Direction
  for +p: C.Puzzle
  {C.run(C.expand(e, d), p) == C.evaluate(e, d, p) : C.Transform}

law primitive_inverse:
  for +p: C.Puzzle
  for +m: C.Move
  {C.chain(C.primitive(p, m), C.primitive(p, C.inverse_move(m))) == C.identity() : C.Transform}

law cancel_pairs:
  for +a: C.Transform
  for +ai: C.Transform
  for +b: C.Transform
  for +bi: C.Transform
  for aai: {C.chain(a, ai) == C.identity() : C.Transform}
  for bbi: {C.chain(b, bi) == C.identity() : C.Transform}
  {C.chain(C.chain(a, b), C.chain(bi, ai)) == C.identity() : C.Transform}

law moves_inverse:
  for +w: C.Moves
  for +p: C.Puzzle
  {C.chain(C.run(w, p), C.run(C.reverse_moves(w), p)) == C.identity() : C.Transform}

law expanded_inverse:
  for +e: C.Expr
  for +d: C.Direction
  for +p: C.Puzzle
  {C.chain(C.run(C.expand(e, d), p), C.run(C.reverse_moves(C.expand(e, d)), p)) == C.identity() : C.Transform}


law inverse_move_involution:
  for +m: C.Move
  {C.inverse_move(C.inverse_move(m)) == m : C.Move}

law quarter_spin:
  {C.primitive(C.Quarter{}, C.Spin{}) == C.Transform{C.B{}, C.C{}, C.D{}, C.A{}} : C.Transform}

law third_spin:
  {C.primitive(C.Third{}, C.Spin{}) == C.Transform{C.B{}, C.C{}, C.A{}, C.D{}} : C.Transform}

law no_output_budget:
  for d: C.Direction
  for m: C.Move
  {B.bounded(C.Atom{m}, d, 1n, 1n, 0n) == B.Limited{B.OutputLimit{}} : B.Expansion}

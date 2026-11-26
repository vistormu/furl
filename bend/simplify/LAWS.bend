import Base
import ../sequence/core.bend as C
import ../puzzle3x3/puzzle.bend as P
import ./simplify.bend as M

law cancel_U:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(0n, 1n, False{}), C.Next{M.mv(0n, 1n, True{}), C.End{}}}, s) == s : P.CubeState}

law cancel_half_U:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(0n, 2n, False{}), C.Next{M.mv(0n, 2n, False{}), C.End{}}}, s) == s : P.CubeState}

law cancel_four_U:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(0n, 1n, False{}), C.Next{M.mv(0n, 1n, False{}), C.Next{M.mv(0n, 1n, False{}), C.Next{M.mv(0n, 1n, False{}), C.End{}}}}}, s) == s : P.CubeState}

law merge_double_U:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(0n, 1n, False{}), C.Next{M.mv(0n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(0n, 2n, False{}), C.End{}}, s) : P.CubeState}

law merge_triple_U:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(0n, 1n, False{}), C.Next{M.mv(0n, 1n, False{}), C.Next{M.mv(0n, 1n, False{}), C.End{}}}}, s) == M.run(C.Next{M.mv(0n, 1n, True{}), C.End{}}, s) : P.CubeState}

law merge_half_quarter_U:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(0n, 2n, False{}), C.Next{M.mv(0n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(0n, 1n, True{}), C.End{}}, s) : P.CubeState}

law cancel_R:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(1n, 1n, True{}), C.End{}}}, s) == s : P.CubeState}

law cancel_half_R:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(1n, 2n, False{}), C.Next{M.mv(1n, 2n, False{}), C.End{}}}, s) == s : P.CubeState}

law cancel_four_R:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.End{}}}}}, s) == s : P.CubeState}

law merge_double_R:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(1n, 2n, False{}), C.End{}}, s) : P.CubeState}

law merge_triple_R:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.End{}}}}, s) == M.run(C.Next{M.mv(1n, 1n, True{}), C.End{}}, s) : P.CubeState}

law merge_half_quarter_R:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(1n, 2n, False{}), C.Next{M.mv(1n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(1n, 1n, True{}), C.End{}}, s) : P.CubeState}

law cancel_F:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(2n, 1n, False{}), C.Next{M.mv(2n, 1n, True{}), C.End{}}}, s) == s : P.CubeState}

law cancel_half_F:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(2n, 2n, False{}), C.Next{M.mv(2n, 2n, False{}), C.End{}}}, s) == s : P.CubeState}

law cancel_four_F:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(2n, 1n, False{}), C.Next{M.mv(2n, 1n, False{}), C.Next{M.mv(2n, 1n, False{}), C.Next{M.mv(2n, 1n, False{}), C.End{}}}}}, s) == s : P.CubeState}

law merge_double_F:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(2n, 1n, False{}), C.Next{M.mv(2n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(2n, 2n, False{}), C.End{}}, s) : P.CubeState}

law merge_triple_F:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(2n, 1n, False{}), C.Next{M.mv(2n, 1n, False{}), C.Next{M.mv(2n, 1n, False{}), C.End{}}}}, s) == M.run(C.Next{M.mv(2n, 1n, True{}), C.End{}}, s) : P.CubeState}

law merge_half_quarter_F:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(2n, 2n, False{}), C.Next{M.mv(2n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(2n, 1n, True{}), C.End{}}, s) : P.CubeState}

law cancel_D:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(3n, 1n, False{}), C.Next{M.mv(3n, 1n, True{}), C.End{}}}, s) == s : P.CubeState}

law cancel_half_D:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(3n, 2n, False{}), C.Next{M.mv(3n, 2n, False{}), C.End{}}}, s) == s : P.CubeState}

law cancel_four_D:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(3n, 1n, False{}), C.Next{M.mv(3n, 1n, False{}), C.Next{M.mv(3n, 1n, False{}), C.Next{M.mv(3n, 1n, False{}), C.End{}}}}}, s) == s : P.CubeState}

law merge_double_D:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(3n, 1n, False{}), C.Next{M.mv(3n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(3n, 2n, False{}), C.End{}}, s) : P.CubeState}

law merge_triple_D:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(3n, 1n, False{}), C.Next{M.mv(3n, 1n, False{}), C.Next{M.mv(3n, 1n, False{}), C.End{}}}}, s) == M.run(C.Next{M.mv(3n, 1n, True{}), C.End{}}, s) : P.CubeState}

law merge_half_quarter_D:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(3n, 2n, False{}), C.Next{M.mv(3n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(3n, 1n, True{}), C.End{}}, s) : P.CubeState}

law cancel_L:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(4n, 1n, True{}), C.End{}}}, s) == s : P.CubeState}

law cancel_half_L:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(4n, 2n, False{}), C.Next{M.mv(4n, 2n, False{}), C.End{}}}, s) == s : P.CubeState}

law cancel_four_L:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(4n, 1n, False{}), C.End{}}}}}, s) == s : P.CubeState}

law merge_double_L:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(4n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(4n, 2n, False{}), C.End{}}, s) : P.CubeState}

law merge_triple_L:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(4n, 1n, False{}), C.End{}}}}, s) == M.run(C.Next{M.mv(4n, 1n, True{}), C.End{}}, s) : P.CubeState}

law merge_half_quarter_L:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(4n, 2n, False{}), C.Next{M.mv(4n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(4n, 1n, True{}), C.End{}}, s) : P.CubeState}

law cancel_B:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(5n, 1n, False{}), C.Next{M.mv(5n, 1n, True{}), C.End{}}}, s) == s : P.CubeState}

law cancel_half_B:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(5n, 2n, False{}), C.Next{M.mv(5n, 2n, False{}), C.End{}}}, s) == s : P.CubeState}

law cancel_four_B:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(5n, 1n, False{}), C.Next{M.mv(5n, 1n, False{}), C.Next{M.mv(5n, 1n, False{}), C.Next{M.mv(5n, 1n, False{}), C.End{}}}}}, s) == s : P.CubeState}

law merge_double_B:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(5n, 1n, False{}), C.Next{M.mv(5n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(5n, 2n, False{}), C.End{}}, s) : P.CubeState}

law merge_triple_B:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(5n, 1n, False{}), C.Next{M.mv(5n, 1n, False{}), C.Next{M.mv(5n, 1n, False{}), C.End{}}}}, s) == M.run(C.Next{M.mv(5n, 1n, True{}), C.End{}}, s) : P.CubeState}

law merge_half_quarter_B:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(5n, 2n, False{}), C.Next{M.mv(5n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(5n, 1n, True{}), C.End{}}, s) : P.CubeState}

law cancel_Uw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(6n, 1n, False{}), C.Next{M.mv(6n, 1n, True{}), C.End{}}}, s) == s : P.CubeState}

law cancel_half_Uw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(6n, 2n, False{}), C.Next{M.mv(6n, 2n, False{}), C.End{}}}, s) == s : P.CubeState}

law cancel_four_Uw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(6n, 1n, False{}), C.Next{M.mv(6n, 1n, False{}), C.Next{M.mv(6n, 1n, False{}), C.Next{M.mv(6n, 1n, False{}), C.End{}}}}}, s) == s : P.CubeState}

law merge_double_Uw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(6n, 1n, False{}), C.Next{M.mv(6n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(6n, 2n, False{}), C.End{}}, s) : P.CubeState}

law merge_triple_Uw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(6n, 1n, False{}), C.Next{M.mv(6n, 1n, False{}), C.Next{M.mv(6n, 1n, False{}), C.End{}}}}, s) == M.run(C.Next{M.mv(6n, 1n, True{}), C.End{}}, s) : P.CubeState}

law merge_half_quarter_Uw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(6n, 2n, False{}), C.Next{M.mv(6n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(6n, 1n, True{}), C.End{}}, s) : P.CubeState}

law cancel_Rw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(7n, 1n, False{}), C.Next{M.mv(7n, 1n, True{}), C.End{}}}, s) == s : P.CubeState}

law cancel_half_Rw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(7n, 2n, False{}), C.Next{M.mv(7n, 2n, False{}), C.End{}}}, s) == s : P.CubeState}

law cancel_four_Rw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(7n, 1n, False{}), C.Next{M.mv(7n, 1n, False{}), C.Next{M.mv(7n, 1n, False{}), C.Next{M.mv(7n, 1n, False{}), C.End{}}}}}, s) == s : P.CubeState}

law merge_double_Rw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(7n, 1n, False{}), C.Next{M.mv(7n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(7n, 2n, False{}), C.End{}}, s) : P.CubeState}

law merge_triple_Rw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(7n, 1n, False{}), C.Next{M.mv(7n, 1n, False{}), C.Next{M.mv(7n, 1n, False{}), C.End{}}}}, s) == M.run(C.Next{M.mv(7n, 1n, True{}), C.End{}}, s) : P.CubeState}

law merge_half_quarter_Rw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(7n, 2n, False{}), C.Next{M.mv(7n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(7n, 1n, True{}), C.End{}}, s) : P.CubeState}

law cancel_Fw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(8n, 1n, False{}), C.Next{M.mv(8n, 1n, True{}), C.End{}}}, s) == s : P.CubeState}

law cancel_half_Fw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(8n, 2n, False{}), C.Next{M.mv(8n, 2n, False{}), C.End{}}}, s) == s : P.CubeState}

law cancel_four_Fw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(8n, 1n, False{}), C.Next{M.mv(8n, 1n, False{}), C.Next{M.mv(8n, 1n, False{}), C.Next{M.mv(8n, 1n, False{}), C.End{}}}}}, s) == s : P.CubeState}

law merge_double_Fw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(8n, 1n, False{}), C.Next{M.mv(8n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(8n, 2n, False{}), C.End{}}, s) : P.CubeState}

law merge_triple_Fw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(8n, 1n, False{}), C.Next{M.mv(8n, 1n, False{}), C.Next{M.mv(8n, 1n, False{}), C.End{}}}}, s) == M.run(C.Next{M.mv(8n, 1n, True{}), C.End{}}, s) : P.CubeState}

law merge_half_quarter_Fw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(8n, 2n, False{}), C.Next{M.mv(8n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(8n, 1n, True{}), C.End{}}, s) : P.CubeState}

law cancel_Dw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(9n, 1n, False{}), C.Next{M.mv(9n, 1n, True{}), C.End{}}}, s) == s : P.CubeState}

law cancel_half_Dw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(9n, 2n, False{}), C.Next{M.mv(9n, 2n, False{}), C.End{}}}, s) == s : P.CubeState}

law cancel_four_Dw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(9n, 1n, False{}), C.Next{M.mv(9n, 1n, False{}), C.Next{M.mv(9n, 1n, False{}), C.Next{M.mv(9n, 1n, False{}), C.End{}}}}}, s) == s : P.CubeState}

law merge_double_Dw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(9n, 1n, False{}), C.Next{M.mv(9n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(9n, 2n, False{}), C.End{}}, s) : P.CubeState}

law merge_triple_Dw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(9n, 1n, False{}), C.Next{M.mv(9n, 1n, False{}), C.Next{M.mv(9n, 1n, False{}), C.End{}}}}, s) == M.run(C.Next{M.mv(9n, 1n, True{}), C.End{}}, s) : P.CubeState}

law merge_half_quarter_Dw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(9n, 2n, False{}), C.Next{M.mv(9n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(9n, 1n, True{}), C.End{}}, s) : P.CubeState}

law cancel_Lw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(10n, 1n, False{}), C.Next{M.mv(10n, 1n, True{}), C.End{}}}, s) == s : P.CubeState}

law cancel_half_Lw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(10n, 2n, False{}), C.Next{M.mv(10n, 2n, False{}), C.End{}}}, s) == s : P.CubeState}

law cancel_four_Lw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(10n, 1n, False{}), C.Next{M.mv(10n, 1n, False{}), C.Next{M.mv(10n, 1n, False{}), C.Next{M.mv(10n, 1n, False{}), C.End{}}}}}, s) == s : P.CubeState}

law merge_double_Lw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(10n, 1n, False{}), C.Next{M.mv(10n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(10n, 2n, False{}), C.End{}}, s) : P.CubeState}

law merge_triple_Lw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(10n, 1n, False{}), C.Next{M.mv(10n, 1n, False{}), C.Next{M.mv(10n, 1n, False{}), C.End{}}}}, s) == M.run(C.Next{M.mv(10n, 1n, True{}), C.End{}}, s) : P.CubeState}

law merge_half_quarter_Lw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(10n, 2n, False{}), C.Next{M.mv(10n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(10n, 1n, True{}), C.End{}}, s) : P.CubeState}

law cancel_Bw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(11n, 1n, False{}), C.Next{M.mv(11n, 1n, True{}), C.End{}}}, s) == s : P.CubeState}

law cancel_half_Bw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(11n, 2n, False{}), C.Next{M.mv(11n, 2n, False{}), C.End{}}}, s) == s : P.CubeState}

law cancel_four_Bw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(11n, 1n, False{}), C.Next{M.mv(11n, 1n, False{}), C.Next{M.mv(11n, 1n, False{}), C.Next{M.mv(11n, 1n, False{}), C.End{}}}}}, s) == s : P.CubeState}

law merge_double_Bw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(11n, 1n, False{}), C.Next{M.mv(11n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(11n, 2n, False{}), C.End{}}, s) : P.CubeState}

law merge_triple_Bw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(11n, 1n, False{}), C.Next{M.mv(11n, 1n, False{}), C.Next{M.mv(11n, 1n, False{}), C.End{}}}}, s) == M.run(C.Next{M.mv(11n, 1n, True{}), C.End{}}, s) : P.CubeState}

law merge_half_quarter_Bw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(11n, 2n, False{}), C.Next{M.mv(11n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(11n, 1n, True{}), C.End{}}, s) : P.CubeState}

law cancel_M:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(12n, 1n, False{}), C.Next{M.mv(12n, 1n, True{}), C.End{}}}, s) == s : P.CubeState}

law cancel_half_M:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(12n, 2n, False{}), C.Next{M.mv(12n, 2n, False{}), C.End{}}}, s) == s : P.CubeState}

law cancel_four_M:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(12n, 1n, False{}), C.Next{M.mv(12n, 1n, False{}), C.Next{M.mv(12n, 1n, False{}), C.Next{M.mv(12n, 1n, False{}), C.End{}}}}}, s) == s : P.CubeState}

law merge_double_M:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(12n, 1n, False{}), C.Next{M.mv(12n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(12n, 2n, False{}), C.End{}}, s) : P.CubeState}

law merge_triple_M:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(12n, 1n, False{}), C.Next{M.mv(12n, 1n, False{}), C.Next{M.mv(12n, 1n, False{}), C.End{}}}}, s) == M.run(C.Next{M.mv(12n, 1n, True{}), C.End{}}, s) : P.CubeState}

law merge_half_quarter_M:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(12n, 2n, False{}), C.Next{M.mv(12n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(12n, 1n, True{}), C.End{}}, s) : P.CubeState}

law cancel_E:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(13n, 1n, False{}), C.Next{M.mv(13n, 1n, True{}), C.End{}}}, s) == s : P.CubeState}

law cancel_half_E:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(13n, 2n, False{}), C.Next{M.mv(13n, 2n, False{}), C.End{}}}, s) == s : P.CubeState}

law cancel_four_E:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(13n, 1n, False{}), C.Next{M.mv(13n, 1n, False{}), C.Next{M.mv(13n, 1n, False{}), C.Next{M.mv(13n, 1n, False{}), C.End{}}}}}, s) == s : P.CubeState}

law merge_double_E:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(13n, 1n, False{}), C.Next{M.mv(13n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(13n, 2n, False{}), C.End{}}, s) : P.CubeState}

law merge_triple_E:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(13n, 1n, False{}), C.Next{M.mv(13n, 1n, False{}), C.Next{M.mv(13n, 1n, False{}), C.End{}}}}, s) == M.run(C.Next{M.mv(13n, 1n, True{}), C.End{}}, s) : P.CubeState}

law merge_half_quarter_E:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(13n, 2n, False{}), C.Next{M.mv(13n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(13n, 1n, True{}), C.End{}}, s) : P.CubeState}

law cancel_S:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(14n, 1n, False{}), C.Next{M.mv(14n, 1n, True{}), C.End{}}}, s) == s : P.CubeState}

law cancel_half_S:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(14n, 2n, False{}), C.Next{M.mv(14n, 2n, False{}), C.End{}}}, s) == s : P.CubeState}

law cancel_four_S:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(14n, 1n, False{}), C.Next{M.mv(14n, 1n, False{}), C.Next{M.mv(14n, 1n, False{}), C.Next{M.mv(14n, 1n, False{}), C.End{}}}}}, s) == s : P.CubeState}

law merge_double_S:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(14n, 1n, False{}), C.Next{M.mv(14n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(14n, 2n, False{}), C.End{}}, s) : P.CubeState}

law merge_triple_S:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(14n, 1n, False{}), C.Next{M.mv(14n, 1n, False{}), C.Next{M.mv(14n, 1n, False{}), C.End{}}}}, s) == M.run(C.Next{M.mv(14n, 1n, True{}), C.End{}}, s) : P.CubeState}

law merge_half_quarter_S:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(14n, 2n, False{}), C.Next{M.mv(14n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(14n, 1n, True{}), C.End{}}, s) : P.CubeState}

law cancel_x:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(15n, 1n, False{}), C.Next{M.mv(15n, 1n, True{}), C.End{}}}, s) == s : P.CubeState}

law cancel_half_x:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(15n, 2n, False{}), C.Next{M.mv(15n, 2n, False{}), C.End{}}}, s) == s : P.CubeState}

law cancel_four_x:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(15n, 1n, False{}), C.Next{M.mv(15n, 1n, False{}), C.Next{M.mv(15n, 1n, False{}), C.Next{M.mv(15n, 1n, False{}), C.End{}}}}}, s) == s : P.CubeState}

law merge_double_x:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(15n, 1n, False{}), C.Next{M.mv(15n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(15n, 2n, False{}), C.End{}}, s) : P.CubeState}

law merge_triple_x:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(15n, 1n, False{}), C.Next{M.mv(15n, 1n, False{}), C.Next{M.mv(15n, 1n, False{}), C.End{}}}}, s) == M.run(C.Next{M.mv(15n, 1n, True{}), C.End{}}, s) : P.CubeState}

law merge_half_quarter_x:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(15n, 2n, False{}), C.Next{M.mv(15n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(15n, 1n, True{}), C.End{}}, s) : P.CubeState}

law cancel_y:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(16n, 1n, False{}), C.Next{M.mv(16n, 1n, True{}), C.End{}}}, s) == s : P.CubeState}

law cancel_half_y:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(16n, 2n, False{}), C.Next{M.mv(16n, 2n, False{}), C.End{}}}, s) == s : P.CubeState}

law cancel_four_y:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(16n, 1n, False{}), C.Next{M.mv(16n, 1n, False{}), C.Next{M.mv(16n, 1n, False{}), C.Next{M.mv(16n, 1n, False{}), C.End{}}}}}, s) == s : P.CubeState}

law merge_double_y:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(16n, 1n, False{}), C.Next{M.mv(16n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(16n, 2n, False{}), C.End{}}, s) : P.CubeState}

law merge_triple_y:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(16n, 1n, False{}), C.Next{M.mv(16n, 1n, False{}), C.Next{M.mv(16n, 1n, False{}), C.End{}}}}, s) == M.run(C.Next{M.mv(16n, 1n, True{}), C.End{}}, s) : P.CubeState}

law merge_half_quarter_y:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(16n, 2n, False{}), C.Next{M.mv(16n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(16n, 1n, True{}), C.End{}}, s) : P.CubeState}

law cancel_z:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(17n, 1n, False{}), C.Next{M.mv(17n, 1n, True{}), C.End{}}}, s) == s : P.CubeState}

law cancel_half_z:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(17n, 2n, False{}), C.Next{M.mv(17n, 2n, False{}), C.End{}}}, s) == s : P.CubeState}

law cancel_four_z:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(17n, 1n, False{}), C.Next{M.mv(17n, 1n, False{}), C.Next{M.mv(17n, 1n, False{}), C.Next{M.mv(17n, 1n, False{}), C.End{}}}}}, s) == s : P.CubeState}

law merge_double_z:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(17n, 1n, False{}), C.Next{M.mv(17n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(17n, 2n, False{}), C.End{}}, s) : P.CubeState}

law merge_triple_z:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(17n, 1n, False{}), C.Next{M.mv(17n, 1n, False{}), C.Next{M.mv(17n, 1n, False{}), C.End{}}}}, s) == M.run(C.Next{M.mv(17n, 1n, True{}), C.End{}}, s) : P.CubeState}

law merge_half_quarter_z:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(17n, 2n, False{}), C.Next{M.mv(17n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(17n, 1n, True{}), C.End{}}, s) : P.CubeState}

law commute_R_L:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(4n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_R_Rw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(7n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(7n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_R_Lw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(10n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(10n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_R_M:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(12n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(12n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_R_x:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(15n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(15n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_L_Rw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(7n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(7n, 1n, False{}), C.Next{M.mv(4n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_L_Lw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(10n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(10n, 1n, False{}), C.Next{M.mv(4n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_L_M:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(12n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(12n, 1n, False{}), C.Next{M.mv(4n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_L_x:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(15n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(15n, 1n, False{}), C.Next{M.mv(4n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_Rw_Lw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(7n, 1n, False{}), C.Next{M.mv(10n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(10n, 1n, False{}), C.Next{M.mv(7n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_Rw_M:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(7n, 1n, False{}), C.Next{M.mv(12n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(12n, 1n, False{}), C.Next{M.mv(7n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_Rw_x:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(7n, 1n, False{}), C.Next{M.mv(15n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(15n, 1n, False{}), C.Next{M.mv(7n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_Lw_M:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(10n, 1n, False{}), C.Next{M.mv(12n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(12n, 1n, False{}), C.Next{M.mv(10n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_Lw_x:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(10n, 1n, False{}), C.Next{M.mv(15n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(15n, 1n, False{}), C.Next{M.mv(10n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_M_x:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(12n, 1n, False{}), C.Next{M.mv(15n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(15n, 1n, False{}), C.Next{M.mv(12n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_U_D:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(0n, 1n, False{}), C.Next{M.mv(3n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(3n, 1n, False{}), C.Next{M.mv(0n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_U_Uw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(0n, 1n, False{}), C.Next{M.mv(6n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(6n, 1n, False{}), C.Next{M.mv(0n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_U_Dw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(0n, 1n, False{}), C.Next{M.mv(9n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(9n, 1n, False{}), C.Next{M.mv(0n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_U_E:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(0n, 1n, False{}), C.Next{M.mv(13n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(13n, 1n, False{}), C.Next{M.mv(0n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_U_y:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(0n, 1n, False{}), C.Next{M.mv(16n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(16n, 1n, False{}), C.Next{M.mv(0n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_D_Uw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(3n, 1n, False{}), C.Next{M.mv(6n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(6n, 1n, False{}), C.Next{M.mv(3n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_D_Dw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(3n, 1n, False{}), C.Next{M.mv(9n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(9n, 1n, False{}), C.Next{M.mv(3n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_D_E:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(3n, 1n, False{}), C.Next{M.mv(13n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(13n, 1n, False{}), C.Next{M.mv(3n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_D_y:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(3n, 1n, False{}), C.Next{M.mv(16n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(16n, 1n, False{}), C.Next{M.mv(3n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_Uw_Dw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(6n, 1n, False{}), C.Next{M.mv(9n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(9n, 1n, False{}), C.Next{M.mv(6n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_Uw_E:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(6n, 1n, False{}), C.Next{M.mv(13n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(13n, 1n, False{}), C.Next{M.mv(6n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_Uw_y:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(6n, 1n, False{}), C.Next{M.mv(16n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(16n, 1n, False{}), C.Next{M.mv(6n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_Dw_E:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(9n, 1n, False{}), C.Next{M.mv(13n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(13n, 1n, False{}), C.Next{M.mv(9n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_Dw_y:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(9n, 1n, False{}), C.Next{M.mv(16n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(16n, 1n, False{}), C.Next{M.mv(9n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_E_y:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(13n, 1n, False{}), C.Next{M.mv(16n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(16n, 1n, False{}), C.Next{M.mv(13n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_F_B:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(2n, 1n, False{}), C.Next{M.mv(5n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(5n, 1n, False{}), C.Next{M.mv(2n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_F_Fw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(2n, 1n, False{}), C.Next{M.mv(8n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(8n, 1n, False{}), C.Next{M.mv(2n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_F_Bw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(2n, 1n, False{}), C.Next{M.mv(11n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(11n, 1n, False{}), C.Next{M.mv(2n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_F_S:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(2n, 1n, False{}), C.Next{M.mv(14n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(14n, 1n, False{}), C.Next{M.mv(2n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_F_z:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(2n, 1n, False{}), C.Next{M.mv(17n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(17n, 1n, False{}), C.Next{M.mv(2n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_B_Fw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(5n, 1n, False{}), C.Next{M.mv(8n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(8n, 1n, False{}), C.Next{M.mv(5n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_B_Bw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(5n, 1n, False{}), C.Next{M.mv(11n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(11n, 1n, False{}), C.Next{M.mv(5n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_B_S:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(5n, 1n, False{}), C.Next{M.mv(14n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(14n, 1n, False{}), C.Next{M.mv(5n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_B_z:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(5n, 1n, False{}), C.Next{M.mv(17n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(17n, 1n, False{}), C.Next{M.mv(5n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_Fw_Bw:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(8n, 1n, False{}), C.Next{M.mv(11n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(11n, 1n, False{}), C.Next{M.mv(8n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_Fw_S:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(8n, 1n, False{}), C.Next{M.mv(14n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(14n, 1n, False{}), C.Next{M.mv(8n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_Fw_z:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(8n, 1n, False{}), C.Next{M.mv(17n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(17n, 1n, False{}), C.Next{M.mv(8n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_Bw_S:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(11n, 1n, False{}), C.Next{M.mv(14n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(14n, 1n, False{}), C.Next{M.mv(11n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_Bw_z:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(11n, 1n, False{}), C.Next{M.mv(17n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(17n, 1n, False{}), C.Next{M.mv(11n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law commute_S_z:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(14n, 1n, False{}), C.Next{M.mv(17n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(17n, 1n, False{}), C.Next{M.mv(14n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law simplify_inverse_pair:
  {M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(1n, 1n, True{}), C.End{}}}) == C.End{} : C.Moves}

law simplify_inverse_pair_idempotent:
  {M.simplify_moves(M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(1n, 1n, True{}), C.End{}}})) == C.End{} : C.Moves}

law preserve_inverse_pair:
  for +s: P.CubeState
  {M.run(M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(1n, 1n, True{}), C.End{}}}), s) == M.run(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(1n, 1n, True{}), C.End{}}}, s) : P.CubeState}

law simplify_double_turn:
  {M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.End{}}}) == C.Next{M.mv(1n, 2n, False{}), C.End{}} : C.Moves}

law simplify_double_turn_idempotent:
  {M.simplify_moves(M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.End{}}})) == C.Next{M.mv(1n, 2n, False{}), C.End{}} : C.Moves}

law preserve_double_turn:
  for +s: P.CubeState
  {M.run(M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.End{}}}), s) == M.run(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law simplify_triple_turn:
  {M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.End{}}}}) == C.Next{M.mv(1n, 1n, True{}), C.End{}} : C.Moves}

law simplify_triple_turn_idempotent:
  {M.simplify_moves(M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.End{}}}})) == C.Next{M.mv(1n, 1n, True{}), C.End{}} : C.Moves}

law preserve_triple_turn:
  for +s: P.CubeState
  {M.run(M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.End{}}}}), s) == M.run(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.End{}}}}, s) : P.CubeState}

law simplify_opposite_sandwich:
  {M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(1n, 1n, True{}), C.End{}}}}) == C.Next{M.mv(4n, 1n, False{}), C.End{}} : C.Moves}

law simplify_opposite_sandwich_idempotent:
  {M.simplify_moves(M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(1n, 1n, True{}), C.End{}}}})) == C.Next{M.mv(4n, 1n, False{}), C.End{}} : C.Moves}

law preserve_opposite_sandwich:
  for +s: P.CubeState
  {M.run(M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(1n, 1n, True{}), C.End{}}}}), s) == M.run(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(1n, 1n, True{}), C.End{}}}}, s) : P.CubeState}

law simplify_nested_cancel:
  {M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(0n, 1n, False{}), C.Next{M.mv(0n, 1n, True{}), C.Next{M.mv(1n, 1n, True{}), C.End{}}}}}) == C.End{} : C.Moves}

law simplify_nested_cancel_idempotent:
  {M.simplify_moves(M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(0n, 1n, False{}), C.Next{M.mv(0n, 1n, True{}), C.Next{M.mv(1n, 1n, True{}), C.End{}}}}})) == C.End{} : C.Moves}

law preserve_nested_cancel:
  for +s: P.CubeState
  {M.run(M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(0n, 1n, False{}), C.Next{M.mv(0n, 1n, True{}), C.Next{M.mv(1n, 1n, True{}), C.End{}}}}}), s) == M.run(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(0n, 1n, False{}), C.Next{M.mv(0n, 1n, True{}), C.Next{M.mv(1n, 1n, True{}), C.End{}}}}}, s) : P.CubeState}

law simplify_opposite_nested_cancel:
  {M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(1n, 1n, True{}), C.Next{M.mv(4n, 1n, True{}), C.End{}}}}}) == C.End{} : C.Moves}

law simplify_opposite_nested_cancel_idempotent:
  {M.simplify_moves(M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(1n, 1n, True{}), C.Next{M.mv(4n, 1n, True{}), C.End{}}}}})) == C.End{} : C.Moves}

law preserve_opposite_nested_cancel:
  for +s: P.CubeState
  {M.run(M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(1n, 1n, True{}), C.Next{M.mv(4n, 1n, True{}), C.End{}}}}}), s) == M.run(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(1n, 1n, True{}), C.Next{M.mv(4n, 1n, True{}), C.End{}}}}}, s) : P.CubeState}

law simplify_slice_sandwich:
  {M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(12n, 1n, False{}), C.Next{M.mv(1n, 1n, True{}), C.End{}}}}) == C.Next{M.mv(12n, 1n, False{}), C.End{}} : C.Moves}

law simplify_slice_sandwich_idempotent:
  {M.simplify_moves(M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(12n, 1n, False{}), C.Next{M.mv(1n, 1n, True{}), C.End{}}}})) == C.Next{M.mv(12n, 1n, False{}), C.End{}} : C.Moves}

law preserve_slice_sandwich:
  for +s: P.CubeState
  {M.run(M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(12n, 1n, False{}), C.Next{M.mv(1n, 1n, True{}), C.End{}}}}), s) == M.run(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(12n, 1n, False{}), C.Next{M.mv(1n, 1n, True{}), C.End{}}}}, s) : P.CubeState}

law simplify_rotation_sandwich:
  {M.simplify_moves(C.Next{M.mv(15n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(15n, 1n, True{}), C.End{}}}}) == C.Next{M.mv(1n, 1n, False{}), C.End{}} : C.Moves}

law simplify_rotation_sandwich_idempotent:
  {M.simplify_moves(M.simplify_moves(C.Next{M.mv(15n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(15n, 1n, True{}), C.End{}}}})) == C.Next{M.mv(1n, 1n, False{}), C.End{}} : C.Moves}

law preserve_rotation_sandwich:
  for +s: P.CubeState
  {M.run(M.simplify_moves(C.Next{M.mv(15n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(15n, 1n, True{}), C.End{}}}}), s) == M.run(C.Next{M.mv(15n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(15n, 1n, True{}), C.End{}}}}, s) : P.CubeState}

law simplify_cross_axis_kept:
  {M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(0n, 1n, False{}), C.Next{M.mv(1n, 1n, True{}), C.End{}}}}) == C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(0n, 1n, False{}), C.Next{M.mv(1n, 1n, True{}), C.End{}}}} : C.Moves}

law simplify_cross_axis_kept_idempotent:
  {M.simplify_moves(M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(0n, 1n, False{}), C.Next{M.mv(1n, 1n, True{}), C.End{}}}})) == C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(0n, 1n, False{}), C.Next{M.mv(1n, 1n, True{}), C.End{}}}} : C.Moves}

law preserve_cross_axis_kept:
  for +s: P.CubeState
  {M.run(M.simplify_moves(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(0n, 1n, False{}), C.Next{M.mv(1n, 1n, True{}), C.End{}}}}), s) == M.run(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(0n, 1n, False{}), C.Next{M.mv(1n, 1n, True{}), C.End{}}}}, s) : P.CubeState}

law simplify_mixed_run:
  {M.simplify_moves(C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(15n, 1n, False{}), C.Next{M.mv(4n, 1n, True{}), C.Next{M.mv(1n, 1n, False{}), C.End{}}}}}) == C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(15n, 1n, False{}), C.End{}}} : C.Moves}

law simplify_mixed_run_idempotent:
  {M.simplify_moves(M.simplify_moves(C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(15n, 1n, False{}), C.Next{M.mv(4n, 1n, True{}), C.Next{M.mv(1n, 1n, False{}), C.End{}}}}})) == C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(15n, 1n, False{}), C.End{}}} : C.Moves}

law preserve_mixed_run:
  for +s: P.CubeState
  {M.run(M.simplify_moves(C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(15n, 1n, False{}), C.Next{M.mv(4n, 1n, True{}), C.Next{M.mv(1n, 1n, False{}), C.End{}}}}}), s) == M.run(C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(15n, 1n, False{}), C.Next{M.mv(4n, 1n, True{}), C.Next{M.mv(1n, 1n, False{}), C.End{}}}}}, s) : P.CubeState}

law opposite_RL:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(1n, 1n, False{}), C.Next{M.mv(4n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(4n, 1n, False{}), C.Next{M.mv(1n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law opposite_UD:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(0n, 1n, False{}), C.Next{M.mv(3n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(3n, 1n, False{}), C.Next{M.mv(0n, 1n, False{}), C.End{}}}, s) : P.CubeState}

law opposite_FB:
  for +s: P.CubeState
  {M.run(C.Next{M.mv(2n, 1n, False{}), C.Next{M.mv(5n, 1n, False{}), C.End{}}}, s) == M.run(C.Next{M.mv(5n, 1n, False{}), C.Next{M.mv(2n, 1n, False{}), C.End{}}}, s) : P.CubeState}

import Base
import ./core.bend as C
import ./LAWS.bend as L
import ./BOUNDS-PROOF.bend as BP
import ./REFERENCE-PROOF.bend as RP
import ./INVERSION-PROOF.bend as IP

def L.inverse_move_involution(m):
  match m:
    case C.Primitive{family, amount, False{}}: {==}
    case C.Primitive{family, amount, True{}}: {==}

def L.private_symbol_fixture(): {==}
def L.half_turn_fixture(): {==}

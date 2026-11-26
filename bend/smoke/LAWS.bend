import Base
import ./smoke.bend as C

law inverse:
  for +s: C.Slots
  {C.backward(C.forward(s)) == s : C.Slots}

law expected_turn:
  {C.forward(C.Slots{0, 1, 2, 3}) == C.Slots{3, 0, 1, 2} : C.Slots}

import Base
import ./puzzle.bend as P
import ./slots.bend as S

law m0_inverse:
  for +s: P.CubeState
  {P.m0_inverse(P.m0(s)) == s : P.CubeState}

law m0_reverse_inverse:
  for +s: P.CubeState
  {P.m0(P.m0_inverse(s)) == s : P.CubeState}

law m0_four:
  for +s: P.CubeState
  {P.m0(P.m0(P.m0(P.m0(s)))) == s : P.CubeState}

law m1_inverse:
  for +s: P.CubeState
  {P.m1_inverse(P.m1(s)) == s : P.CubeState}

law m1_reverse_inverse:
  for +s: P.CubeState
  {P.m1(P.m1_inverse(s)) == s : P.CubeState}

law m1_four:
  for +s: P.CubeState
  {P.m1(P.m1(P.m1(P.m1(s)))) == s : P.CubeState}

law m2_inverse:
  for +s: P.CubeState
  {P.m2_inverse(P.m2(s)) == s : P.CubeState}

law m2_reverse_inverse:
  for +s: P.CubeState
  {P.m2(P.m2_inverse(s)) == s : P.CubeState}

law m2_four:
  for +s: P.CubeState
  {P.m2(P.m2(P.m2(P.m2(s)))) == s : P.CubeState}

law m3_inverse:
  for +s: P.CubeState
  {P.m3_inverse(P.m3(s)) == s : P.CubeState}

law m3_reverse_inverse:
  for +s: P.CubeState
  {P.m3(P.m3_inverse(s)) == s : P.CubeState}

law m3_four:
  for +s: P.CubeState
  {P.m3(P.m3(P.m3(P.m3(s)))) == s : P.CubeState}

law m4_inverse:
  for +s: P.CubeState
  {P.m4_inverse(P.m4(s)) == s : P.CubeState}

law m4_reverse_inverse:
  for +s: P.CubeState
  {P.m4(P.m4_inverse(s)) == s : P.CubeState}

law m4_four:
  for +s: P.CubeState
  {P.m4(P.m4(P.m4(P.m4(s)))) == s : P.CubeState}

law m5_inverse:
  for +s: P.CubeState
  {P.m5_inverse(P.m5(s)) == s : P.CubeState}

law m5_reverse_inverse:
  for +s: P.CubeState
  {P.m5(P.m5_inverse(s)) == s : P.CubeState}

law m5_four:
  for +s: P.CubeState
  {P.m5(P.m5(P.m5(P.m5(s)))) == s : P.CubeState}

law m6_inverse:
  for +s: P.CubeState
  {P.m6_inverse(P.m6(s)) == s : P.CubeState}

law m6_reverse_inverse:
  for +s: P.CubeState
  {P.m6(P.m6_inverse(s)) == s : P.CubeState}

law m6_four:
  for +s: P.CubeState
  {P.m6(P.m6(P.m6(P.m6(s)))) == s : P.CubeState}

law m7_inverse:
  for +s: P.CubeState
  {P.m7_inverse(P.m7(s)) == s : P.CubeState}

law m7_reverse_inverse:
  for +s: P.CubeState
  {P.m7(P.m7_inverse(s)) == s : P.CubeState}

law m7_four:
  for +s: P.CubeState
  {P.m7(P.m7(P.m7(P.m7(s)))) == s : P.CubeState}

law m8_inverse:
  for +s: P.CubeState
  {P.m8_inverse(P.m8(s)) == s : P.CubeState}

law m8_reverse_inverse:
  for +s: P.CubeState
  {P.m8(P.m8_inverse(s)) == s : P.CubeState}

law m8_four:
  for +s: P.CubeState
  {P.m8(P.m8(P.m8(P.m8(s)))) == s : P.CubeState}

law m9_inverse:
  for +s: P.CubeState
  {P.m9_inverse(P.m9(s)) == s : P.CubeState}

law m9_reverse_inverse:
  for +s: P.CubeState
  {P.m9(P.m9_inverse(s)) == s : P.CubeState}

law m9_four:
  for +s: P.CubeState
  {P.m9(P.m9(P.m9(P.m9(s)))) == s : P.CubeState}

law m10_inverse:
  for +s: P.CubeState
  {P.m10_inverse(P.m10(s)) == s : P.CubeState}

law m10_reverse_inverse:
  for +s: P.CubeState
  {P.m10(P.m10_inverse(s)) == s : P.CubeState}

law m10_four:
  for +s: P.CubeState
  {P.m10(P.m10(P.m10(P.m10(s)))) == s : P.CubeState}

law m11_inverse:
  for +s: P.CubeState
  {P.m11_inverse(P.m11(s)) == s : P.CubeState}

law m11_reverse_inverse:
  for +s: P.CubeState
  {P.m11(P.m11_inverse(s)) == s : P.CubeState}

law m11_four:
  for +s: P.CubeState
  {P.m11(P.m11(P.m11(P.m11(s)))) == s : P.CubeState}

law m12_inverse:
  for +s: P.CubeState
  {P.m12_inverse(P.m12(s)) == s : P.CubeState}

law m12_reverse_inverse:
  for +s: P.CubeState
  {P.m12(P.m12_inverse(s)) == s : P.CubeState}

law m12_four:
  for +s: P.CubeState
  {P.m12(P.m12(P.m12(P.m12(s)))) == s : P.CubeState}

law m13_inverse:
  for +s: P.CubeState
  {P.m13_inverse(P.m13(s)) == s : P.CubeState}

law m13_reverse_inverse:
  for +s: P.CubeState
  {P.m13(P.m13_inverse(s)) == s : P.CubeState}

law m13_four:
  for +s: P.CubeState
  {P.m13(P.m13(P.m13(P.m13(s)))) == s : P.CubeState}

law m14_inverse:
  for +s: P.CubeState
  {P.m14_inverse(P.m14(s)) == s : P.CubeState}

law m14_reverse_inverse:
  for +s: P.CubeState
  {P.m14(P.m14_inverse(s)) == s : P.CubeState}

law m14_four:
  for +s: P.CubeState
  {P.m14(P.m14(P.m14(P.m14(s)))) == s : P.CubeState}

law m15_inverse:
  for +s: P.CubeState
  {P.m15_inverse(P.m15(s)) == s : P.CubeState}

law m15_reverse_inverse:
  for +s: P.CubeState
  {P.m15(P.m15_inverse(s)) == s : P.CubeState}

law m15_four:
  for +s: P.CubeState
  {P.m15(P.m15(P.m15(P.m15(s)))) == s : P.CubeState}

law m16_inverse:
  for +s: P.CubeState
  {P.m16_inverse(P.m16(s)) == s : P.CubeState}

law m16_reverse_inverse:
  for +s: P.CubeState
  {P.m16(P.m16_inverse(s)) == s : P.CubeState}

law m16_four:
  for +s: P.CubeState
  {P.m16(P.m16(P.m16(P.m16(s)))) == s : P.CubeState}

law m17_inverse:
  for +s: P.CubeState
  {P.m17_inverse(P.m17(s)) == s : P.CubeState}

law m17_reverse_inverse:
  for +s: P.CubeState
  {P.m17(P.m17_inverse(s)) == s : P.CubeState}

law m17_four:
  for +s: P.CubeState
  {P.m17(P.m17(P.m17(P.m17(s)))) == s : P.CubeState}

law commutator_state:
  {P.m0_inverse(P.m1_inverse(P.m0(P.m1(P.solved())))) == P.CubeState{17, 18, 16, 9, 10, 8, 4, 5, 6, 12, 13, 14, 1, 2, 0, 20, 21, 22, 24, 25, 26, 28, 29, 30, 0, 1, 32, 33, 4, 5, 12, 13, 16, 17, 20, 21, 24, 25, 28, 29, 8, 9, 36, 37, 40, 41, 44, 45, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23} : P.CubeState}

law analysis_solved:
  {P.analyze(P.solved()) == P.Analysis{S.Orbit{S.NoCycles{}, S.NoEffects{}, S.NoEffects{}}, S.Orbit{S.NoCycles{}, S.NoEffects{}, S.NoEffects{}}, S.Orbit{S.NoCycles{}, S.NoEffects{}, S.NoEffects{}}} : P.Analysis}

law analysis_fourth_power:
  {P.analyze(P.m0(P.m0(P.m0(P.m0(P.solved()))))) == P.Analysis{S.Orbit{S.NoCycles{}, S.NoEffects{}, S.NoEffects{}}, S.Orbit{S.NoCycles{}, S.NoEffects{}, S.NoEffects{}}, S.Orbit{S.NoCycles{}, S.NoEffects{}, S.NoEffects{}}} : P.Analysis}

law analysis_u_turn_corner_cycle:
  {P.corner_cycles(P.analyze(P.m0(P.solved()))) == S.Cycles{S.Nats{0n, S.Nats{3n, S.Nats{2n, S.Nats{1n, S.NoNats{}}}}}, S.NoCycles{}} : S.Cycles}

law analysis_u_turn_center_twist:
  {P.center_changes(P.analyze(P.m0(P.solved()))) == S.Effects{S.Effect{0n, 0n, False{}, 1n}, S.NoEffects{}} : S.Effects}

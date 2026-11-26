import Base
import ../sequence/core.bend as C
import ./slots.bend as S

type CubeState is Data:
  CubeState{c0s0: U32, c0s1: U32, c0s2: U32, c1s0: U32, c1s1: U32, c1s2: U32, c2s0: U32, c2s1: U32, c2s2: U32, c3s0: U32, c3s1: U32, c3s2: U32, c4s0: U32, c4s1: U32, c4s2: U32, c5s0: U32, c5s1: U32, c5s2: U32, c6s0: U32, c6s1: U32, c6s2: U32, c7s0: U32, c7s1: U32, c7s2: U32, e0s0: U32, e0s1: U32, e1s0: U32, e1s1: U32, e2s0: U32, e2s1: U32, e3s0: U32, e3s1: U32, e4s0: U32, e4s1: U32, e5s0: U32, e5s1: U32, e6s0: U32, e6s1: U32, e7s0: U32, e7s1: U32, e8s0: U32, e8s1: U32, e9s0: U32, e9s1: U32, e10s0: U32, e10s1: U32, e11s0: U32, e11s1: U32, m0s0: U32, m0s1: U32, m0s2: U32, m0s3: U32, m1s0: U32, m1s1: U32, m1s2: U32, m1s3: U32, m2s0: U32, m2s1: U32, m2s2: U32, m2s3: U32, m3s0: U32, m3s1: U32, m3s2: U32, m3s3: U32, m4s0: U32, m4s1: U32, m4s2: U32, m4s3: U32, m5s0: U32, m5s1: U32, m5s2: U32, m5s3: U32}

def solved() -> CubeState:
  CubeState{0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14, 16, 17, 18, 20, 21, 22, 24, 25, 26, 28, 29, 30, 0, 1, 4, 5, 8, 9, 12, 13, 16, 17, 20, 21, 24, 25, 28, 29, 32, 33, 36, 37, 40, 41, 44, 45, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23}

def zero_mark(t: U32) -> Bool:
  U32.is_zero(U32.and(t, 3))

def piece_of(t: U32) -> Nat:
  U32.to_nat(U32.shrn(t, 2n))

def pick(z: Bool, n: Nat, rest: Nat) -> Nat:
  match z:
    case True{}: n
    case False{}: rest

def slot2(+a: U32, +b: U32) -> S.Slot:
  S.Slot{piece_of(a), pick(zero_mark(a), 0n, 1n)}

def slot3(+a: U32, +b: U32, +c: U32) -> S.Slot:
  S.Slot{piece_of(a), pick(zero_mark(a), 0n, pick(zero_mark(b), 1n, 2n))}

def slot4(+a: U32, +b: U32, +c: U32, +d: U32) -> S.Slot:
  S.Slot{piece_of(a), pick(zero_mark(a), 0n, pick(zero_mark(b), 1n, pick(zero_mark(c), 2n, 3n)))}

def corner_slots(s: CubeState) -> S.Slots:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      S.Slots{slot3(c0s0, c0s1, c0s2), S.Slots{slot3(c1s0, c1s1, c1s2), S.Slots{slot3(c2s0, c2s1, c2s2), S.Slots{slot3(c3s0, c3s1, c3s2), S.Slots{slot3(c4s0, c4s1, c4s2), S.Slots{slot3(c5s0, c5s1, c5s2), S.Slots{slot3(c6s0, c6s1, c6s2), S.Slots{slot3(c7s0, c7s1, c7s2), S.NoSlots{}}}}}}}}}

def edge_slots(s: CubeState) -> S.Slots:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      S.Slots{slot2(e0s0, e0s1), S.Slots{slot2(e1s0, e1s1), S.Slots{slot2(e2s0, e2s1), S.Slots{slot2(e3s0, e3s1), S.Slots{slot2(e4s0, e4s1), S.Slots{slot2(e5s0, e5s1), S.Slots{slot2(e6s0, e6s1), S.Slots{slot2(e7s0, e7s1), S.Slots{slot2(e8s0, e8s1), S.Slots{slot2(e9s0, e9s1), S.Slots{slot2(e10s0, e10s1), S.Slots{slot2(e11s0, e11s1), S.NoSlots{}}}}}}}}}}}}}

def center_slots(s: CubeState) -> S.Slots:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      S.Slots{slot4(m0s0, m0s1, m0s2, m0s3), S.Slots{slot4(m1s0, m1s1, m1s2, m1s3), S.Slots{slot4(m2s0, m2s1, m2s2, m2s3), S.Slots{slot4(m3s0, m3s1, m3s2, m3s3), S.Slots{slot4(m4s0, m4s1, m4s2, m4s3), S.Slots{slot4(m5s0, m5s1, m5s2, m5s3), S.NoSlots{}}}}}}}

type Analysis is Data:
  Analysis{corners: S.Orbit, edges: S.Orbit, centers: S.Orbit}

def analyze(+s: CubeState) -> Analysis:
  Analysis{S.analyze_orbit(corner_slots(s)), S.analyze_orbit(edge_slots(s)), S.analyze_orbit(center_slots(s))}

def corner_cycles(a: Analysis) -> S.Cycles:
  match a:
    case Analysis{corners, edges, centers}:
      match corners:
        case S.Orbit{cycles, effects, changes}: cycles

def center_changes(a: Analysis) -> S.Effects:
  match a:
    case Analysis{corners, edges, centers}:
      match centers:
        case S.Orbit{cycles, effects, changes}: changes

def m0(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c0s0, c0s1, c0s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e0s0, e0s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s3, m0s0, m0s1, m0s2, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}

def m0_inverse(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c3s0, c3s1, c3s2, c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e3s0, e3s1, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s1, m0s2, m0s3, m0s0, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}

def m1(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c4s1, c4s2, c4s0, c0s2, c0s0, c0s1, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c7s2, c7s0, c7s1, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c1s1, c1s2, c1s0, e0s0, e0s1, e8s0, e8s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e10s0, e10s1, e6s0, e6s1, e7s0, e7s1, e5s0, e5s1, e9s0, e9s1, e1s0, e1s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s3, m3s0, m3s1, m3s2, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}

def m1_inverse(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c1s1, c1s2, c1s0, c7s2, c7s0, c7s1, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c0s2, c0s0, c0s1, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c4s1, c4s2, c4s0, e0s0, e0s1, e10s0, e10s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e8s0, e8s1, e6s0, e6s1, e7s0, e7s1, e1s0, e1s1, e9s0, e9s1, e5s0, e5s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s1, m3s2, m3s3, m3s0, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}

def m2(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c3s2, c3s0, c3s1, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c5s1, c5s2, c5s0, c0s1, c0s2, c0s0, c4s2, c4s0, c4s1, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e9s1, e9s0, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e8s1, e8s0, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e0s1, e0s0, e4s1, e4s0, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s3, m2s0, m2s1, m2s2, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}

def m2_inverse(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c4s2, c4s0, c4s1, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c0s1, c0s2, c0s0, c5s1, c5s2, c5s0, c3s2, c3s0, c3s1, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e8s1, e8s0, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e9s1, e9s0, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e4s1, e4s0, e0s1, e0s0, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s1, m2s2, m2s3, m2s0, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}

def m3(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, c4s0, c4s1, c4s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e7s0, e7s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s3, m5s0, m5s1, m5s2}

def m3_inverse(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c7s0, c7s1, c7s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e4s0, e4s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s1, m5s2, m5s3, m5s0}

def m4(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c6s1, c6s2, c6s0, c2s2, c2s0, c2s1, c4s0, c4s1, c4s2, c3s1, c3s2, c3s0, c5s2, c5s0, c5s1, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e11s0, e11s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e9s0, e9s1, e8s0, e8s1, e3s0, e3s1, e10s0, e10s1, e7s0, e7s1, m0s0, m0s1, m0s2, m0s3, m1s3, m1s0, m1s1, m1s2, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}

def m4_inverse(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c3s1, c3s2, c3s0, c5s2, c5s0, c5s1, c4s0, c4s1, c4s2, c6s1, c6s2, c6s0, c2s2, c2s0, c2s1, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e9s0, e9s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e11s0, e11s1, e8s0, e8s1, e7s0, e7s1, e10s0, e10s1, e3s0, e3s1, m0s0, m0s1, m0s2, m0s3, m1s1, m1s2, m1s3, m1s0, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}

def m5(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c0s0, c0s1, c0s2, c7s1, c7s2, c7s0, c1s2, c1s0, c1s1, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c2s1, c2s2, c2s0, c6s2, c6s0, c6s1, e0s0, e0s1, e1s0, e1s1, e10s1, e10s0, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e11s1, e11s0, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e6s1, e6s0, e2s1, e2s0, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s3, m4s0, m4s1, m4s2, m5s0, m5s1, m5s2, m5s3}

def m5_inverse(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c0s0, c0s1, c0s2, c2s1, c2s2, c2s0, c6s2, c6s0, c6s1, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c7s1, c7s2, c7s0, c1s2, c1s0, c1s1, e0s0, e0s1, e1s0, e1s1, e11s1, e11s0, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e10s1, e10s0, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e2s1, e2s0, e6s1, e6s0, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s1, m4s2, m4s3, m4s0, m5s0, m5s1, m5s2, m5s3}

def m6(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c0s0, c0s1, c0s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e0s0, e0s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e10s1, e10s0, e8s1, e8s0, e11s1, e11s0, e9s1, e9s0, m0s3, m0s0, m0s1, m0s2, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m1s0, m1s1, m1s2, m1s3, m5s0, m5s1, m5s2, m5s3}

def m6_inverse(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c3s0, c3s1, c3s2, c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e3s0, e3s1, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e9s1, e9s0, e11s1, e11s0, e8s1, e8s0, e10s1, e10s0, m0s1, m0s2, m0s3, m0s0, m4s0, m4s1, m4s2, m4s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m5s0, m5s1, m5s2, m5s3}

def m7(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c4s1, c4s2, c4s0, c0s2, c0s0, c0s1, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c7s2, c7s0, c7s1, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c1s1, c1s2, c1s0, e4s1, e4s0, e8s0, e8s1, e0s1, e0s0, e3s0, e3s1, e6s1, e6s0, e10s0, e10s1, e2s1, e2s0, e7s0, e7s1, e5s0, e5s1, e9s0, e9s1, e1s0, e1s1, e11s0, e11s1, m2s0, m2s1, m2s2, m2s3, m1s0, m1s1, m1s2, m1s3, m5s0, m5s1, m5s2, m5s3, m3s3, m3s0, m3s1, m3s2, m0s2, m0s3, m0s0, m0s1, m4s2, m4s3, m4s0, m4s1}

def m7_inverse(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c1s1, c1s2, c1s0, c7s2, c7s0, c7s1, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c0s2, c0s0, c0s1, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c4s1, c4s2, c4s0, e2s1, e2s0, e10s0, e10s1, e6s1, e6s0, e3s0, e3s1, e0s1, e0s0, e8s0, e8s1, e4s1, e4s0, e7s0, e7s1, e1s0, e1s1, e9s0, e9s1, e5s0, e5s1, e11s0, e11s1, m4s2, m4s3, m4s0, m4s1, m1s0, m1s1, m1s2, m1s3, m0s0, m0s1, m0s2, m0s3, m3s1, m3s2, m3s3, m3s0, m5s2, m5s3, m5s0, m5s1, m2s0, m2s1, m2s2, m2s3}

def m8(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c3s2, c3s0, c3s1, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c5s1, c5s2, c5s0, c0s1, c0s2, c0s0, c4s2, c4s0, c4s1, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e9s1, e9s0, e3s1, e3s0, e2s0, e2s1, e7s1, e7s0, e8s1, e8s0, e1s1, e1s0, e6s0, e6s1, e5s1, e5s0, e0s1, e0s0, e4s1, e4s0, e10s0, e10s1, e11s0, e11s1, m1s3, m1s0, m1s1, m1s2, m5s3, m5s0, m5s1, m5s2, m2s3, m2s0, m2s1, m2s2, m0s3, m0s0, m0s1, m0s2, m4s0, m4s1, m4s2, m4s3, m3s3, m3s0, m3s1, m3s2}

def m8_inverse(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c4s2, c4s0, c4s1, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c0s1, c0s2, c0s0, c5s1, c5s2, c5s0, c3s2, c3s0, c3s1, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e8s1, e8s0, e5s1, e5s0, e2s0, e2s1, e1s1, e1s0, e9s1, e9s0, e7s1, e7s0, e6s0, e6s1, e3s1, e3s0, e4s1, e4s0, e0s1, e0s0, e10s0, e10s1, e11s0, e11s1, m3s1, m3s2, m3s3, m3s0, m0s1, m0s2, m0s3, m0s0, m2s1, m2s2, m2s3, m2s0, m5s1, m5s2, m5s3, m5s0, m4s0, m4s1, m4s2, m4s3, m1s1, m1s2, m1s3, m1s0}

def m9(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, c4s0, c4s1, c4s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e7s0, e7s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e9s1, e9s0, e11s1, e11s0, e8s1, e8s0, e10s1, e10s0, m0s0, m0s1, m0s2, m0s3, m4s0, m4s1, m4s2, m4s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m5s3, m5s0, m5s1, m5s2}

def m9_inverse(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c7s0, c7s1, c7s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e4s0, e4s1, e10s1, e10s0, e8s1, e8s0, e11s1, e11s0, e9s1, e9s0, m0s0, m0s1, m0s2, m0s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m1s0, m1s1, m1s2, m1s3, m5s1, m5s2, m5s3, m5s0}

def m10(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c6s1, c6s2, c6s0, c2s2, c2s0, c2s1, c4s0, c4s1, c4s2, c3s1, c3s2, c3s0, c5s2, c5s0, c5s1, c7s0, c7s1, c7s2, e2s1, e2s0, e1s0, e1s1, e6s1, e6s0, e11s0, e11s1, e0s1, e0s0, e5s0, e5s1, e4s1, e4s0, e9s0, e9s1, e8s0, e8s1, e3s0, e3s1, e10s0, e10s1, e7s0, e7s1, m4s2, m4s3, m4s0, m4s1, m1s3, m1s0, m1s1, m1s2, m0s0, m0s1, m0s2, m0s3, m3s0, m3s1, m3s2, m3s3, m5s2, m5s3, m5s0, m5s1, m2s0, m2s1, m2s2, m2s3}

def m10_inverse(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c3s1, c3s2, c3s0, c5s2, c5s0, c5s1, c4s0, c4s1, c4s2, c6s1, c6s2, c6s0, c2s2, c2s0, c2s1, c7s0, c7s1, c7s2, e4s1, e4s0, e1s0, e1s1, e0s1, e0s0, e9s0, e9s1, e6s1, e6s0, e5s0, e5s1, e2s1, e2s0, e11s0, e11s1, e8s0, e8s1, e7s0, e7s1, e10s0, e10s1, e3s0, e3s1, m2s0, m2s1, m2s2, m2s3, m1s1, m1s2, m1s3, m1s0, m5s0, m5s1, m5s2, m5s3, m3s0, m3s1, m3s2, m3s3, m0s2, m0s3, m0s0, m0s1, m4s2, m4s3, m4s0, m4s1}

def m11(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c0s0, c0s1, c0s2, c7s1, c7s2, c7s0, c1s2, c1s0, c1s1, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c2s1, c2s2, c2s0, c6s2, c6s0, c6s1, e0s0, e0s1, e5s1, e5s0, e10s1, e10s0, e1s1, e1s0, e4s0, e4s1, e7s1, e7s0, e11s1, e11s0, e3s1, e3s0, e8s0, e8s1, e9s0, e9s1, e6s1, e6s0, e2s1, e2s0, m3s1, m3s2, m3s3, m3s0, m0s1, m0s2, m0s3, m0s0, m2s0, m2s1, m2s2, m2s3, m5s1, m5s2, m5s3, m5s0, m4s3, m4s0, m4s1, m4s2, m1s1, m1s2, m1s3, m1s0}

def m11_inverse(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c0s0, c0s1, c0s2, c2s1, c2s2, c2s0, c6s2, c6s0, c6s1, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c7s1, c7s2, c7s0, c1s2, c1s0, c1s1, e0s0, e0s1, e3s1, e3s0, e11s1, e11s0, e7s1, e7s0, e4s0, e4s1, e1s1, e1s0, e10s1, e10s0, e5s1, e5s0, e8s0, e8s1, e9s0, e9s1, e2s1, e2s0, e6s1, e6s0, m1s3, m1s0, m1s1, m1s2, m5s3, m5s0, m5s1, m5s2, m2s0, m2s1, m2s2, m2s3, m0s3, m0s0, m0s1, m0s2, m4s1, m4s2, m4s3, m4s0, m3s3, m3s0, m3s1, m3s2}

def m12(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e2s1, e2s0, e1s0, e1s1, e6s1, e6s0, e3s0, e3s1, e0s1, e0s0, e5s0, e5s1, e4s1, e4s0, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m4s2, m4s3, m4s0, m4s1, m1s0, m1s1, m1s2, m1s3, m0s0, m0s1, m0s2, m0s3, m3s0, m3s1, m3s2, m3s3, m5s2, m5s3, m5s0, m5s1, m2s0, m2s1, m2s2, m2s3}

def m12_inverse(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e4s1, e4s0, e1s0, e1s1, e0s1, e0s0, e3s0, e3s1, e6s1, e6s0, e5s0, e5s1, e2s1, e2s0, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m2s0, m2s1, m2s2, m2s3, m1s0, m1s1, m1s2, m1s3, m5s0, m5s1, m5s2, m5s3, m3s0, m3s1, m3s2, m3s3, m0s2, m0s3, m0s0, m0s1, m4s2, m4s3, m4s0, m4s1}

def m13(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e9s1, e9s0, e11s1, e11s0, e8s1, e8s0, e10s1, e10s0, m0s0, m0s1, m0s2, m0s3, m4s0, m4s1, m4s2, m4s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m5s0, m5s1, m5s2, m5s3}

def m13_inverse(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e10s1, e10s0, e8s1, e8s0, e11s1, e11s0, e9s1, e9s0, m0s0, m0s1, m0s2, m0s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m1s0, m1s1, m1s2, m1s3, m5s0, m5s1, m5s2, m5s3}

def m14(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e3s1, e3s0, e2s0, e2s1, e7s1, e7s0, e4s0, e4s1, e1s1, e1s0, e6s0, e6s1, e5s1, e5s0, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m1s3, m1s0, m1s1, m1s2, m5s3, m5s0, m5s1, m5s2, m2s0, m2s1, m2s2, m2s3, m0s3, m0s0, m0s1, m0s2, m4s0, m4s1, m4s2, m4s3, m3s3, m3s0, m3s1, m3s2}

def m14_inverse(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e5s1, e5s0, e2s0, e2s1, e1s1, e1s0, e4s0, e4s1, e7s1, e7s0, e6s0, e6s1, e3s1, e3s0, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m3s1, m3s2, m3s3, m3s0, m0s1, m0s2, m0s3, m0s0, m2s0, m2s1, m2s2, m2s3, m5s1, m5s2, m5s3, m5s0, m4s0, m4s1, m4s2, m4s3, m1s1, m1s2, m1s3, m1s0}

def m15(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c4s1, c4s2, c4s0, c0s2, c0s0, c0s1, c3s1, c3s2, c3s0, c5s2, c5s0, c5s1, c7s2, c7s0, c7s1, c6s1, c6s2, c6s0, c2s2, c2s0, c2s1, c1s1, c1s2, c1s0, e4s1, e4s0, e8s0, e8s1, e0s1, e0s0, e9s0, e9s1, e6s1, e6s0, e10s0, e10s1, e2s1, e2s0, e11s0, e11s1, e5s0, e5s1, e7s0, e7s1, e1s0, e1s1, e3s0, e3s1, m2s0, m2s1, m2s2, m2s3, m1s1, m1s2, m1s3, m1s0, m5s0, m5s1, m5s2, m5s3, m3s3, m3s0, m3s1, m3s2, m0s2, m0s3, m0s0, m0s1, m4s2, m4s3, m4s0, m4s1}

def m15_inverse(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c1s1, c1s2, c1s0, c7s2, c7s0, c7s1, c6s1, c6s2, c6s0, c2s2, c2s0, c2s1, c0s2, c0s0, c0s1, c3s1, c3s2, c3s0, c5s2, c5s0, c5s1, c4s1, c4s2, c4s0, e2s1, e2s0, e10s0, e10s1, e6s1, e6s0, e11s0, e11s1, e0s1, e0s0, e8s0, e8s1, e4s1, e4s0, e9s0, e9s1, e1s0, e1s1, e3s0, e3s1, e5s0, e5s1, e7s0, e7s1, m4s2, m4s3, m4s0, m4s1, m1s3, m1s0, m1s1, m1s2, m0s0, m0s1, m0s2, m0s3, m3s1, m3s2, m3s3, m3s0, m5s2, m5s3, m5s0, m5s1, m2s0, m2s1, m2s2, m2s3}

def m16(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c0s0, c0s1, c0s2, c7s0, c7s1, c7s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e0s0, e0s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e4s0, e4s1, e10s1, e10s0, e8s1, e8s0, e11s1, e11s0, e9s1, e9s0, m0s3, m0s0, m0s1, m0s2, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m1s0, m1s1, m1s2, m1s3, m5s1, m5s2, m5s3, m5s0}

def m16_inverse(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c3s0, c3s1, c3s2, c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, c4s0, c4s1, c4s2, e3s0, e3s1, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e7s0, e7s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e9s1, e9s0, e11s1, e11s0, e8s1, e8s0, e10s1, e10s0, m0s1, m0s2, m0s3, m0s0, m4s0, m4s1, m4s2, m4s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m5s3, m5s0, m5s1, m5s2}

def m17(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c3s2, c3s0, c3s1, c2s1, c2s2, c2s0, c6s2, c6s0, c6s1, c5s1, c5s2, c5s0, c0s1, c0s2, c0s0, c4s2, c4s0, c4s1, c7s1, c7s2, c7s0, c1s2, c1s0, c1s1, e9s1, e9s0, e3s1, e3s0, e11s1, e11s0, e7s1, e7s0, e8s1, e8s0, e1s1, e1s0, e10s1, e10s0, e5s1, e5s0, e0s1, e0s0, e4s1, e4s0, e2s1, e2s0, e6s1, e6s0, m1s3, m1s0, m1s1, m1s2, m5s3, m5s0, m5s1, m5s2, m2s3, m2s0, m2s1, m2s2, m0s3, m0s0, m0s1, m0s2, m4s1, m4s2, m4s3, m4s0, m3s3, m3s0, m3s1, m3s2}

def m17_inverse(s: CubeState) -> CubeState:
  match s:
    case CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      CubeState{c4s2, c4s0, c4s1, c7s1, c7s2, c7s0, c1s2, c1s0, c1s1, c0s1, c0s2, c0s0, c5s1, c5s2, c5s0, c3s2, c3s0, c3s1, c2s1, c2s2, c2s0, c6s2, c6s0, c6s1, e8s1, e8s0, e5s1, e5s0, e10s1, e10s0, e1s1, e1s0, e9s1, e9s0, e7s1, e7s0, e11s1, e11s0, e3s1, e3s0, e4s1, e4s0, e0s1, e0s0, e6s1, e6s0, e2s1, e2s0, m3s1, m3s2, m3s3, m3s0, m0s1, m0s2, m0s3, m0s0, m2s1, m2s2, m2s3, m2s0, m5s1, m5s2, m5s3, m5s0, m4s3, m4s0, m4s1, m4s2, m1s1, m1s2, m1s3, m1s0}

def step(family: Nat, reversed: Bool, s: CubeState) -> CubeState:
  match family reversed:
    case 0n False{}: m0(s)
    case 0n True{}: m0_inverse(s)
    case 1n False{}: m1(s)
    case 1n True{}: m1_inverse(s)
    case 2n False{}: m2(s)
    case 2n True{}: m2_inverse(s)
    case 3n False{}: m3(s)
    case 3n True{}: m3_inverse(s)
    case 4n False{}: m4(s)
    case 4n True{}: m4_inverse(s)
    case 5n False{}: m5(s)
    case 5n True{}: m5_inverse(s)
    case 6n False{}: m6(s)
    case 6n True{}: m6_inverse(s)
    case 7n False{}: m7(s)
    case 7n True{}: m7_inverse(s)
    case 8n False{}: m8(s)
    case 8n True{}: m8_inverse(s)
    case 9n False{}: m9(s)
    case 9n True{}: m9_inverse(s)
    case 10n False{}: m10(s)
    case 10n True{}: m10_inverse(s)
    case 11n False{}: m11(s)
    case 11n True{}: m11_inverse(s)
    case 12n False{}: m12(s)
    case 12n True{}: m12_inverse(s)
    case 13n False{}: m13(s)
    case 13n True{}: m13_inverse(s)
    case 14n False{}: m14(s)
    case 14n True{}: m14_inverse(s)
    case 15n False{}: m15(s)
    case 15n True{}: m15_inverse(s)
    case 16n False{}: m16(s)
    case 16n True{}: m16_inverse(s)
    case 17n False{}: m17(s)
    case 17n True{}: m17_inverse(s)
    case _ _: s

def repeated(n: Nat, +family: Nat, +reversed: Bool, s: CubeState) -> CubeState:
  match n:
    case 0n: s
    case 1n+k: repeated(k, family, reversed, step(family, reversed, s))

type AppliedMove is Data:
  AppliedMove{state: CubeState}
  UnsupportedMove{}

def checked(supported: Bool, family: Nat, amount: Nat, reversed: Bool, s: CubeState) -> AppliedMove:
  match supported:
    case False{}: UnsupportedMove{}
    case True{}: AppliedMove{repeated(Nat.mod(amount, 4n), family, reversed, s)}

def apply(move: C.Move, s: CubeState) -> AppliedMove:
  match move:
    case C.Primitive{+family, amount, reversed}: checked(Nat.is_le(family, 17n), family, amount, reversed, s)

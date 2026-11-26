import Base
import ./puzzle.bend as P
import ./slots.bend as S
import ./LAWS.bend as L

def L.m0_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m0_reverse_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m0_four(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m1_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m1_reverse_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m1_four(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m2_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m2_reverse_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m2_four(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m3_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m3_reverse_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m3_four(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m4_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m4_reverse_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m4_four(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m5_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m5_reverse_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m5_four(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m6_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m6_reverse_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m6_four(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m7_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m7_reverse_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m7_four(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m8_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m8_reverse_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m8_four(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m9_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m9_reverse_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m9_four(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m10_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m10_reverse_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m10_four(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m11_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m11_reverse_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m11_four(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m12_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m12_reverse_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m12_four(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m13_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m13_reverse_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m13_four(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m14_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m14_reverse_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m14_four(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m15_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m15_reverse_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m15_four(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m16_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m16_reverse_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m16_four(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m17_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m17_reverse_inverse(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.m17_four(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commutator_state(): {==}

def L.analysis_solved(): {==}

def L.analysis_fourth_power(): {==}

def L.analysis_u_turn_corner_cycle(): {==}

def L.analysis_u_turn_center_twist(): {==}

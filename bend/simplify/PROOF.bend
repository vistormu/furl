import Base
import ../sequence/core.bend as C
import ../puzzle3x3/puzzle.bend as P
import ./simplify.bend as M
import ./LAWS.bend as L

def L.cancel_U(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_half_U(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_four_U(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_double_U(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_triple_U(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_half_quarter_U(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_R(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_half_R(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_four_R(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_double_R(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_triple_R(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_half_quarter_R(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_F(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_half_F(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_four_F(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_double_F(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_triple_F(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_half_quarter_F(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_D(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_half_D(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_four_D(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_double_D(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_triple_D(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_half_quarter_D(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_L(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_half_L(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_four_L(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_double_L(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_triple_L(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_half_quarter_L(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_B(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_half_B(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_four_B(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_double_B(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_triple_B(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_half_quarter_B(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_Uw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_half_Uw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_four_Uw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_double_Uw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_triple_Uw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_half_quarter_Uw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_Rw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_half_Rw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_four_Rw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_double_Rw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_triple_Rw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_half_quarter_Rw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_Fw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_half_Fw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_four_Fw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_double_Fw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_triple_Fw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_half_quarter_Fw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_Dw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_half_Dw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_four_Dw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_double_Dw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_triple_Dw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_half_quarter_Dw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_Lw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_half_Lw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_four_Lw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_double_Lw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_triple_Lw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_half_quarter_Lw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_Bw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_half_Bw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_four_Bw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_double_Bw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_triple_Bw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_half_quarter_Bw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_M(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_half_M(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_four_M(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_double_M(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_triple_M(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_half_quarter_M(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_E(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_half_E(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_four_E(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_double_E(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_triple_E(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_half_quarter_E(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_S(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_half_S(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_four_S(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_double_S(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_triple_S(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_half_quarter_S(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_x(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_half_x(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_four_x(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_double_x(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_triple_x(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_half_quarter_x(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_y(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_half_y(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_four_y(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_double_y(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_triple_y(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_half_quarter_y(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_z(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_half_z(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.cancel_four_z(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_double_z(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_triple_z(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.merge_half_quarter_z(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_R_L(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_R_Rw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_R_Lw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_R_M(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_R_x(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_L_Rw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_L_Lw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_L_M(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_L_x(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_Rw_Lw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_Rw_M(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_Rw_x(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_Lw_M(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_Lw_x(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_M_x(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_U_D(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_U_Uw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_U_Dw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_U_E(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_U_y(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_D_Uw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_D_Dw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_D_E(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_D_y(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_Uw_Dw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_Uw_E(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_Uw_y(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_Dw_E(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_Dw_y(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_E_y(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_F_B(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_F_Fw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_F_Bw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_F_S(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_F_z(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_B_Fw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_B_Bw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_B_S(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_B_z(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_Fw_Bw(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_Fw_S(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_Fw_z(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_Bw_S(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_Bw_z(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.commute_S_z(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.simplify_inverse_pair():
  {==}

def L.simplify_inverse_pair_idempotent():
  {==}

def L.preserve_inverse_pair(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.simplify_double_turn():
  {==}

def L.simplify_double_turn_idempotent():
  {==}

def L.preserve_double_turn(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.simplify_triple_turn():
  {==}

def L.simplify_triple_turn_idempotent():
  {==}

def L.preserve_triple_turn(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.simplify_opposite_sandwich():
  {==}

def L.simplify_opposite_sandwich_idempotent():
  {==}

def L.preserve_opposite_sandwich(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.simplify_nested_cancel():
  {==}

def L.simplify_nested_cancel_idempotent():
  {==}

def L.preserve_nested_cancel(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.simplify_opposite_nested_cancel():
  {==}

def L.simplify_opposite_nested_cancel_idempotent():
  {==}

def L.preserve_opposite_nested_cancel(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.simplify_slice_sandwich():
  {==}

def L.simplify_slice_sandwich_idempotent():
  {==}

def L.preserve_slice_sandwich(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.simplify_rotation_sandwich():
  {==}

def L.simplify_rotation_sandwich_idempotent():
  {==}

def L.preserve_rotation_sandwich(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.simplify_cross_axis_kept():
  {==}

def L.simplify_cross_axis_kept_idempotent():
  {==}

def L.preserve_cross_axis_kept(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.simplify_mixed_run():
  {==}

def L.simplify_mixed_run_idempotent():
  {==}

def L.preserve_mixed_run(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.opposite_RL(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.opposite_UD(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

def L.opposite_FB(s):
  match s:
    case P.CubeState{c0s0, c0s1, c0s2, c1s0, c1s1, c1s2, c2s0, c2s1, c2s2, c3s0, c3s1, c3s2, c4s0, c4s1, c4s2, c5s0, c5s1, c5s2, c6s0, c6s1, c6s2, c7s0, c7s1, c7s2, e0s0, e0s1, e1s0, e1s1, e2s0, e2s1, e3s0, e3s1, e4s0, e4s1, e5s0, e5s1, e6s0, e6s1, e7s0, e7s1, e8s0, e8s1, e9s0, e9s1, e10s0, e10s1, e11s0, e11s1, m0s0, m0s1, m0s2, m0s3, m1s0, m1s1, m1s2, m1s3, m2s0, m2s1, m2s2, m2s3, m3s0, m3s1, m3s2, m3s3, m4s0, m4s1, m4s2, m4s3, m5s0, m5s1, m5s2, m5s3}:
      {==}

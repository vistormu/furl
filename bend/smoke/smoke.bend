import Base

# A single four-slot cycle, not a complete puzzle model.
type Slots is Data:
  Slots{a: U32, b: U32, c: U32, d: U32}

def forward(s: Slots) -> Slots:
  match s:
    case Slots{a, b, c, d}:
      Slots{d, a, b, c}

def backward(s: Slots) -> Slots:
  match s:
    case Slots{a, b, c, d}:
      Slots{b, c, d, a}

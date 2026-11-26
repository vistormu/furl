import Base

# Orbit analysis. A slot list is indexed by position: the piece currently there (its identity is its solved
# position) and that piece's orientation delta. `analyze_orbit` finds directed permutation cycles and the
# orientation of every affected piece (moved, or turned in place); restored pieces are excluded.
type Slot is Data:
  Slot{piece: Nat, twist: Nat}

type Slots is Data:
  NoSlots{}
  Slots{head: Slot, tail: Slots}

type Nats is Data:
  NoNats{}
  Nats{head: Nat, tail: Nats}

type Cycles is Data:
  NoCycles{}
  Cycles{head: Nats, tail: Cycles}

# piece: identity; slot: where it ends; twist: orientation delta (0 means unchanged)
type Effect is Data:
  Effect{piece: Nat, slot: Nat, moved: Bool, twist: Nat}

type Effects is Data:
  NoEffects{}
  Effects{head: Effect, tail: Effects}

type Orbit is Data:
  Orbit{cycles: Cycles, effects: Effects, changes: Effects}

def count_slots(slots: Slots) -> Nat:
  match slots:
    case NoSlots{}: 0n
    case Slots{head, tail}: Nat.add(1n, count_slots(tail))

def slot_at(slots: Slots, index: Nat) -> Slot:
  match slots index:
    case NoSlots{} _: Slot{0n, 0n}
    case Slots{head, tail} 0n: head
    case Slots{head, tail} 1n+n: slot_at(tail, n)

def twist_of(slot: Slot) -> Nat:
  match slot:
    case Slot{piece, twist}: twist

def position_choice(same: Bool, at: Nat, rest: Nat) -> Nat:
  match same:
    case True{}: at
    case False{}: rest

def position_of(slots: Slots, +piece: Nat, +at: Nat) -> Nat:
  match slots:
    case NoSlots{}: at
    case Slots{Slot{p, twist}, tail}: position_choice(Nat.is_eq(p, piece), at, position_of(tail, piece, Nat.add(at, 1n)))

def reverse_nats(xs: Nats, acc: Nats) -> Nats:
  match xs:
    case NoNats{}: acc
    case Nats{head, tail}: reverse_nats(tail, Nats{head, acc})

def append_nats(xs: Nats, ys: Nats) -> Nats:
  match xs:
    case NoNats{}: ys
    case Nats{head, tail}: Nats{head, append_nats(tail, ys)}

def reverse_cycles(xs: Cycles, acc: Cycles) -> Cycles:
  match xs:
    case NoCycles{}: acc
    case Cycles{head, tail}: reverse_cycles(tail, Cycles{head, acc})

def has_nat(+x: Nat, xs: Nats) -> Bool:
  match xs:
    case NoNats{}: False{}
    case Nats{head, tail}: Nat.is_eq(x, head) || has_nat(x, tail)

type Follow is Data:
  Following{current: Nat, acc: Nats}
  Closed{acc: Nats}

def follow_step(same: Bool, current: Nat, next: Nat, acc: Nats) -> Follow:
  match same:
    case True{}: Closed{Nats{current, acc}}
    case False{}: Following{next, Nats{current, acc}}

def follow_loop(work: Nat, state: Follow, +slots: Slots, +start: Nat) -> Nats:
  match work state:
    case _ Closed{acc}: reverse_nats(acc, NoNats{})
    case 0n Following{current, acc}: reverse_nats(Nats{current, acc}, NoNats{})
    case 1n+n Following{+current, acc}: follow_loop(n, follow_step(Nat.is_eq(position_of(slots, current, 0n), start), current, position_of(slots, current, 0n), acc), slots, start)

# the cycle [start, d(start), d(d(start)), ...] where d(i) is the slot the piece from slot i ends in
def cycle_from(+size: Nat, +slots: Slots, +start: Nat) -> Nats:
  follow_loop(size, Following{start, NoNats{}}, slots, start)

type CycleState is Data:
  Collecting{index: Nat, seen: Nats, found: Cycles}

def collect_cycle(+cycle: Nats, index: Nat, seen: Nats, found: Cycles) -> CycleState:
  Collecting{Nat.add(index, 1n), append_nats(cycle, seen), Cycles{cycle, found}}

def cycle_step(skip: Bool, +size: Nat, +slots: Slots, +index: Nat, +seen: Nats, found: Cycles) -> CycleState:
  match skip:
    case True{}: Collecting{Nat.add(index, 1n), seen, found}
    case False{}: collect_cycle(cycle_from(size, slots, index), index, seen, found)

def cycle_loop(work: Nat, state: CycleState, +size: Nat, +slots: Slots) -> Cycles:
  match work state:
    case 0n Collecting{index, seen, found}: reverse_cycles(found, NoCycles{})
    case 1n+n Collecting{+index, +seen, found}: cycle_loop(n, cycle_step(has_nat(index, seen) || Nat.is_eq(position_of(slots, index, 0n), index), size, slots, index, seen, found), size, slots)

def cycles_of(+size: Nat, +slots: Slots) -> Cycles:
  cycle_loop(size, Collecting{0n, NoNats{}, NoCycles{}}, size, slots)

def effect_at(+piece: Nat, +slot: Nat, slots: Slots) -> Effect:
  Effect{piece, slot, Bool.not(Nat.is_eq(piece, slot)), twist_of(slot_at(slots, slot))}

def effect_for(+piece: Nat, +slots: Slots) -> Effect:
  effect_at(piece, position_of(slots, piece, 0n), slots)

def affected(e: Effect) -> Bool:
  match e:
    case Effect{piece, slot, moved, twist}: moved || Nat.is_ne(twist, 0n)

def keep_effect(keep: Bool, e: Effect, rest: Effects) -> Effects:
  match keep:
    case True{}: Effects{e, rest}
    case False{}: rest

def add_effect(+e: Effect, rest: Effects) -> Effects:
  keep_effect(affected(e), e, rest)

def effects_from(remaining: Nat, +piece: Nat, +slots: Slots) -> Effects:
  match remaining:
    case 0n: NoEffects{}
    case 1n+n: add_effect(effect_for(piece, slots), effects_from(n, Nat.add(piece, 1n), slots))

def has_twist(e: Effect) -> Bool:
  match e:
    case Effect{piece, slot, moved, twist}: Nat.is_ne(twist, 0n)

def nonzero_effects(effects: Effects) -> Effects:
  match effects:
    case NoEffects{}: NoEffects{}
    case Effects{+e, tail}: keep_effect(has_twist(e), e, nonzero_effects(tail))

def orbit_of(cycles: Cycles, +effects: Effects) -> Orbit:
  Orbit{cycles, effects, nonzero_effects(effects)}

def analyze_sized(+size: Nat, +slots: Slots) -> Orbit:
  orbit_of(cycles_of(size, slots), effects_from(size, 0n, slots))

def analyze_orbit(+slots: Slots) -> Orbit:
  analyze_sized(count_slots(slots), slots)

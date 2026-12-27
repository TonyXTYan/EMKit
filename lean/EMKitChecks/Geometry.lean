import Std

/-!
# Yee geometry indexing

Use integer indices from the lower corner and positions in units of
half a lattice spacing. Claims concern exact indexing and arithmetic.
They leave staircase error and floating-point membership to numerical tests.
-/

namespace EMKit.Geometry

/-- x-contiguous row and plane storage inside a component. -/
def index (nx ny i j k : Nat) := i + nx*(j+ny*k)

/-- The row formula has a left inverse on a nonempty lattice, including
single-cell transverse directions. k may include a component offset. -/
theorem unflatten (nx ny i j k : Nat) (hi : i < nx) (hj : j < ny) :
    index nx ny i j k % nx = i ∧ index nx ny i j k / nx % ny = j ∧
    index nx ny i j k / nx / ny = k := by
  have hx : 0 < nx := by omega
  have hy : 0 < ny := by omega
  simp only [index, Nat.add_mul_mod_self_left, Nat.mod_eq_of_lt hi,
    Nat.mod_eq_of_lt hj, Nat.add_mul_div_left _ _ hx, Nat.div_eq_of_lt hi,
    Nat.zero_add, Nat.add_mul_div_left _ _ hy, Nat.div_eq_of_lt hj, and_self]

/-- An electric component has a half-step on its own axis. The matching
magnetic component is displaced on both other axes. The two displacements
sum to one half-step on every axis. -/
theorem stagger (i : Nat) (longitudinal : Bool) :
    (2*i + if longitudinal then 1 else 0) +
    (2*i + if longitudinal then 0 else 1) = 4*i+1 := by
  cases longitudinal <;> simp <;> omega

/-- A workbench foil square contributes its two x and two y tangential
edges. The opposite edges lie one row or one column further along. -/
theorem perimeter (nx ny i j k : Nat) :
    index nx ny (i+1) j k = index nx ny i j k + 1 ∧
    index nx ny i (j+1) k = index nx ny i j k + nx := by
  simp only [index, Nat.mul_add, Nat.mul_one]
  omega

end EMKit.Geometry

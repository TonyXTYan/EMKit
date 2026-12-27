import Std

/-!
# Cavity algorithm checks for js/resonator.js

All parameters are dimensionless. The real drive is F, the detuning is d
and the decay rate is one in slow time. Identities with denominators are
stated after multiplication by the positive factor 1 + d².
-/

namespace EMKit.Resonator

open Lean.Grind

variable {R : Type} [CommRing R]

/-- Multiplication by the exact homogeneous linear transfer a + ib
and addition of the integrated pump preserves the linear steady state.
Its quadratures x,y satisfy (1 + id)(x + iy) = F. -/
theorem driven_step (a b F d x y : R)
    (hx : x - d*y = F) (hy : y + d*x = 0) :
    let u := F*(1-a)
    let v := -F*b
    (1+d^2)*(a*x-b*y) + (u+d*v) = (1+d^2)*x ∧
    (1+d^2)*(a*y+b*x) + (v-d*u) = (1+d^2)*y := by
  dsimp only
  have hy' : y = -(d*x) := by grind
  rw [← hx, hy']
  constructor <;> grind

/-- The two bisection cut points 3I = 2d ± √(d²−3) are exactly the
zero-slope points of the homogeneous pump curve. In real arithmetic
nonnegative intensities keep only positive detuning for these folds. -/
theorem fold (d I : R) :
    3*(1-(d-I)*(3*I-d)) = (3*I-2*d)^2 - (d^2-3) := by
  grind

/-- Rationalising the growing-mode rate avoids subtracting nearby
square roots at threshold. Here r is the nonnegative undamped rate. -/
theorem threshold (d I r : R) (h : r^2 = (d-I)*(3*I-d)) :
    (r-1)*(r+1) = I^2 - (2*I-d)^2 - 1 := by
  grind

end EMKit.Resonator

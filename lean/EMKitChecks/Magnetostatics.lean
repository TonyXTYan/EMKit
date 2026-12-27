import Std

/-!
# Exact algebra of the filament kernels in js/magnetostatics.js

The observer vectors r and s point from the first and second endpoints
to one field point. Lengths are in metres. The formula for a straight edge
uses the vector r × s and a scalar factor. Division is interpreted only for
a regular field point. These identities provide no rounding-error estimates.
-/

namespace EMKit.Magnetostatics
open Lean.Grind
variable {R : Type} [CommRing R]

/-- The squared cross product equals the product of the two sums used
to rationalise the denominator at obtuse endpoint angles. Here m is the
product of endpoint distances, so m² = |r|² |s|². -/
theorem denominator (a b c x y z m : R)
    (hm : m^2 = (a^2+b^2+c^2)*(x^2+y^2+z^2)) :
    let t := a*x+b*y+c*z
    (m+t)*(m-t) = (b*z-c*y)^2+(c*x-a*z)^2+(a*y-b*x)^2 := by
  dsimp only
  grind

/-- Equivalence to the integrated Biot–Savart endpoint factors.
The signed longitudinal coordinates are u and v, h is the perpendicular
offset, and a and b are endpoint distances. Clear the denominators. -/
theorem endpoint_factor (u v h a b : R) (ha : a^2 = h^2+u^2) (hb : b^2 = h^2+v^2) :
    (v*a-u*b)*(a*b+h^2+u*v) = h^2*(v-u)*(a+b) := by
  have h₁ := congrArg (fun x => v*b*x) ha
  have h₂ := congrArg (fun x => u*a*x) hb
  grind

/-- Rationalised inverse-cube difference in circularField. The square
distance difference for opposite cosines is δ = 4Rρ cos φ. -/
theorem paired_nodes (a b δ : R) (h : b^2-a^2 = δ) :
    (b^3-a^3)*(a+b) = δ*(a^2+a*b+b^2) := by
  rw [← h]
  grind

end EMKit.Magnetostatics

import Std

/-!
# Exact checks of slabMode in js/slab.js

The TE Eᵧ or TM Hᵧ scalar and its signed admittance product must be
continuous on both faces of the planar layer. Vacuum and layer admittances
a and b use a common normalisation. The dimensionless factor p propagates
a field through one layer in the direction of travel. The identities below
apply to complex amplitudes using only commutative ring algebra. A physical
quotient requires a nonzero denominator. No claim is made about FFT error,
root selection or numerical conditioning near a pole.
-/

namespace EMKit.Slab
open Lean.Grind
variable {R : Type} [CommRing R]

/-- After clearing the determinant, both tangential conditions hold on
both faces. f and g are referenced to the front and back, respectively. -/
theorem faces (a b p : R) :
    let d := (a+b)^2 - ((a-b)*p)^2
    let r := (a+b)*(a-b)*(1-p^2)
    let t := 4*a*b*p
    let f := 2*a*(a+b)
    let g := -2*a*(a-b)*p
    d + r = f + g*p ∧ a*(d-r) = b*(f-g*p) ∧
    f*p + g = t ∧ b*(f*p-g) = a*t := by
  dsimp only
  grind

/-- For a matched propagating mode the determinant is (2a)².
The transmitted numerator is this determinant times the travel factor. -/
theorem matched (a p : R) :
    (a+a)^2 - ((a-a)*p)^2 = 4*a^2 ∧
    (a+a)*(a-a)*(1-p^2) = 0 ∧ 4*a*a*p = (4*a^2)*p := by
  grind

/-- With opposite admittances the determinant is −4a²p². The transmission
factor is 1/p when division is valid. This checks the growing solution used
by the exact complementary-medium shortcut for evanescent components. -/
theorem opposite (a p : R) :
    let d := (a+(-a))^2 - ((a-(-a))*p)^2
    d = -4*a^2*p^2 ∧ (a+(-a))*(a-(-a))*(1-p^2) = 0 ∧
    4*a*(-a)*p*p = d := by
  dsimp only
  grind

end EMKit.Slab

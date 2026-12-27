import Std

/-!
# Local checks of the radial map and its tensor kernel

Lengths in metres, J maps virtual increments to physical increments.
All formulae are exact arithmetic with denominators cleared.
-/

namespace EMKit.Transformation
open Lean.Grind
variable {R : Type} [CommRing R]

/-- The affine shell sends the outer boundary b to itself.
Its slope m obeys m(b−v) = b−a for virtual and physical cores v,a. -/
theorem seam (a b v m : R) (slope : m*(b-v) = b-a) :
    a + (v-v)*m = a ∧ a + (b-v)*m = b := by
  constructor <;> grind

/-- The rank-one radial projection P = nnᵀ satisfies P² = P.
Here nx and ny are arbitrary entries of the unit normal and u,v,w
are all its components. -/
theorem projector (nx ny u v w : R) (unit : u^2+v^2+w^2 = 1) :
    nx*u*(u*ny)+nx*v*(v*ny)+nx*w*(w*ny) = nx*ny := by
  calc
    _ = nx*ny*(u^2+v^2+w^2) := by grind
    _ = _ := by rw [unit]; grind

/-- For J = tI+(r−t)P the coefficients of J Jᵀ after using
P² = P are t² for I and r²−t² for P. -/
theorem radial_square (r t : R) :
    t*(r-t)+(r-t)*t+(r-t)^2 = r^2-t^2 := by grind

/-- Normalising all three rows by the same positive scale s
removes three scale factors from the determinant. -/
theorem normalise (s a b c d e f g h i : R) :
    s*a*(s*e*(s*i)-s*f*(s*h))-s*b*(s*d*(s*i)-s*f*(s*g))+
      s*c*(s*d*(s*h)-s*e*(s*g)) =
    s^3*(a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g)) := by grind

end EMKit.Transformation

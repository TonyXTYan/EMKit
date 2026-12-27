import Std

/-!
# Closed-surface checks in js/nearFar.js

These exact identities describe the Yee interpolation, relative
magnetic time correction and transverse current projection. The
continuum far-field formula is a separate model assumption.
-/

namespace EMKit.NearFar
open Lean.Grind
variable {R : Type} [CommRing R]

/-- Four neighbouring magnetic samples of an affine field about
the midpoint give four times the centred value. A mixed term d
from bilinear interpolation cancels too. -/
theorem face_centre (h x y d : R) :
    (h+x+y+d)+(h+x-y-d)+(h-x+y-d)+(h-x-y+d) = 4*h := by
  grind

/-- The half-time correction exp(+iωΔt/2) reverses the magnetic
sample lag exp(−iωΔt/2), given cosine and sine c,s. -/
theorem half_time (x y c s : R) (unit : c^2+s^2=1) :
    let u := c*x+s*y
    let v := c*y-s*x
    c*u-s*v=x ∧ c*v+s*u=y := by
  dsimp only
  have hx := congrArg (fun t => t*x) unit
  have hy := congrArg (fun t => t*y) unit
  grind

/-- One quadrature of the three accumulated currents J = (x,y,z)
and M = (a,b,c), projected in direction (u,v,w). Both projected
terms are perpendicular to the direction before multiplying by −ik. -/
theorem projected_sum (x y z a b c u v w : R) (unit : u^2+v^2+w^2=1) :
    let p := u*x+v*y+w*z
    u*(x-u*p-(v*c-w*b)) + v*(y-v*p-(w*a-u*c)) + w*(z-w*p-(u*b-v*a)) = 0 := by
  intro p
  have hp := congrArg (fun t => t*p) unit
  dsimp only [p] at *
  grind

end EMKit.NearFar

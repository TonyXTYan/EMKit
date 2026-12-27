import Std

/-!
# Bloch matrix checks for js/photonic.js

The complex Hermitian problem is represented by interleaved real pairs.
These identities check local algebra under exact arithmetic. Band
truncation, numerical conditioning and eigensolver convergence are
separate issues.
-/

namespace EMKit.Photonic
open Lean.Grind
variable {R : Type} [CommRing R]

/-- A 2×2 real block represents a complex Fourier coefficient and
commutes with a quarter-turn of its input. Its transpose represents
the conjugate coefficient at the opposite reciprocal difference. -/
theorem complex_block (a b x y u v : R) :
    a*(-y)-b*x = -(b*x+a*y) ∧ b*(-y)+a*x = a*x-b*y ∧
    u*(a*x-b*y)+v*(b*x+a*y) = (a*u+b*v)*x + (-b*u+a*v)*y := by
  grind

/-- In two complex channels, subtracting the projection removes
both real directions of a unit eigenvector. The second direction
is the vector multiplied by i. -/
theorem phase_projection (x y u v a b c d : R) (unit : a^2+b^2+c^2+d^2=1) :
    let p := a*x+b*y+c*u+d*v
    let q := a*y-b*x+c*v-d*u
    let X := x-(a*p-b*q)
    let Y := y-(a*q+b*p)
    let U := u-(c*p-d*q)
    let V := v-(c*q+d*p)
    a*X+b*Y+c*U+d*V = 0 ∧ a*Y-b*X+c*V-d*U = 0 := by
  intro p q X Y U V
  have hp := congrArg (fun t => t*p) unit
  have hq := congrArg (fun t => t*q) unit
  dsimp only [X,Y,U,V,p,q] at *
  grind

/-- Lower triangular inverse U = [p,0;q,r]. In the two-mode TM
reduction, the quadratic form of U diag(a,b) Uᵀ is precisely the
physical stiffness of the recovered coefficients Uᵀ(x,y). -/
theorem mass_reduction (a b p q r x y : R) :
    a*p^2*x^2 + 2*a*p*q*x*y + (a*q^2+b*r^2)*y^2 =
      a*(p*x+q*y)^2 + b*(r*y)^2 := by
  grind

end EMKit.Photonic

import Std

/-!
# Pullback and projection checks for the dielectric design loop

Use real E and Z₀H with signed coefficients. These ring identities concern
one kick, one smoothing pair and the scalar least-squares objective.
-/
namespace EMKit.Adjoint
open Lean.Grind
variable {R : Type} [CommRing R]

/-- The stored electric increment is taken before the prescribed drive.
After clearing the nonzero permittivity, the tangent contribution of
the material is minus the increment times its relative variation. -/
theorem tape (e next drive eps de dnext deps kick dk : R)
    (h : eps * (next - e - drive) = kick)
    (dh : eps * (dnext - de) + deps * (next - e - drive) = dk) :
    eps^2 * (dnext - de) = eps * dk - deps * kick := by
  rw [← h, ← dh]
  grind

/-- The two opposite corrections preserve the sum and make the filter
its own transpose, including neighbours across a periodic seam. -/
theorem smoother (x y a b s : R) :
    (x+s*(y-x))+(y-s*(y-x)) = x+y ∧
    a*(x+s*(y-x))+b*(y-s*(y-x)) =
      (a+s*(b-a))*x+(b-s*(b-a))*y := by
  constructor <;> grind

/-- The linear coefficient gives the receiver residual injected in reverse. -/
theorem residual (e target d w : R) :
    w*(e+d-target)^2-w*(e-target)^2 =
      2*(w*(e-target))*d+w*d^2 := by grind

/-- In a free component the density step is the gradient step minus
a common multiplier. This is the local projection identity used after
bracketing the volume constraint. -/
theorem free (x y g step shift : R) (h : y = x-step*g-shift) :
    (step*g+shift)*(y-x) = -(y-x)^2 := by
  rw [h]
  grind

end EMKit.Adjoint

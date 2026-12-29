import Std

/-!
# Algebra behind the Dirichlet, coupled-coil and cavity calculations
-/
namespace EMKit.Fields
open Std Lean.Grind
variable {R : Type} [CommRing R]

/-- A local relaxation cancels the five-point defect with neighbours frozen. -/
theorem relax (v δ neighbours source : R)
    (h : 4*δ = neighbours + source - 4*v) :
    neighbours + source - 4*(v+δ) = 0 := by grind

/-- Extending the weighted voltage sum by one dielectric layer. -/
theorem layer (d q w total bias drop : R) (h : drop = total*d + bias) :
    drop + w*(d+q) = (total+w)*d + (bias+w*q) := by grind

/-- The two Cramer numerators solve the midpoint circuit after scaling
both equations by the determinant. -/
theorem circuit (a b m u w : R) :
    a*(b*u-m*w)+m*(a*w-m*u) = (a*b-m^2)*u ∧
    m*(b*u-m*w)+b*(a*w-m*u) = (a*b-m^2)*w := by
  constructor <;> grind

/-- Error in one Yee mode against a reference with coupling b.
The numerical coupling is a. Magnetic update comes first. -/
theorem mode_error (x y e h a b : R) :
    (y-a*x)-(h-b*e) = (y-h)-a*(x-e)+(b-a)*e ∧
    (x+a*(y-a*x))-(e+b*(h-b*e)) =
      (x-e)+a*((y-a*x)-(h-b*e))+(a-b)*(h-b*e) := by
  constructor <;> grind

end EMKit.Fields

import Std

/-!
# Sheet synthesis checks for js/sheets.js

The normalised Huygens sheet has equal electric and projected magnetic
loads Y = a + ib. For unit left incidence in vacuum the matched
solution has transmission (2−Y)/(2+Y). These identities clear positive
real denominators and check rotations without a floating-point model.
-/

namespace EMKit.Sheets
open Lean.Grind
variable {R : Type} [CommRing R]

/-- With denominator d, transmitted field (x+iy)/d and zero reflection
satisfy both matched jump equations. For a = 0 the modulus is one. -/
theorem matched (a b : R) :
    let d := (2+a)^2 + b^2
    let x := 4-a^2-b^2
    let y := -4*b
    2*(d-x) = a*(d+x) - b*y ∧
      -2*y = b*(d+x) + a*y ∧ d^2 - (x^2+y^2) = 8*a*d := by
  dsimp only
  grind

/-- A rotated diagonal block with principal responses a,b acts
diagonally on the two rotated basis vectors. Use on either quadrature. -/
theorem principal_axes (a b c s : R) (unit : c^2+s^2=1) :
    let xx := a*c^2+b*s^2
    let xy := (a-b)*s*c
    let yy := a*s^2+b*c^2
    xx*c + xy*s = a*c ∧ xy*c + yy*s = a*s ∧
      -xx*s + xy*c = -b*s ∧ -xy*s + yy*c = b*c := by
  dsimp only
  have h : ∀ t : R, t*(c^2+s^2) = t := fun t => by rw [unit]; grind
  have ha := h (a*c)
  have hb := h (a*s)
  have hc := h (b*c)
  have hd := h (b*s)
  clear h
  grind

/-- In real coordinates the quadratic form of a complex Hermitian
pair of coupled channels has skew imaginary off-diagonal blocks.
This is the local contribution used to test passivity. -/
theorem loss_pair (x y u v a b : R) :
    x*(a*u-b*v) + y*(b*u+a*v) + u*(a*x+b*y) + v*(a*y-b*x) =
      2*(a*(x*u+y*v) + b*(y*u-x*v)) := by
  grind

end EMKit.Sheets

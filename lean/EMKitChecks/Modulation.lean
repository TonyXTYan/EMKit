import Std

/-!
# Floquet elimination and static branch checks

Exact arithmetic for the harmonic-domain implementation. The diagonal
gauge removes the site bias phase before the tridiagonal solve. No
numerical convergence, model bandwidth or branch tolerance is asserted.
-/

open Std Lean.Grind

namespace EMKit.Modulation

variable {R : Type} [CommRing R]

/-- At harmonic n the phase gauge is e. Its neighbours have factors
e times l and e times u, with l=exp(−iφ) and u=exp(iφ). -/
theorem gauge (a b e l u x y z : R) :
    e*(a*y+b*(l*x+u*z))=a*(e*y)+b*((e*l)*x+(e*u)*z) := by grind

/-- A solved Thomas row x + g y = r eliminates x from the next
tridiagonal equation. The new pivot is a − b g. -/
theorem eliminate (x y z g r a b s : R) (h : x+g*y=r) :
    b*x+a*y+b*z=s ↔ (a-b*g)*y+b*z=s-b*r := by
  rw [← h]
  grind

/-- Undoing the phase gauge with a unit sine and cosine preserves
the photon flux of each channel. -/
theorem undo (x y c s : R) (h : c^2+s^2=1) :
    (x*c+y*s)^2+(y*c-x*s)^2 = x^2+y^2 := by
  have h₁ : (c^2+s^2)*(x^2+y^2)=x^2+y^2 := by rw [h]; grind
  grind

/-- The slope of x(1+(d−sx)²) can vanish only at the cuts used to
partition the Kerr root intervals, with discriminant d²−3. -/
theorem cuts (d s x : R) :
    3*(1+(d-s*x)*(d-3*s*x))=(3*s*x-2*d)^2-(d^2-3) := by grind

end EMKit.Modulation

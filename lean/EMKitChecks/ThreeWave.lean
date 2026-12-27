import Std

/-!
# Depleted three-wave midpoint and oscillator checks

Envelopes use √W quadratures with forward carrier exp(i(kz − ωt)).
Each new state is the midpoint plus the half increment, each old state
the midpoint minus it. p + i q is the signed integrated coupling for one
cell. The equations refer to an exact fixed point. No claim is made about
iteration counts, domain averaging, rounding or threshold in a detuned ring.
-/

open Std Lean.Grind

namespace EMKit.ThreeWave

variable {R : Type} [CommRing R]

/-- Power gain in one cell from the midpoint quadratures and half increments. -/
def change (x y dx dy : R) := (x+dx)^2 + (y+dy)^2 - ((x-dx)^2 + (y-dy)^2)

private theorem expand (x y dx dy : R) :
    change x y dx dy = 2*(x*(2*dx)+y*(2*dy)) := by
  unfold change
  grind

/-- Under all six midpoint equations the lower power changes are opposite
fractions w and 1−w of the sum-wave change. This gives two independent
Manley–Rowe balances without division by either lower frequency. -/
theorem midpoint (x y u v r s dx dy du dv dr ds p q w : R)
    (hx : 2*dx = w*((p*r+q*s)*v-(p*s-q*r)*u))
    (hy : 2*dy = w*((p*r+q*s)*u+(p*s-q*r)*v))
    (hu : 2*du = (1-w)*((p*r+q*s)*y-(p*s-q*r)*x))
    (hv : 2*dv = (1-w)*((p*r+q*s)*x+(p*s-q*r)*y))
    (hr : 2*dr = -(p*(x*v+y*u)+q*(x*u-y*v)))
    (hs : 2*ds = p*(x*u-y*v)-q*(x*v+y*u)) :
    change x y dx dy + w*change r s dr ds = 0 ∧
    change u v du dv + (1-w)*change r s dr ds = 0 := by
  simp only [expand, hx, hy, hu, hv, hr, hs]
  clear hx hy hu hv hr hs
  grind

/-- An ideal output coupler sends the signal to the returned and emitted
ports without changing their combined power. The return phase is arbitrary. -/
theorem coupler (x y a b c s : R) (ports : a^2+b^2=1) (unit : c^2+s^2=1) :
    (a*(c*x-s*y))^2 + (a*(s*x+c*y))^2 + (b*x)^2 + (b*y)^2 = x^2+y^2 := by
  have h : a^2*(c^2+s^2)*(x^2+y^2)+b^2*(x^2+y^2) = x^2+y^2 := by
    rw [unit]
    have h₁ : (a^2+b^2)*(x^2+y^2) = x^2+y^2 := by rw [ports]; grind
    grind
  grind

end EMKit.ThreeWave

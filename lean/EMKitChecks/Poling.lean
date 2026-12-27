import Std

/-!
# Local second-harmonic updates in js/poling.js

The complex waves are power-normalised. The exact fixed point of exchange
has midpoint (x,y,u,v). The coupling p + i q includes the cell length and
the signed, averaged material phase factor. These algebraic statements
give no error bound on finite iteration, FFT truncation or rounding.
-/

namespace EMKit.Poling

open Lean.Grind

variable {R : Type} [CommRing R]

/-- Given the four midpoint increments of exchange, including arbitrary
phase rotations phaseA and phaseB, the old and new
quadratures have equal total power. Writing old and new as midpoint
minus or plus half the increment avoids division. -/
theorem midpoint_balance (x y u v p q phaseA phaseB dx dy du dv : R)
    (hx : 2*dx = y*(p*u + q*v) - x*(p*v - q*u) - phaseA*y)
    (hy : 2*dy = x*(p*u + q*v) + y*(p*v - q*u) + phaseA*x)
    (hu : 2*du = -(p*(2*x*y) + q*(x^2-y^2) + phaseB*v))
    (hv : 2*dv = p*(x^2-y^2) - q*(2*x*y) + phaseB*u) :
    (x+dx)^2 + (y+dy)^2 + (u+du)^2 + (v+dv)^2 =
    (x-dx)^2 + (y-dy)^2 + (u-du)^2 + (v-dv)^2 := by
  have h : x*(2*dx) + y*(2*dy) + u*(2*du) + v*(2*dv) = 0 := by
    rw [hx, hy, hu, hv]
    clear hx hy hu hv
    grind
  clear hx hy hu hv
  grind

/-- The linear walk-off and dispersion multiplier preserves the squared
modulus of each spectral bin when its sine and cosine are a unit pair. -/
theorem transfer (x y c s : R) (unit : c^2 + s^2 = 1) :
    (c*x - s*y)^2 + (s*x + c*y)^2 = x^2 + y^2 := by
  have h : (x^2+y^2)*(c^2+s^2) = x^2+y^2 := by rw [unit]; grind
  grind

end EMKit.Poling

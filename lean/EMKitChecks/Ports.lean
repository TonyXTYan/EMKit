import Std

/-!
# Yee port calibration in js/ports.js

Identities after clearing denominators. Interpret R as complex scalars
for phasors. Recovering directional fields requires a nonzero propagating
admittance and a resolved grid. No finite-window error bound follows.
-/

namespace EMKit.Ports
open Lean.Grind
variable {R : Type} [CommRing R]

/-- The two staggered magnetic measurements have opposite propagation
factors p,q on either side of the electric plane. Their sum contains
the cosine p+q and the common half-step lag d. Multiplication by the
inverse temporal phasor u restores the measured wave difference. -/
theorem stagger (a b p q d u y : R) (h : d*u=1) :
    let left := d*y*(p*a-q*b)
    let right := d*y*(q*a-p*b)
    (left+right)*u = y*(p+q)*(a-b) := by
  dsimp only
  rw [show d*y*(p*a-q*b) + d*y*(q*a-p*b) = d*(y*(p+q)*(a-b)) by grind,
    show d*(y*(p+q)*(a-b))*u = (d*u)*(y*(p+q)*(a-b)) by grind, h]
  grind

/-- Directional field split after scaling both terms by the
half-cell cosine and modal admittance m. -/
theorem separate (a b m : R) :
    m*(a+b) + m*(a-b) = 2*m*a ∧ m*(a+b) - m*(a-b) = 2*m*b := by
  grind

/-- The two launch columns (a,b) and (e,d) need not be pure travelling
waves. For any output channel, inversion of their incoming amplitude
matrix recovers both scattering coefficients if ad−be is nonzero. -/
theorem incident_basis (a b e d r t : R) :
    let v := r*a+t*b
    let w := r*e+t*d
    v*d-w*b = r*(a*d-b*e) ∧ w*a-v*e = t*(a*d-b*e) := by
  dsimp only
  grind

end EMKit.Ports

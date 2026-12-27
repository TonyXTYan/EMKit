import Std

/-!
# Local checks for the full-vector Yee update

Use E and Z₀H in V/m. Damping, pole coefficients and the curl are
scaled by the time step. The identities concern exact local arithmetic,
without a rounding or absorbing-layer stability claim.
-/

namespace EMKit.Volume
open Lean.Grind
variable {R : Type} [CommRing R]

/-- Forward phase (c,−s) and backward phase (c,s) are adjoint under the
real inner product on the two quadratures. This is the seam term in
summation by parts, for every electric and magnetic component. -/
theorem bloch_pair (c s u v x y : R) :
    (c*u+s*v)*x + (c*v-s*u)*y = u*(c*x-s*y)+v*(c*y+s*x) := by
  grind

/-- The local ADE current update gives a centred square loss, with
d = γ Δt/2, f = F Δt² and w = (ω₀ Δt)². Multiply by f to clear the
oscillator energy denominator. Applies to electric and magnetic poles. -/
theorem current_work (d f w p F j k : R)
    (step : (1+d)*k = (1-d)*j+f*F-w*p) :
    k^2-j^2 + d*(k+j)^2 = (f*F-w*p)*(k+j) := by
  have h := congrArg (fun z => z*(k+j)) step
  grind

/-- At a constant unscaled derivative v, the CPML memory contribution
tends towards −σv/(σ+α) when the real decay b is contractive.
Here the error relative to that value is multiplied by b in one step. -/
theorem memory_error (σ α a b ψ next v : R)
    (weight : (σ+α)*a = σ*(b-1)) (update : next = b*ψ+a*v) :
    (σ+α)*next + σ*v = b*((σ+α)*ψ+σ*v) := by
  have h := congrArg (fun z => z*v) weight
  rw [update]
  grind

/-- A local field increment from the raw curl, the material current
and an absorbing-layer correction contributes the same three signed
terms to the difference of field squares. -/
theorem face_work (m x y curl current extra : R)
    (update : m*(y-x) = curl-current+extra) :
    m*(y^2-x^2) = (x+y)*curl-(x+y)*current+(x+y)*extra := by
  have h := congrArg (fun z => (x+y)*z) update
  grind

/-- A plane wave initialised with zero magnetic field starts the
standing-wave recurrence at the correct half-time offset. -/
theorem rest_start (c e out : R) (update : out = e - 2*(1-c)*e) :
    out + e = 2*c*e := by grind

end EMKit.Volume

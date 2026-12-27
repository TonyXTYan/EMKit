import Std

/-!
# Spin echo in js/nmr.js

Exact algebra for an instantaneous x half-turn and a static offset. The clock
is in ms. Its multiplier is −2πf/1000 for an offset f in Hz. Magnetisation is
normalised by its equilibrium value. These checks take the values of the
elementary functions as inputs and give no error bound on binary64 evaluation.
-/

namespace EMKit.Echo

open Lean.Grind

variable {R : Type} [CommRing R]

/-- In the branch t ≥ τ, conjugation negates the first interval's phase.
The second interval accumulates at the original rate. -/
theorem phase_clock (rate t τ : R) :
    -(rate * τ) + rate * (t - τ) = rate * (t - 2 * τ) := by
  grind

/-- At 2τ the same clock cancels both the mean phase and the width in the
Gaussian dephasing exponent, for any static offset and spread. -/
theorem zero_clock (rate spread offset τ : R) :
    rate * (2 * τ - 2 * τ) * offset = 0 ∧
    (rate * (2 * τ - 2 * τ) * spread)^2 = 0 := by
  grind

/-- One free interval on (x,y). The positive offset convention takes +x
towards −y. Here c and s are the cosine and sine, d is the T₂ decay factor. -/
def advance (c s d x y : R) : R × R := (d * (c*x + s*y), d * (c*y - s*x))

/-- For equal delays around an x half-turn, every transverse packet starting
on the x axis refocuses regardless of phase. Both T₂ factors survive. -/
theorem refocus (c s d x : R) (unit : c^2 + s^2 = 1) :
    let v := advance c s d x 0
    advance c s d v.1 (-v.2) = (x*d^2, 0) := by
  have h : x*d^2*(c^2 + s^2) = x*d^2 := by rw [unit]; grind
  apply Prod.ext <;> simp only [advance] <;> grind

/-- Longitudinal update used by evolve, with e = expm1(−Δt/T₁). -/
def recover (z e : R) := z - (1 - z) * e

/-- The expm1 update equals exponential recovery for d = exp(−Δt/T₁). -/
theorem recover_eq (z d : R) : recover z (d - 1) = 1 + (z - 1) * d := by
  unfold recover
  grind

/-- After equal delays, the x pulse reverses z as well as y. This gives
a closed expression for the longitudinal component at the echo. -/
theorem echo_z (z d : R) :
    recover (-recover z (d - 1)) (d - 1) = (1 - d)^2 - z*d^2 := by
  rw [recover_eq, recover_eq]
  grind

end EMKit.Echo

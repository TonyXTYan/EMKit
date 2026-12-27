import Std

/-!
# Split-step checks for js/nlse.js

With a forward exp(i(kz−ωt)) carrier, the physical angular detuning
is minus the FFT analysis frequency. The real powers and the nonlinear
phase below have been scaled by a chosen positive pump power and step.
These identities omit round-off, spectral truncation and splitting errors.
-/

namespace EMKit.NLSE

open Lean.Grind

variable {R : Type} [CommRing R]

/-- For the normalised delayed transfer 1/(b+ic), clearing the
denominator in the real and imaginary parts of the electronic and
Raman sum gives (1−f)(b+ic) + f when multiplied by b+ic.
The scaled numerators below use d = b²+c², positive for physical bins. -/
theorem raman_transfer (b c f : R) :
    let d := b^2 + c^2
    let x := (1-f)*d + f*b
    let y := -f*c
    b*x - c*y = d*((1-f)*b+f) ∧ b*y + c*x = d*((1-f)*c) := by
  dsimp only
  constructor <;> grind

/-- The small-signal Kerr half-step in the pump frame shears y by p x,
with p = γ P Δz. Two such shears surrounding the dispersion rotation
(c,s) have this common diagonal and determinant one. -/
theorem tangent_step (x y p c s : R) (unit : c^2+s^2=1) :
    let u := c*x - s*(y+p*x)
    let v := s*x + c*(y+p*x) + p*u
    let a := c - p*s
    let b := s + 2*p*c - p^2*s
    u = a*x - s*y ∧ v = b*x + a*y ∧ a^2 + s*b = 1 := by
  dsimp only
  grind

/-- Two opposite infinitesimal sidebands with quadratic dispersion
phase d and nonlinear phase p have normalised squared amplitude gain
−d(d+2p). The peak occurs at d = −p for real parameters. -/
theorem gain (d p : R) : -d*(d+2*p) + (d+p)^2 = p^2 := by
  grind

end EMKit.NLSE

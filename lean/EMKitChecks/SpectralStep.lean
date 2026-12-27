import Std

/-!
# Runge–Kutta half-step on a frozen imaginary mode

The generalised pulse solver uses classical RK4 on the shock subflow.
For A′ = iλ A let x = λh be the phase over one substep. The following
checks use exact arithmetic and a denominator of 24. They isolate one
linear mode. A nonlinear step with changing intensity and coupled bins
still needs temporal, spatial and spectral convergence checks.
-/

namespace EMKit.SpectralStep
open Std Lean.Grind Lean.Grind.OrderedRing

variable {R : Type} [CommRing R]

/-- The four RK increments from initial amplitude 1, scaled by
1, 2, 4 and 4 respectively to avoid division. The returned pair
is 24 times the value after the weighted RK4 update. -/
theorem stages (x : R) :
    let r₁ : R := 0
    let i₁ := x
    let r₂ := -x*i₁
    let i₂ := x*(2+r₁)
    let r₃ := -x*i₂
    let i₃ := x*(4+r₂)
    let r₄ := -x*i₃
    let i₄ := x*(4+r₃)
    24+4*r₁+4*r₂+2*r₃+r₄ = 24-12*x^2+x^4 ∧
      4*i₁+4*i₂+2*i₃+i₄ = 24*x-4*x^3 := by
  dsimp only
  grind

/-- Exact signed change of squared modulus, multiplied by 24². -/
theorem gain_defect (x : R) :
    (24-12*x^2+x^4)^2 + (24*x-4*x^3)^2 - 24^2 = (x^3)^2 * (x^2-8) := by
  grind

variable [LE R] [LT R] [LawfulOrderLT R] [IsLinearOrder R] [OrderedRing R]

/-- A frozen mode with x² ≤ 8 cannot grow during one RK4 substep. -/
theorem no_growth (x : R) (h : x^2 ≤ 8) :
    (24-12*x^2+x^4)^2 + (24*x-4*x^3)^2 ≤ 24^2 := by
  have he := gain_defect x
  have hd : 0 ≤ 8-x^2 := by grind
  have hp := mul_nonneg (show 0 ≤ (x^3)^2 from sq_nonneg) hd
  grind

end EMKit.SpectralStep

import Std

/-!
# Scalar oscillator arithmetic in js/materials.js

With exp(+iωt) write a = ω₀² − ω², b = γω. A positive strength f
multiplies the reciprocal of a + i b. Frequencies and rates are in
rad/s and s⁻¹. These denominator-cleared checks concern exact arithmetic.
The numerical implementation rejects a zero denominator.
-/

namespace EMKit.Materials
open Std Lean.Grind Lean.Grind.OrderedRing

variable {R : Type} [CommRing R]

/-- Factoring the detuning preserves its value, including at resonance. -/
theorem detuning (ω₀ ω : R) : (ω₀-ω)*(ω₀+ω) = ω₀^2 - ω^2 := by
  grind

/-- Multiplying the two computed response quadratures by a + i b
recovers the real strength in the common scale a² + b². -/
theorem oscillator (a b f : R) :
    a*(f*a) - b*(-f*b) = f*(a^2+b^2) ∧
    a*(-f*b) + b*(f*a) = 0 := by
  grind

/-- For a = γ/2 and d² = a² − ω₀² the overdamped rates have product
ω₀². The slow root can therefore be computed by dividing by the fast
one when a + d is nonzero. -/
theorem slow_rate (a d ω₀ : R) (h : d^2 = a^2 - ω₀^2) :
    (a-d)*(a+d) = ω₀^2 := by
  grind

variable [LE R] [LT R] [LawfulOrderLT R] [IsLinearOrder R] [OrderedRing R]

/-- The imaginary part of one finite susceptibility cannot be positive
for positive frequency, nonnegative damping and nonnegative strength. -/
theorem loss_sign (ω γ f den im : R) (hw : 0 < ω) (hg : 0 ≤ γ)
    (hf : 0 ≤ f) (hd : 0 < den) (hi : den*im = -(f*(γ*ω))) :
    im ≤ 0 := by
  have hw' : 0 ≤ ω := by grind
  have := mul_nonneg hf (mul_nonneg hg hw')
  by_cases h : 0 < im
  · have := mul_pos hd h
    grind
  · grind

end EMKit.Materials

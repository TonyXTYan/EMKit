import Std

/-!
# Radix-two Fourier stages

The forward loop in js/waves.js uses the pair c + i s with s negative
for a positive twiddle angle. The inverse uses its conjugate. These
identities concern the butterfly algebra. They do not establish the order
of frequency bins, floating-point trigonometry or a numerical error bound.
-/

namespace EMKit.Waves
open Lean.Grind

variable {R : Type} [CommRing R]

/-- Outputs of the in-place update, grouped by upper and lower index. -/
def butterfly (a b c s x y : R) : (R × R) × (R × R) :=
  ((a + (c*x - s*y), b + (s*x + c*y)), (a - (c*x - s*y), b - (s*x + c*y)))

/-- Before normalisation each pair doubles its contribution to squared norm. -/
theorem stage_power (a b c s x y : R) (unit : c^2 + s^2 = 1) :
    let z := butterfly a b c s x y
    z.1.1^2 + z.1.2^2 + z.2.1^2 + z.2.2^2 = 2 * (a^2 + b^2 + x^2 + y^2) := by
  have h : (c^2 + s^2)*(x^2 + y^2) = x^2 + y^2 := by rw [unit]; grind
  simp only [butterfly]
  grind

/-- Sum recovers twice the upper input. Multiply the difference by the
conjugate twiddle to recover twice the lower input. -/
theorem recover (a b c s x y : R) (unit : c^2 + s^2 = 1) :
    let z := butterfly a b c s x y
    let u := z.1.1 - z.2.1
    let v := z.1.2 - z.2.2
    z.1.1 + z.2.1 = 2*a ∧ z.1.2 + z.2.2 = 2*b ∧
      c*u + s*v = 2*x ∧ c*v - s*u = 2*y := by
  have hx : (c^2 + s^2)*x = x := by rw [unit]; grind
  have hy : (c^2 + s^2)*y = y := by rw [unit]; grind
  simp only [butterfly]
  grind

/-- Power in a complex spectral component scales by the squared modulus
of the corresponding multiplier. No unit-modulus assumption is needed. -/
theorem transfer_power (a b c s : R) :
    (a*c - b*s)^2 + (a*s + b*c)^2 = (a^2 + b^2)*(c^2 + s^2) := by grind

end EMKit.Waves

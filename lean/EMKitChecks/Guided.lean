import Std

/-!
# Guided waves

Checks for js/modes.js, js/burst.js and the labs on guided waves.
A mode of a uniform guide obeys ω² = v²(β² + κ²), with v the speed of light
in the filling and κ fixed by the cross-section. Inverses are given by what
they multiply to, so that the statements hold in any commutative ring.
-/

open Std Lean.Grind Lean.Grind.OrderedRing
namespace EMKit.Guided
variable {R : Type} [CommRing R]

/-- The phase velocity ω/β times the group velocity v²β/ω is v². -/
theorem speeds (v β ω iβ iω : R) (hβ : β*iβ = 1) (hω : ω*iω = 1) :
    (ω*iβ) * (v^2*β*iω) = v^2 := by
  grind

/-- Between any two points of one dispersion curve the chord obeys the same
rule with the sums in place of ω and β. Where the two points meet it is the
slope, so v²β/ω is the group velocity. -/
theorem chord (v κ β₁ β₂ ω₁ ω₂ : R)
    (h₁ : ω₁^2 = v^2*(β₁^2+κ^2)) (h₂ : ω₂^2 = v^2*(β₂^2+κ^2)) :
    (ω₂-ω₁)*(ω₂+ω₁) = v^2*((β₂-β₁)*(β₂+β₁)) := by
  grind

/-- The nodes of the integral over frequencies near a cutoff r stand at
r + u². The square root of f² − r² is then u times that of 2r + u². -/
theorem root (r u : R) : (r+u^2)^2 - r^2 = u^2*(2*r+u^2) := by
  grind

/-- In a fibre u² = a²(k²n₁² − β²) belongs to the core and w² = a²(β² − k²n₂²)
to the cladding. Their sum is V², whatever β is. -/
theorem circle (a k β n₁ n₂ : R) :
    a^2*(k^2*n₁^2-β^2) + a^2*(β^2-k^2*n₂^2) = (a*k)^2*(n₁^2-n₂^2) := by
  grind

/-- With b V² = w² the wavenumber is β² = k²(n₂² + b(n₁² − n₂²)). Both sides
stand here times a². -/
theorem index (a k β n₁ n₂ b : R)
    (h : b*((a*k)^2*(n₁^2-n₂^2)) = a^2*(β^2-k^2*n₂^2)) :
    a^2*β^2 = a^2*(k^2*(n₂^2+b*(n₁^2-n₂^2))) := by
  grind

/-- Two patterns with amplitudes p and q whose phases differ by an angle with
cosine c and sine s: the power is p² + q² + 2pqc, so it comes back whenever c does. -/
theorem beat (p q c s : R) (unit : c^2+s^2 = 1) :
    (p+q*c)^2 + (q*s)^2 = p^2+q^2+2*p*q*c := by
  grind

/-- The soliton. With s = sech and t = tanh the second derivative of s is
s(t² − s²). Half of it, for dispersion, and s³, for the Kerr effect, add up to
s/2: the whole pulse turns its phase together and keeps its shape. Doubled here,
so that no inverse is needed. -/
theorem soliton (s t : R) (unit : s^2+t^2 = 1) :
    s*(t^2-s^2) + 2*s^3 = s := by
  grind

/-- Light at an angle to the two axes of a fibre that keeps polarisation, with c
and s its cosine and sine, and p and q those of the phase between the axes. The
part that still has the polarisation that went in is 1 − 2c²s²(1 − p), which is
all of it again after each beat, and all the time along an axis. -/
theorem polarised (c s p q : R) (unit : c^2+s^2 = 1) (turn : p^2+q^2 = 1) :
    (c^2+s^2*p)^2 + (s^2*q)^2 = 1 - 2*c^2*s^2*(1-p) := by
  grind

/-- Two fields of one polarisation that arrive together through a film of grease
keep their power, whatever phase it gives them. -/
theorem grease (a b p q : R) (turn : p^2+q^2 = 1) :
    (a*p-b*q)^2 + (a*q+b*p)^2 = a^2+b^2 := by
  grind

section Ordered
variable [LE R] [LT R] [LawfulOrderLT R] [IsLinearOrder R] [OrderedRing R]

/-- Below the cutoff frequency no real β solves the dispersion relation. -/
theorem cutoff (v β ω ωc : R) (positive : 0 ≤ ω) (below : ω < ωc) :
    v^2*β^2 ≠ ω^2 - ωc^2 := by
  intro h
  have a : 0 < ωc - ω := by grind
  have b : 0 < ωc + ω := by grind
  have p := mul_pos a b
  have q : 0 ≤ (v*β)^2 := sq_nonneg
  grind

/-- A pattern with 0 < b < 1 has an index between those of the two glasses. -/
theorem between (n₁ n₂ b : R) (denser : n₂^2 < n₁^2) (low : 0 < b) (high : b < 1) :
    n₂^2 < n₂^2+b*(n₁^2-n₂^2) ∧ n₂^2+b*(n₁^2-n₂^2) < n₁^2 := by
  have d : 0 < n₁^2-n₂^2 := by grind
  have p := mul_pos low d
  have q : 0 < (1-b)*(n₁^2-n₂^2) := mul_pos (by grind) d
  constructor <;> grind

end Ordered
end EMKit.Guided

import Std

/-!
# Scattering checks

The port amplitudes are tangential electric phasors, ordered left then right.
All equations are exact polynomial identities. Use ℂ for the amplitudes.
Resonance and conditioning checks remain the responsibility of the caller.
-/

open Std Lean.Grind
namespace EMKit.Multilayer

variable {R : Type} [CommRing R]

/-- A followed by B, excited from each side by x and y. If the internal
right-going and left-going amplitudes f,g obey both local scattering maps,
the external outputs satisfy the Redheffer cascade with denominator cleared.
The numerical algorithm divides only for a resolved nonzero denominator. -/
theorem cascade (a b c d e h k l x y f g : R)
    (hf : f = c*x+d*g) (hg : g = e*f+h*y) :
    let den := 1-d*e
    den*(a*x+b*g) = (den*a+b*e*c)*x+b*h*y ∧
    den*(k*f+l*y) = k*c*x+(den*l+k*d*h)*y := by
  have h₁ := congrArg (fun t => b*e*t) hf
  have h₂ := congrArg (fun t => b*t) hg
  have h₃ := congrArg (fun t => k*t) hf
  have h₄ := congrArg (fun t => k*d*t) hg
  grind

/-- A symmetric layer has characteristic entries (a,b,c,a) after
multiplication by p. Unit determinant before scaling gives a²−bc=p².
Clearing the transmission denominator preserves both boundary equations
for left incidence with equal unit-admittance reference ports. -/
theorem scaled_block (a b c p : R) (h : a^2-b*c = p^2) :
    let den := 2*a+b+c
    let reflected := b-c
    let transmitted := 2*p
    p*(den+reflected) = (a+b)*transmitted ∧
    p*(den-reflected) = (c+a)*transmitted ∧
    (2*a-b-c)*den+reflected^2 = transmitted^2 := by
  grind

end EMKit.Multilayer

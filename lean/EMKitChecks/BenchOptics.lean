import Std

/-!
# Optical bench algorithm identities

Exact arithmetic for cavity.js, interferometer.js and laser.js. Powers
are in W in the combiner. The time integrator uses atomic lifetimes.
-/
namespace EMKit.BenchOptics
open Lean.Grind
variable {R : Type} [CommRing R]

/-- Squared denominator from the half-angle sine and cosine. -/
theorem denominator (g s c : R) (h : s^2+c^2=1) :
    (1-g+2*g*s^2)^2+(2*g*s*c)^2 = (1-g)^2+4*g*s^2 := by
  have := congrArg (fun z => 4*g^2*s^2*z) h
  grind

/-- Dark-port evaluation avoids subtracting two large intensities.
Here s is the sine of the half-phase. -/
theorem dark (a b v s : R) :
    (a-b)^2+2*(1-v)*a*b+4*v*a*b*s^2 = a^2+b^2-2*v*a*b*(1-2*s^2) := by
  grind

/-- The embedded error used by the third-order time step, scaled by 72.
The first bracket is the third-order estimate and the second the second-order one. -/
theorem embedded (a b c d : R) :
    8*(2*a+3*b+4*c) - 3*(7*a+6*b+8*c+3*d) = -5*a+6*b+8*c-9*d := by
  grind

end EMKit.BenchOptics

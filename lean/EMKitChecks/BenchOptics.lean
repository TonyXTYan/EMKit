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

/-- The coherent field division in cavity.js uses the conjugate of
the feedback denominator. Both quadratures solve the original linear
equation after scaling by its squared modulus. -/
theorem feedback (a b x y : R) :
    let u := x*a+y*b
    let v := y*a-x*b
    a*u-b*v = (a^2+b^2)*x ∧ b*u+a*v = (a^2+b^2)*y := by
  dsimp only
  constructor <;> grind

/-- Sum and difference of two incident field phasors. Squaring and
adding the two real quadratures yields the cross term used by combine.
The common factor one half converts sums to balanced port powers. -/
theorem ports (x y u v : R) :
    (x+u)^2+(y+v)^2 = x^2+y^2+u^2+v^2+2*(x*u+y*v) ∧
    (x-u)^2+(y-v)^2 = x^2+y^2+u^2+v^2-2*(x*u+y*v) := by
  constructor <;> grind

/-- Each local stimulated term in the inversion loop cancels the
matching modal gain in the log-intensity loop. Multiply photon
derivatives by the lifetime ratio before adding. Two bins, one mode,
zero spontaneous input and unit gain. The photon variable is s and
d is the scaled logarithmic derivative. -/
theorem exchange (r x y w v s loss d : R) (rate : 2*d = w*x+v*y-2*loss) :
    (r-x-w*x*s)+(r-y-v*y*s)+2*s*d = 2*r-x-y-2*loss*s := by
  have := congrArg (fun a => s*a) rate
  grind

/-- Finite-polarisation residuals in the normalised two-level model.
For q = ΓP and f = gED the full drive uses q, whereas class B uses f.
Dropping f−q transfers the same scaled amount between the two channels. -/
theorem residual_pair (r x c q f s : R) (scale : c*f = x*s) :
    (r-x-c*q)-(r-x-x*s) = c*(f-q) ∧
    (c*q-s)-(x-1)*s = -(c*(f-q)) := by
  constructor <;> grind

end EMKit.BenchOptics

import Std

/-!
# Reference cases for interfaces and orbits

The normal-incidence comparison in docs/scout/checks.py uses a fixed Cartesian
basis for tangential E, whereas the p basis of the reflected ray changes sign.
The particle reference step in tests/benchmarks.test.mjs uses the Boris rotation
between two electric half-kicks. Neither case requires a browser solver.
-/

namespace EMKit.Benchmarks
open Lean.Grind
variable {R : Type} [CommRing R]

/-- In lossless nonmagnetic media with positive real refractive indices,
the denominator is a + b. In this common scale, r = a − b and t = 2a.
Check both signed boundary equations and power weighted by refractive index. -/
theorem interface (a b : R) :
    let d := a + b
    let r := a - b
    let t := 2*a
    d + r = t ∧ a*(d - r) = b*t ∧ a*r^2 + b*t^2 = a*d^2 := by
  dsimp only
  grind

/-- Opposite reflected p basis gives the same reflectance. The electric
continuity condition in that basis reads t = 1 − rₚ. -/
theorem reflected_basis (a b : R) :
    (b-a)^2 = (a-b)^2 ∧ (a+b) - (b-a) = 2*a := by
  grind

/-- Uniform E along y and nonzero B along z. Velocities are in m/s,
u = E/B, and t = q B Δt / (2m) is signed. Clear the positive denominator
d = 1 + t². The Boris step rotates the velocity relative to the drift. -/
theorem drift_step (x y u t : R) :
    let d := 1 + t^2
    let halfY := y + u*t
    let nextX := d*x + 2*t*(halfY - t*x)
    let nextY := d*(halfY + u*t) - 2*t*(x + t*halfY)
    nextX - d*u = (1-t^2)*(x-u) + 2*t*y ∧
    nextY = (1-t^2)*y - 2*t*(x-u) := by
  dsimp only
  grind

/-- This rational rotation preserves speed relative to the drifting centre.
The exact gyration angle and the numerical angle need not agree. -/
theorem relative_speed (a b t : R) :
    ((1-t^2)*a + 2*t*b)^2 + ((1-t^2)*b - 2*t*a)^2 =
      (1+t^2)^2 * (a^2 + b^2) := by
  grind

end EMKit.Benchmarks

import Std

/-!
# Mode solver identities

The Sturm calculation uses a real symmetric tridiagonal operator after
subtracting a trial eigenvalue. All claims concern exact arithmetic.
-/

open Std Lean.Grind
namespace EMKit.Modes

variable {R : Type} [CommRing R]

/-- A nonzero leading pivot p eliminates the coupling e, replacing the
next diagonal d by q = d − e²/p. Clearing p verifies the quadratic form
used in the inertia count. This does not cover numerical pivot repairs. -/
theorem elimination (p d e q x y : R) (h : p*q = p*d-e^2) :
    p*(p*x^2 + 2*e*x*y + d*y^2) = (p*x+e*y)^2 + p*q*y^2 := by
  have := congrArg (fun t => t*y^2) h
  grind

/-- If v is the symmetrised eigenvector and vⱼ = √εⱼ Eⱼ, multiply
the row by √εⱼ to recover the physical finite difference equation.
Here s is √ε at the current node and k is the discrete eigenvalue. -/
theorem weighted_row (left centre right s v k : R)
    (hv : v = s*centre) (h : 2*centre-left-right = k*s*v) :
    2*centre-left-right = k*s^2*centre := by
  rw [h,hv]
  grind

/-- The half trace algorithm on a two-layer period is independent of
which material starts the cell, even for an evanescent component. -/
theorem cyclic (a b c d e f g h : R) :
    a*e+b*g+c*f+d*h = e*a+f*c+g*b+h*d := by grind

end EMKit.Modes

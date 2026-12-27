import Std

/-!
# Exact arithmetic for the nonlinear Yee solver

Use d = Dₓ/ε₀, e = Eₓ and h = Z₀ Hᵧ in V/m. S is the vacuum Courant
ratio. Energy changes below omit ε₀ Δz and clear the stated denominators.
These local checks do not bound iteration or rounding error and make no
claim about convergence after wave steepening.
-/

namespace EMKit.NonlinearMaxwell
open Lean.Grind

variable {R : Type} [CommRing R]

/-- With t = β E² the nonlinear increment to the differential permittivity
is a(1 + 2/(1+t)), where a = χ E²/(1+t). Clear both denominators. -/
theorem derivative_factor (t a χ E : R) (ha : a*(1+t) = χ*E^2) :
    (a*(1+t) + 2*a)*(1+t) = χ*E^2*(3+t) := by
  have h := congrArg (fun x => 2*x) ha
  grind

/-- For a cubic law the signed error of the unguarded Newton iterate has
an exact quadratic factor. Here u is the true field and x the old iterate.
Positive ε and nonnegative χ make the cleared denominator positive. -/
theorem kerr_newton (ε χ x u next : R)
    (step : (ε+3*χ*x^2)*next = 2*χ*x^3 + ε*u + χ*u^3) :
    (ε+3*χ*x^2)*(next-u) = χ*(x-u)^2*(2*x+u) := by
  grind

/-- The cross-time magnetic energy difference on one edge equals the
difference of the two endpoint work terms. Multiply through by two.
Subscripts 0 and 1 index electric times and a,b are spatial neighbours. -/
theorem edge_energy (S a0 b0 a1 b1 old mid next : R)
    (first : mid-old = S*(a0-b0)) (second : next-mid = S*(a1-b1)) :
    mid*next - old*mid = S*mid*((a0+a1)-(b0+b1)) := by
  have h : next-old = S*((a0+a1)-(b0+b1)) := by grind
  have hm := congrArg (fun x => mid*x) h
  grind

/-- Four times the exact Kerr energy change minus four times the
trapezoidal electric work. Thus even an exact inverse leaves a cubic
step defect in a nonlinear medium. The linear limit has zero defect. -/
theorem kerr_work_defect (ε χ a b : R) :
    (2*ε*b^2 + 3*χ*b^4) - (2*ε*a^2 + 3*χ*a^4) -
    2*(a+b)*((ε*b+χ*b^3) - (ε*a+χ*a^3)) = χ*(b-a)^3*(a+b) := by
  grind

end EMKit.NonlinearMaxwell

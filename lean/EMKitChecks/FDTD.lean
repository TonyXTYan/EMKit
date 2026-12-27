import Std

/-!
# Half-step energy accounting for js/fdtd.js

Let e = Eₓ and h = Z₀Hᵧ. For oscillator strength F write f = F Δt²,
w = (ω₀ Δt)², d = γ Δt/2, p = P/ε₀, j = Δp. The formulas below omit
the common factor ε₀ Δz/2 in J/m². The oscillator storage identity is
multiplied by f > 0. The field updates use S = c Δt/Δz.

These are local algebraic checks. They neither prove global stability
with absorbing ends nor account for rounding.
-/

namespace EMKit.FDTD

open Std Lean.Grind Lean.Grind.OrderedRing

variable {R : Type} [CommRing R]

/-- On one oscillator the centred damping gives a square loss at the
midpoint. Its work term uses the same e and two half currents as Ampère. -/
theorem oscillator_balance (p e f w d old next : R)
    (update : (1+d)*next = (1-d)*old + f*e - w*p) :
    (next^2 + w*p*(p+next)) - (old^2 + w*p*(p-old)) =
      f*e*(old+next) - d*(old+next)^2 := by
  have h := congrArg (fun t => t*(old+next)) update
  clear update
  grind

/-- Two consecutive Ampère updates give the change in cross-time electric
storage. Here a,b are the two signed differences of neighbouring h,
j,k the total polarisation increments, and u,v the source kicks. -/
theorem electric_balance (ε S prev e next a b j k u v : R)
    (before : ε*(e-prev) = S*a - j + ε*u)
    (after : ε*(next-e) = S*b - k + ε*v) :
    ε*e*next - ε*prev*e =
      S*e*(a+b) - e*(j+k) + ε*e*(u+v) := by
  have h : ε*(next-prev) = S*(a+b) - (j+k) + ε*(u+v) := by grind
  have hh := congrArg (fun t => e*t) h
  clear before after h
  grind

/-- The change in magnetic storage on an edge cancels its two interior
electric work terms. An endpoint without a node update leaves flux. -/
theorem edge_balance (S left right old next : R)
    (update : next = old + S*(left-right)) :
    next^2 - old^2 = S*left*(old+next) - S*right*(old+next) := by
  rw [update]
  grind

/-- An outgoing affine wave e(i,n) = a + b*(i + v*n) in inward grid
coordinates is reproduced by the first-order Mur update. The boundary
is i = 0 and v is the local wave speed in cells per step. -/
theorem mur_affine (a b v r : R) (ratio : r*(v+1) = v-1) :
    (a+b) + r*((a + b*(1+v))-a) = a+b*v := by
  have h := congrArg (fun t => b*t) ratio
  grind

/-- By completing the square, positivity of the coupled bulk energy
reduces to a bound on its cross term with coefficient s. -/
theorem energy_square (x y s : R) :
    4*(x^2 + y^2 + s*x*y) = (2*y + s*x)^2 + (4-s^2)*x^2 := by
  grind

variable [LE R] [LT R] [LawfulOrderLT R] [IsLinearOrder R] [OrderedRing R]

/-- The nearest-neighbour difference bound used in the bulk CFL estimate.
Each interior node occurs on two edges, giving the factor four. -/
theorem difference_bound (x y : R) : (x-y)^2 ≤ 2*(x^2+y^2) := by
  have h : 0 ≤ (x+y)^2 := sq_nonneg
  grind

end EMKit.FDTD

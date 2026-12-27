import Std

/-!
# Four-tile code checks

The positive Fourier kernel contributes successive factors i for the first
positive order. These are unnormalised sums before the common origin phase,
division by four and rectangular-cell sinc factor. Each tile is (real, imaginary).
-/

open Std Lean.Grind
namespace EMKit.Metasurface

variable {R : Type} [CommRing R]

def first (a b c d : R × R) : R × R :=
  (a.1-b.2-c.1+d.2, a.2+b.1-c.2-d.1)

def reverseFirst (a b c d : R × R) : R × R :=
  (a.1+b.2-c.1-d.2, a.2-b.1-c.2+d.1)

def power (a : R × R) := a.1^2+a.2^2

/-- The two half-periods +1, −1 split the
first-order weights equally. A common complex scale is allowed. -/
theorem binary (x y : R) :
    let a := (x,y)
    let b := (-x,-y)
    power (first a a b b) = 8*power a ∧ power (reverseFirst a a b b) = 8*power a := by
  simp only [power,first,reverseFirst]
  grind

/-- Rotating clockwise in quarter turns gives a positive-order peak
and an exact null on the opposite side, for every complex starting tile. -/
theorem ramp (x y : R) :
    let a := (x,y)
    let b := (y,-x)
    let c := (-x,-y)
    let d := (-y,x)
    first a b c d = (4*x,4*y) ∧ reverseFirst a b c d = (0,0) := by
  simp only [first,reverseFirst, Prod.mk.injEq]
  grind

/-- The analytic uniform-load branch solves the same projected equation
as elimination. With real cosine q and load g+i b, clear the denominator
(q+g)²+b² from E = 2q/(q+g+i b). -/
theorem uniform_load (q g b : R) :
    let x := 2*q*(q+g)
    let y := -2*q*b
    (q+g)*x - b*y = 2*q*((q+g)^2+b^2) ∧ (q+g)*y+b*x = 0 := by
  grind

end EMKit.Metasurface

import Std

/-!
# Effective parameter algorithms

These polynomial identities can be read over complex phasors with exp(+iωt).
The retrieval identities retain the denominators, so their use for division
requires nonsingular slab data. They do not decide the phase branch or bound
rounding error.
-/

open Std Lean.Grind

namespace EMKit.Effective

variable {R : Type} [CommRing R]

/-- The two Bruggeman roots a and d have product −hi/2. This permits
recovery of the small root without subtracting nearby large numbers. -/
theorem rationalise (a d b u h i : R) (ha : 4*a=b+u) (hd : 4*d=b-u)
    (hu : u^2=b^2+8*h*i) :
    8*(2*a*d+h*i)=0 := by
  have h₁ : 4*a*(4*d) = (b+u)*(b-u) := by rw [ha,hd]
  grind

/-- With interface reflection g and propagation p, put D=1−g²p².
The slab observations are g(1−p²)/D and p(1−g²)/D. Clearing D
in t=p(1−rg) verifies the inverse propagation step. -/
theorem propagation (g p : R) :
    p*(1-g^2)=p*((1-g^2*p^2)-g*(1-p^2)*g) := by grind

/-- Vacuum-relative impedance satisfies Z=(1+g)/(1−g). In the
difference-of-squares retrieval, the two common factors cancel. -/
theorem impedance (g p : R) :
    ((1-g^2*p^2)+g*(1-p^2))^2-(p*(1-g^2))^2 =
      (1+g)^2*(1-p^2)*(1-g^2*p^2) ∧
    ((1-g^2*p^2)-g*(1-p^2))^2-(p*(1-g^2))^2 =
      (1-g)^2*(1-p^2)*(1-g^2*p^2) := by grind

/-- In the ring batch, subtract the frequencies before forming the
difference of their squares. m is the row scale in Hz. -/
theorem scaled_ring (f f₀ γ m x y t : R) (hf : f=m*x) (hr : f₀=m*y)
    (hd : γ=m*t) :
    f₀^2-f^2=m^2*((y-x)*(y+x)) ∧ γ*f=m^2*(t*x) ∧ f^2=m^2*x^2 := by
  rw [hf, hr, hd]
  grind

end EMKit.Effective

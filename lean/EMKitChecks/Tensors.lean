import Std

/-!
# Uniaxial slab checks

Use exp(+iωt−ik·r), real u = kₓ/k₀ and normalised tangential fields
[U,V]. These identities over commutative rings check the scaled
characteristic matrix and its limits before floating-point rounding.
-/

namespace EMKit.Tensors
open Lean.Grind
variable {R : Type} [CommRing R]

/-- The shifted normal generator [0,g; f,0] squares to h² times
the identity. Check on an arbitrary incident state. -/
theorem generator (f g h U V : R) (dispersion : h^2 = f*g) :
    g*(f*U) = h^2*U ∧ f*(g*V) = h^2*V := by
  rw [dispersion]
  constructor <;> grind

/-- With w = exp(−iKh), C = w cos(Kh), S = iw sin(Kh)/h,
the scaled transfer matrix has determinant w². Clear denominators,
including h, so the check also holds at h = 0. -/
theorem scaled_det (h C S w : R) (hc : 2*C = 1+w^2) (hs : 2*h*S = 1-w^2) :
    4*(C^2-h^2*S^2) = 4*w^2 := by
  calc
    _ = (2*C)^2-(2*h*S)^2 := by grind
    _ = _ := by rw [hc, hs]; grind

/-- With vacuum admittance p, match [1+r,p(1−r)] on the left
to [t,pt] on the right. D is the transmission denominator and N
the reflected U numerator. These are the two boundary equations
after removing the common longitudinal phase and multiplying by D. -/
theorem matching (p C S f g : R) :
    let D := 2*p*C + (g*p^2+f)*S
    let N := (g*p^2-f)*S
    D+N = 2*p*(C+S*g*p) ∧ p*(D-N) = 2*p*(S*f+C*p) := by
  dsimp
  constructor <;> grind

/-- At an electric zero the reflected and transmitted powers have
numerators K² and 4 over denominator 4+K². -/
theorem electric_zero (K Rfl Tr : R) (hr : Rfl*(4+K^2) = K^2)
    (ht : Tr*(4+K^2) = 4) : (Rfl+Tr)*(4+K^2) = 4+K^2 := by
  grind

end EMKit.Tensors

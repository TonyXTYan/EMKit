import Std

/-!
# Checks for the Fourier modal solver

Use exp(+iωt), t = k₀z and the scaled tangential fields F,G.
The modal second-order equation is F″ = −λF. The local transfer
coefficients are c = cos(√λ t) and s = t sinc(√λ t), continued
to λ < 0. These are exact identities after truncation.
-/

namespace EMKit.Grating
open Std Lean.Grind

variable {R : Type} [CommRing R]

/-- A Jacobi rotation of two real rows preserves all column inner
products, including the orthogonality of the accumulated eigenbasis. -/
theorem jacobi (a b x y c s : R) (h : c^2+s^2=1) :
    (c*a-s*b)*(c*x-s*y)+(s*a+c*b)*(s*x+c*y) = a*x+b*y := by
  grind

/-- The regular transfer basis F′ = −iG, G′ = −iλF preserves
Re(F conj G), including the cutoff case λ = 0, c = 1, s = t. -/
theorem modal_flux (x y u v c s lam : R) (h : c^2+lam*s^2=1) :
    (c*x+s*v)*(c*u+lam*s*y)+(c*y-s*u)*(c*v-lam*s*x) = x*u+y*v := by
  grind

/-- With real decay p, the two decaying columns of an evanescent
mode carry only an interference flux. It depends on the product of
the two decay factors, hence is the same at both ends of a layer. -/
theorem evanescent (a b c d p q k : R) :
    (p*a+q*c)*(k*(p*b-q*d)) + (p*b+q*d)*(k*(q*c-p*a)) =
      2*k*p*q*(b*c-a*d) := by
  grind

/-- A row elimination step preserves the equation in exact arithmetic
when the pivot row already satisfies its own equation. -/
theorem eliminate (a b x y z u v w m : R) (h : a*x+b*y=z) :
    (u-m*a)*x + (v-m*b)*y - (w-m*z) = u*x+v*y-w := by
  grind

end EMKit.Grating

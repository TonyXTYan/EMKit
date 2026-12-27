import Std

/-!
# Exact algebra of Kerr split steps

Each complex channel is in √W. The numerical rotation is idealised by
a unit sine/cosine pair. The coherent substep assumes a solved midpoint.
These identities concern individual steps and do not bound the global
splitting error or the floating-point residual.
-/

open Std Lean.Grind

namespace EMKit.Kerr

variable {R : Type} [CommRing R]

/-- A frozen real self- or cross-phase angle changes no power. -/
theorem rotation (x y c s : R) (unit : c^2+s^2=1) :
    (c*x-s*y)^2 + (s*x+c*y)^2 = x^2+y^2 := by
  have h : (c^2+s^2)*(x^2+y^2) = x^2+y^2 := by rw [unit]; grind
  grind

/-- Signed exchange for one channel. Let x+iy be the midpoint of the
channel and u+iv its partner. t+ih combines the other pair with the
coupling. w is the channel frequency ratio and dx,dy are half increments. -/
theorem channel (x y u v t h w dx dy : R)
    (ha : 2*dx = w*(t*v-h*u)) (hb : 2*dy = w*(t*u+h*v)) :
    (x+dx)^2+(y+dy)^2-((x-dx)^2+(y-dy)^2) =
    2*w*(t*(x*v+y*u)-h*(x*u-y*v)) := by
  have step : (x+dx)^2+(y+dy)^2-((x-dx)^2+(y-dy)^2) =
      2*(x*(2*dx)+y*(2*dy)) := by grind
  rw [step, ha, hb]
  grind

/-- AB = a + ib and CD = c + id at the midpoint. The incoming pair uses
conj(P) CD and the outgoing pair P AB where P = p + iq. Their exchange
rates are exact opposites before multiplying by frequency weights. -/
theorem pair_exchange (a b c d p q : R) :
    (p*c+q*d)*b-(p*d-q*c)*a = -((p*a-q*b)*d-(p*b+q*a)*c) := by grind

/-- For a degenerate pump, each internal copy has half the physical pump
power. Together the copies give the correct pump product factor in the
sideband equations and the common self-phase power in the rotation. -/
theorem split_pump (a b k : R) (hk : 2*k^2 = 1) :
    2*((k*a)^2-(k*b)^2) = a^2-b^2 ∧
    2*(2*(k*a)*(k*b)) = 2*a*b ∧
    2*((k*a)^2+(k*b)^2) = a^2+b^2 := by
  have h₁ := congrArg (fun t => t*a^2) hk
  have h₂ := congrArg (fun t => t*b^2) hk
  have h₃ := congrArg (fun t => t*a*b) hk
  grind

end EMKit.Kerr

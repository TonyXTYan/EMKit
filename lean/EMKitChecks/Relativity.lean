import Std

/-!
# Exact checks for js/relativity.js

Use passive observer velocity β in units of c, E and F = cB in V/m.
The checks below clear denominators, with |β| < 1 and γ > 0 understood
when interpreting them as quotients. They do not bound rounding errors.
-/

namespace EMKit.Relativity
open Lean.Grind
variable {R : Type} [CommRing R]

/-- The x component of the nested cross-product update agrees with
γ(E + β × F) − γ² β(β·E)/(γ+1). Cycle the axes for y and z and substitute
(F, −E) for the magnetic update. Here (u,v,w) = β, (x,y,z) = E, and a
is the x component of β × F. -/
theorem boost_component (u v w x y z a g : R)
    (hg : g^2 * (1-u^2-v^2-w^2) = 1) :
    let b := v*(u*y-v*x)-w*(w*x-u*z)
    (g+1)*x + g*((g+1)*a-g*b) =
      (g+1)*g*(x+a)-g^2*u*(u*x+v*y+w*z) := by
  have hx := congrArg (fun t => t*x) hg
  dsimp only at *
  grind

/-- For m = β·r̂, q = 1−|β|² and w = √(m²+q), the receding-source
branch 1/(w−m) equals (w+m)/q. Both express cΔt / |r|. -/
theorem receding (m q w : R) (hw : w^2=m^2+q) :
    (w+m)*(w-m)=q := by
  grind

/-- The computed positive ratio t = cΔt / |r| solves the past null-cone
equation. Its sign and the subluminal domain distinguish the physical root. -/
theorem light_cone (m q w t : R) (hw : w^2=m^2+q) (ht : (w-m)*t=1) :
    q*t^2-2*m*t-1=0 := by
  rw [← receding m q w hw, show (w+m)*(w-m)*t^2 = (w+m)*t*((w-m)*t) by grind, ht]
  grind

/-- The positive form of κ used by the supplied-event calculation:
for a unit light direction n and q = 1−|β|², 2κ = q + |n−β|². -/
theorem beaming (a b c u v w : R) (hn : a^2+b^2+c^2=1) :
    2*(1-(a*u+b*v+c*w)) =
      (1-u^2-v^2-w^2)+(a-u)^2+(b-v)^2+(c-w)^2 := by
  grind

end EMKit.Relativity

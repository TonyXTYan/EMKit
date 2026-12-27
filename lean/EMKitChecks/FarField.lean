import Std

/-!
# PCB far-zone projection

Exact identities for `project` in `labs/radio/web/board/far.js`. The right-handed
Cartesian frame uses azimuth clockwise from +y towards +x, elevation towards +z
and exp(+iωt) phasors. J and N are the summed, phase-weighted equivalent currents
n × (Z₀ H) and n × E in common field units. Each quadrature projects separately.
This checks the orientation and algebra after summation. It does not bound
interpolation, phase drift, angular quadrature or finite-window errors.
-/

open Std Lean.Grind Lean.Grind.OrderedRing
namespace EMKit.FarField

variable {R : Type} [CommRing R]

structure Vec (R : Type) where
  x : R
  y : R
  z : R

def dot (v w : Vec R) := v.x*w.x + v.y*w.y + v.z*w.z
def cross (v w : Vec R) : Vec R :=
  ⟨v.y*w.z - v.z*w.y, v.z*w.x - v.x*w.z, v.x*w.y - v.y*w.x⟩

/-- The two signed projection sums match J transverse + u × N.
For unit sine/cosine pairs (sa, ca) and (se, ce), the azimuth axis A
satisfies A × u = B, where B is the elevation axis. -/
theorem projection (sa ca se ce : R) (j n : Vec R)
    (ha : sa^2 + ca^2 = 1) (he : se^2 + ce^2 = 1) :
    let u : Vec R := ⟨sa*ce, ca*ce, se⟩
    let a : Vec R := ⟨ca, -sa, 0⟩
    let b : Vec R := ⟨-sa*se, -ca*se, ce⟩
    let projected := fun v => dot v j - dot v u * dot u j + dot v (cross u n)
    projected a = dot a j + dot b n ∧ projected b = dot b j - dot a n := by
  dsimp only
  have h₁ : (sa^2 + ca^2) * (se*ce) = se*ce := by rw [ha]; grind
  have h₂ : (sa^2 + ca^2) * n.z = n.z := by rw [ha]; grind
  have h₃ : (se^2 + ce^2) * (ca*n.x) = ca*n.x := by rw [he]; grind
  have h₄ : (se^2 + ce^2) * (sa*n.y) = sa*n.y := by rw [he]; grind
  have hb : dot (⟨-sa*se, -ca*se, ce⟩ : Vec R) ⟨sa*ce, ca*ce, se⟩ = 0 := by
    simp only [dot]; grind
  rw [hb]
  simp only [dot, cross]
  grind

/-- One column step of the phase recurrence preserves a unit phasor
when the step itself has unit modulus. -/
theorem phase_step (x y co si : R) (h : x^2 + y^2 = 1) (hs : co^2 + si^2 = 1) :
    (x*co-y*si)^2 + (y*co+x*si)^2 = 1 := by
  have : (x^2 + y^2) * (co^2 + si^2) = 1 := by rw [h, hs]; grind
  grind

/-- The signed circular component lies between minus and plus total
power. For nonzero power the exact absolute ratio needs no clamp. -/
theorem circularity [LE R] [LT R] [LawfulOrderLT R] [IsLinearOrder R] [OrderedRing R]
    (ar ai vr vi : R) :
    let power := ar^2 + ai^2 + vr^2 + vi^2
    let spin := 2*(ar*vi - ai*vr)
    (-power) ≤ spin ∧ spin ≤ power := by
  have h₁ : 0 ≤ (ar + vi)^2 := sq_nonneg
  have h₂ : 0 ≤ (ar - vi)^2 := sq_nonneg
  have h₃ : 0 ≤ (ai + vr)^2 := sq_nonneg
  have h₄ : 0 ≤ (ai - vr)^2 := sq_nonneg
  grind

end EMKit.FarField

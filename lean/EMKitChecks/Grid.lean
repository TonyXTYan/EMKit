import Std

/-!
# Bulk identities for the 3D Yee stencil in labs/radio/web/board/fdtd.js

The flattened index is an integer, with neighbour offsets x, y, z. Use the
positive strides (1, nx, nx*ny) and coefficient −S for the magnetic half-step
on Z₀ H. Use the negative strides and coefficient −S/εᵣ for the electric
half-step on E. The second minus converts the reversed difference into the
backward derivative. Values are in V/m and differences omit the common pitch.

These are local exact-arithmetic statements. All accessed indices must lie in
the unclamped, undamped interior. No current injection, absorbing boundary or
rounding is modelled. Neither divergence has to be zero initially.
-/

namespace EMKit.Grid

open Lean.Grind
variable {R : Type} [CommRing R]

/-- Components sampled at their own staggered sites with a common index. -/
structure Field (R : Type) where
  x : Int → R
  y : Int → R
  z : Int → R

def diff (s : Int) (f : Int → R) (p : Int) := f (p + s) - f p

def grad (x y z : Int) (f : Int → R) : Field R :=
  ⟨diff x f, diff y f, diff z f⟩

def curl (x y z : Int) (f : Field R) : Field R :=
  ⟨fun p => diff y f.z p - diff z f.y p,
   fun p => diff z f.x p - diff x f.z p,
   fun p => diff x f.y p - diff y f.x p⟩

def div (x y z : Int) (f : Field R) (p : Int) :=
  diff x f.x p + diff y f.y p + diff z f.z p

theorem diff_comm (x y : Int) (f : Int → R) (p : Int) :
    diff x (diff y f) p = diff y (diff x f) p := by
  unfold diff
  rw [Int.add_right_comm p x y]
  grind

/-- An edge field from potential differences has no discrete circulation. -/
theorem curl_grad (x y z : Int) (f : Int → R) :
    curl x y z (grad x y z f) = ⟨fun _ => 0, fun _ => 0, fun _ => 0⟩ := by
  simp only [grad, curl]
  congr 1 <;> funext p <;> rw [diff_comm] <;> grind

/-- Curl contributions on opposite oriented faces cancel in the net flux. -/
theorem div_curl (x y z : Int) (f : Field R) (p : Int) :
    div x y z (curl x y z f) p = 0 := by
  have a := diff_comm x y f.z p
  have b := diff_comm y z f.x p
  have c := diff_comm z x f.y p
  simp only [div, curl, diff] at *
  grind

/-- Add a curl term with one scalar coefficient for the whole stencil. -/
def advance (s : R) (f g : Field R) : Field R :=
  ⟨fun p => f.x p + s * g.x p,
   fun p => f.y p + s * g.y p,
   fun p => f.z p + s * g.z p⟩

/-- A homogeneous half-step preserves the corresponding divergence. -/
theorem div_advance (x y z : Int) (s : R) (f g : Field R) (p : Int) :
    div x y z (advance s f (curl x y z g)) p = div x y z f p := by
  have h : s * div x y z (curl x y z g) p = 0 := by rw [div_curl]; grind
  simp only [div, diff, advance] at *
  grind

/-- Multiply each component by the coefficient on its own edge. -/
def weight (a f : Field R) : Field R :=
  ⟨fun p => a.x p * f.x p,
   fun p => a.y p * f.y p,
   fun p => a.z p * f.z p⟩

/-- In a static dielectric, use permittivity b on each edge and signed step
coefficient a such that bᵢ aᵢ = −S. The conserved divergence is that of b E
(proportional to electric displacement), even across dielectric interfaces. -/
theorem div_displacement (x y z : Int) (s : R) (a b e h : Field R)
    (hx : ∀ p, b.x p * a.x p = s) (hy : ∀ p, b.y p * a.y p = s)
    (hz : ∀ p, b.z p * a.z p = s) (p : Int) :
    div x y z (weight b (advance 1 e (weight a (curl x y z h)))) p =
    div x y z (weight b e) p := by
  have scale (b a e f : R) (h : b * a = s) : b * (e + 1 * (a * f)) = b * e + s * f := by
    rw [← h]
    grind
  have update (f : Field R) :
      weight b (advance 1 e (weight a f)) = advance s (weight b e) f := by
    simp only [weight, advance]
    congr 1 <;> funext i <;> apply scale
    · exact hx i
    · exact hy i
    · exact hz i
  rw [update, div_advance]

end EMKit.Grid

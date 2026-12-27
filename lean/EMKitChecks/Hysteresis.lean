import Std

/-!
# Accounting for a discretised magnetic domain population

Signs are represented by Bool and true means +1. Each weight is a
saturation contribution in A/m. Thresholds down and up are also A/m.
No statement about angular sampling error or physical parameter fits
is implied by the algebraic identities.
-/

namespace EMKit.Hysteresis

open Lean.Grind

variable {R : Type} [CommRing R]

/-- Net irreversible magnetisation in a batch of weighted signs. -/
def moment : List (R × Bool) → R
  | [] => 0
  | (w,s) :: rest => (if s then w else -w) + moment rest

def positiveWeight : List (R × Bool) → R
  | [] => 0
  | (w,s) :: rest => (if s then w else 0) + positiveWeight rest

def totalWeight : List (R × Bool) → R
  | [] => 0
  | (w,_) :: rest => w + totalWeight rest

/-- The weighted positive population and saturation weight determine the
signed moment for any finite batch, including nonuniform weights. -/
theorem population (domains : List (R × Bool)) :
    moment domains = 2*positiveWeight domains - totalWeight domains := by
  induction domains with
  | nil => simp only [moment, positiveWeight, totalWeight]; grind
  | cons head rest ih =>
    rcases head with ⟨w,s⟩
    cases s <;> simp only [moment, positiveWeight, totalWeight, ih] <;> grind

/-- The two crossing costs accumulated by relaySweep give the area of a
full rectangular loop even for thresholds that are off-centre. The
common factor μ₀ is omitted. -/
theorem double_switch (w down up : R) :
    w*(up-down) + w*(up-down) = up*(2*w) + down*(-2*w) := by
  grind

/-- For a half-wave antisymmetric signal each opposite sample pair
cancels in an even Fourier mode and doubles in an odd one. The weight
is one real or imaginary quadrature of the corresponding DFT bin. -/
theorem half_cycle (sample weight : R) :
    sample*weight + (-sample)*weight = 0 ∧
    sample*weight + (-sample)*(-weight) = 2*sample*weight := by
  grind

/-- A relay with the same sign before and after a monotone interval
contributes no loss. A change of sign contributes w times the threshold
gap, always nonnegative for valid relays. -/
theorem loss_nonneg [LE R] [LT R] [Std.LawfulOrderLT R] [Std.IsLinearOrder R]
    [OrderedRing R] (w down up : R) (hw : 0 ≤ w) (order : down < up)
    (before after : Bool) :
    0 ≤ if before = after then 0 else w*(up-down) := by
  have h := OrderedRing.mul_nonneg hw (show 0 ≤ up-down by grind)
  grind

end EMKit.Hysteresis

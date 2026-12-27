import Std

/-!
# Periodic masking and feature counts

Use integer Yee indices, including negative indices crossing the low
boundary of a periodic cell. Counts refer to an aligned, resolved grid.
They make no claim about the convergence of an electromagnetic observable.
-/

namespace EMKit.UnitCells

/-- Period translation leaves the index of a wrapped metal sample fixed.
A periodic mask has no field phase even when fields carry a Bloch phase. -/
theorem translate (i n k : Int) : (i+n*k)%n = i%n := by
  exact Int.add_mul_emod_self_left i n k

/-- Each periodic sample lands inside a positive period. This includes
negative coordinates of an opening crossing the low boundary. -/
theorem inside (i n : Int) (h : 0 < n) : 0 ≤ i%n ∧ i%n < n := by
  exact ⟨Int.emod_nonneg _ (by omega), Int.emod_lt_of_pos _ h⟩

/-- For any one component, each aligned rectangular opening removes w h
samples per plane. Two films with t planes each leave the spacer untouched. -/
theorem fishnet (nx ny t s w h : Int) :
    2*t*(nx*ny-w*h) + 2*t*w*h + s*nx*ny = (2*t+s)*nx*ny := by grind

/-- A split cut on the positive side of the ring cannot remove the
opposite bridge. The exact predicate omits the radial boundary tolerance. -/
theorem bridge (r R z x g : Int) (hz : z < 0) (hi : r*r < x*x+z*z) (ho : x*x+z*z ≤ R*R) :
    r*r < x*x+z*z ∧ x*x+z*z ≤ R*R ∧ ¬ (0 ≤ z ∧ -g ≤ x ∧ x < g) := by
  exact ⟨hi, ho, fun h => (by omega : ¬ 0 ≤ z) h.1⟩

end EMKit.UnitCells

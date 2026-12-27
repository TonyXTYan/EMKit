import Std
import EMKitChecks.Benchmarks
import EMKitChecks.BoxFlux
import EMKitChecks.Volume
import EMKitChecks.Geometry
import EMKitChecks.UnitCells
import EMKitChecks.Ports
import EMKitChecks.NearFar
import EMKitChecks.Adjoint
import EMKitChecks.Effective
import EMKitChecks.Tensors
import EMKitChecks.Sheets
import EMKitChecks.Photonic
import EMKitChecks.Grating
import EMKitChecks.Transformation
import EMKitChecks.Modulation
import EMKitChecks.Hysteresis
import EMKitChecks.Kerr
import EMKitChecks.NLSE
import EMKitChecks.NonlinearMaxwell
import EMKitChecks.Resonator
import EMKitChecks.SpectralStep
import EMKitChecks.ThreeWave
import EMKitChecks.FDTD
import EMKitChecks.Magnetostatics
import EMKitChecks.Materials
import EMKitChecks.Modes
import EMKitChecks.Multilayer
import EMKitChecks.Relativity
import EMKitChecks.Echo
import EMKitChecks.FarField
import EMKitChecks.Grid
import EMKitChecks.Port
import EMKitChecks.Slab
import EMKitChecks.Metasurface
import EMKitChecks.Poling
import EMKitChecks.Waves

open Std Lean.Grind Lean.Grind.OrderedRing
namespace EMKit
variable {R : Type} [CommRing R] [LE R] [LT R] [LawfulOrderLT R] [IsLinearOrder R] [OrderedRing R]

theorem sq_le_one (x : R) (lo : -1 ≤ x) (hi : x ≤ 1) : x^2 ≤ 1 := by
  have a : 0 ≤ 1 + x := by grind
  have b : 0 ≤ 1 - x := by grind
  have := mul_nonneg a b
  grind

theorem sq_le_self (x : R) (lo : 0 ≤ x) (hi : x ≤ 1) : x^2 ≤ x := by
  have := mul_le_mul_of_nonneg_left hi lo
  grind

/-- Twenty times the facet return, to use integer coefficients. -/
def facet20 (x : R) := 3 * x^2 + 17 * x^32

theorem facet_bounds (x : R) (lo : -1 ≤ x) (hi : x ≤ 1) :
    0 ≤ facet20 x ∧ facet20 x ≤ 20 * x^2 ∧ 20 * x^2 ≤ 20 := by
  have h2 := sq_le_one x lo hi
  have h4 := sq_le_self (x^2) sq_nonneg h2
  have h8 := sq_le_self ((x^2)^2) sq_nonneg (by grind)
  have h16 := sq_le_self (((x^2)^2)^2) sq_nonneg (by grind)
  have h32 := sq_le_self ((((x^2)^2)^2)^2) sq_nonneg (by grind)
  have h0 : 0 ≤ ((((x^2)^2)^2)^2)^2 := sq_nonneg
  have hh : ((((x^2)^2)^2)^2)^2 = x^32 := by grind
  have h1 : 0 ≤ x^2 := sq_nonneg
  unfold facet20
  grind

omit [LE R] [LT R] [LawfulOrderLT R] [IsLinearOrder R] [OrderedRing R] in
theorem facet_reversal (x : R) : facet20 (-x) = facet20 x := by
  unfold facet20
  grind

/-- Nonnegative feed amplitude and quadratures of a unit phasor. -/
structure Feed (R : Type) [CommRing R] [LE R] where
  a : R
  u : R
  v : R
  amp : 0 ≤ a
  unit : u^2 + v^2 = 1

def total : List (Feed R) → R
  | [] => 0
  | f :: fs => f.a + total fs

def re : List (Feed R) → R
  | [] => 0
  | f :: fs => f.a * f.u + re fs

def im : List (Feed R) → R
  | [] => 0
  | f :: fs => f.a * f.v + im fs

private theorem dot_le_one (f g : Feed R) : f.u * g.u + f.v * g.v ≤ 1 := by
  have h1 : 0 ≤ (f.u - g.u)^2 := sq_nonneg
  have h2 : 0 ≤ (f.v - g.v)^2 := sq_nonneg
  have := f.unit
  have := g.unit
  grind

private theorem dot_le_total (f : Feed R) (fs : List (Feed R)) :
    f.u * re fs + f.v * im fs ≤ total fs := by
  induction fs with
  | nil => simp only [re, im, total]; grind
  | cons g gs ih =>
    have := mul_le_mul_of_nonneg_left (dot_le_one f g) g.amp
    simp only [re, im, total]
    grind

/-- The numerator of the custom power pattern never exceeds its denominator. -/
theorem array_bound (fs : List (Feed R)) : (re fs)^2 + (im fs)^2 ≤ (total fs)^2 := by
  induction fs with
  | nil => simp only [re, im, total]; grind
  | cons f gs ih =>
    have := mul_le_mul_of_nonneg_left (dot_le_total f gs) f.amp
    have h : f.a^2 * (f.u^2 + f.v^2) = f.a^2 := by rw [f.unit]; grind
    simp only [re, im, total]
    grind

/-- Conjugating each propagation phasor for steering gives a real unit factor. -/
def steer (f : Feed R) : Feed R :=
  ⟨f.a, f.u * f.u - f.v * (-f.v), f.u * (-f.v) + f.v * f.u, f.amp, by
    have := f.unit
    grind⟩

theorem steered_peak (fs : List (Feed R)) :
    re (fs.map steer) = total fs ∧ im (fs.map steer) = 0 ∧ total (fs.map steer) = total fs := by
  induction fs with
  | nil => simp [re, im, total]
  | cons f gs ih =>
    have := f.unit
    have h : f.a * (f.u^2 + f.v^2) = f.a := by rw [f.unit]; grind
    simp only [List.map_cons, re, im, total, ih.1, ih.2.1, ih.2.2]
    unfold steer
    grind

/-- With S = 11/20, q = S² (x²+y²+z²) / εᵣ, where each coordinate
is sin(kᵢ Δx / 2). Use z = 0 in TMz. Clear the positive denominator. -/
theorem yee_cfl (x y z ε q : R) (hx : x^2 ≤ 1) (hy : y^2 ≤ 1) (hz : z^2 ≤ 1)
    (he : 1 ≤ ε) (hq : 400 * ε * q = 121 * (x^2 + y^2 + z^2)) :
    0 ≤ q ∧ 400 * q ≤ 363 ∧ q < 1 := by
  have hx0 : 0 ≤ x^2 := sq_nonneg
  have hy0 : 0 ≤ y^2 := sq_nonneg
  have hz0 : 0 ≤ z^2 := sq_nonneg
  have h0 : 0 ≤ q := by
    by_cases h : 0 ≤ q
    · exact h
    have := mul_neg_of_pos_of_neg (show 0 < ε by grind) (show q < 0 by grind)
    grind
  have := mul_le_mul_of_nonneg_right he h0
  grind

def nextE (q e prev : R) := 2 * (1 - 2 * q) * e - prev
def energy (q e prev : R) := (1 - q) * (e - prev)^2 + q * (e + prev)^2

omit [LE R] [LT R] [LawfulOrderLT R] [IsLinearOrder R] [OrderedRing R] in
/-- x component of the second difference after eliminating H in the
transverse bulk stencil. Cycle x,y,z for the two other components.
The coefficient a is S² / εᵣ and x,y,z are the three half-angle sines. -/
theorem yee_recurrence (x y z ex ey ez prev a : R) (ht : x*ex + y*ey + z*ez = 0) :
    2*ex - prev + 4*a*(y*(x*ey-y*ex) - z*(z*ex-x*ez)) =
    nextE (a*(x^2+y^2+z^2)) ex prev := by
  have h : 4*a*x*(x*ex + y*ey + z*ez) = 0 := by rw [ht]; grind
  unfold nextE
  grind

omit [LE R] [LT R] [LawfulOrderLT R] [IsLinearOrder R] [OrderedRing R] in
/-- Quadratic invariant of a lossless transverse mode in homogeneous material. -/
theorem yee_energy (q e prev : R) : energy q (nextE q e prev) e = energy q e prev := by
  unfold energy nextE
  grind

theorem energy_pos (q e prev : R) (h0 : 0 < q) (h1 : q < 1) (hne : e ≠ 0 ∨ prev ≠ 0) :
    0 < energy q e prev := by
  unfold energy
  have ht : 0 < 1 - q := by grind
  by_cases h : e = prev
  · have hn : e + prev ≠ 0 := by grind
    have := mul_pos h0 (sq_pos hn)
    grind
  · have := mul_pos ht (sq_pos (show e - prev ≠ 0 by grind))
    have := mul_nonneg (show 0 ≤ q by grind) (show 0 ≤ (e + prev)^2 from sq_nonneg)
    grind
end EMKit

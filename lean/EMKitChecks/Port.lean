import Std

/-!
# Exact checks for EMKit's PCB port

Checks of portPoint and outgoing in labs/radio/web/board/port.js.

Use peak phasors with exp(+iωt) and current into the load. After resolving
a nonzero current, let Z = r + i x be the input impedance including series
loss. All impedances are in ohms. The reference z is real and positive.
The power fractions below are dimensionless. We clear a common positive
denominator d to check the code's algebra before floating-point clamping.
No statement about DFT resolution, rounding or the field solver is implied.
-/

open Std Lean.Grind Lean.Grind.OrderedRing
namespace EMKit.Port

variable {R : Type} [CommRing R]

def d (r x z : R) := (r + z)^2 + x^2
def reNum (r x z : R) := r^2 + x^2 - z^2
def imNum (x z : R) := 2*z*x
def acceptedNum (r z : R) := 4*r*z

/-- Multiplying the computed Γ by Z + z recovers Z − z in both quadratures. -/
theorem reflection (r x z : R) :
    (r+z)*reNum r x z - x*imNum x z = (r-z)*d r x z ∧
    (r+z)*imNum x z + x*reNum r x z = x*d r x z := by
  unfold reNum imNum d
  grind

/-- After division by d², reflected and accepted power fractions sum to one. -/
theorem power_balance (r x z : R) :
    (reNum r x z)^2 + (imNum x z)^2 + acceptedNum r z * d r x z = (d r x z)^2 := by
  unfold reNum imNum acceptedNum d
  grind

/-- The code uses (1 + g)² / m for VSWR, with g = |Γ| and m the accepted
fraction. This is the cross product with (1 + g) / (1 − g). The ratio is
only interpreted for g < 1. At g = 1 the interface reports infinity. -/
theorem vswr (g m : R) (h : m + g^2 = 1) :
    (1 + g)^2 * (1 - g) = (1 + g) * m := by
  have : g * (m + g^2) = g := by rw [h]; grind
  grind

/-- Midpoint work balance for the lumped feed in createPort.advance.
The current solve uses total series resistance r = z + loss and gap
coefficient k in ohms. Twice the source power (W) splits into gap power
and resistor heating. No boundary or spatial energy estimate is assumed. -/
theorem midpoint_power (source old free k r i : R)
    (solve : (2*r + k)*i = 2*source - old - free) :
    let corrected := free + k*i
    2*source*i = (old + corrected)*i + 2*r*i^2 := by
  have h := congrArg (fun v => v*i) solve
  dsimp only at *
  grind

/-- One quadrature of the outgoing power on a face with outward normal
s times a Cartesian axis. In cyclic tangent coordinates the stored N and J
are n × E and n × (Z₀ H), so h here denotes Z₀ H. Adding this expression for
the two quadratures gives the real part with conjugated H. -/
theorem outgoing (s eb ec hb hc : R) (hs : s^2 = 1) :
    let nb := -s * ec
    let nc := s * eb
    let jb := -s * hc
    let jc := s * hb
    s * (nb * jc - nc * jb) = s * (eb * hc - ec * hb) := by
  dsimp only
  have h : s^2 * (eb * hc - ec * hb) = eb * hc - ec * hb := by rw [hs]; grind
  have : s * (s^2 * (eb * hc - ec * hb)) = s * (eb * hc - ec * hb) := by rw [h]
  grind

variable [LE R] [LT R] [LawfulOrderLT R] [IsLinearOrder R] [OrderedRing R]

/-- For a passive input the denominator is positive and 0 ≤ match ≤ 1. -/
theorem passive (r x z : R) (hr : 0 ≤ r) (hz : 0 < z) :
    0 < d r x z ∧ 0 ≤ acceptedNum r z ∧ acceptedNum r z ≤ d r x z := by
  have hp : 0 < (r+z)^2 := sq_pos (by grind)
  have hx : 0 ≤ x^2 := sq_nonneg
  have hm : 0 ≤ (r-z)^2 := sq_nonneg
  have := mul_nonneg hr (show 0 ≤ z by grind)
  unfold acceptedNum d
  grind

/-- For a passive input all incident power is accepted exactly at a match. -/
theorem perfect_match (r x z : R) (hr : 0 ≤ r) (hz : 0 < z) :
    (0 < d r x z ∧ acceptedNum r z = d r x z) ↔ r = z ∧ x = 0 := by
  have hp := (passive r x z hr hz).1
  have hx : 0 ≤ x^2 := sq_nonneg
  have hm : 0 ≤ (r-z)^2 := sq_nonneg
  unfold acceptedNum d at *
  by_cases h : r = z
  · by_cases k : x = 0
    · grind
    · have := sq_pos k
      grind
  · have := sq_pos (show r-z ≠ 0 by grind)
    grind

/-- Zero total resistance gives zero accepted power and unit reflected power,
including a short circuit. Efficiency would divide by zero in this case. -/
theorem reactive (x z : R) (hz : 0 < z) :
    0 < d 0 x z ∧ acceptedNum 0 z = 0 ∧
    (reNum 0 x z)^2 + (imNum x z)^2 = (d 0 x z)^2 := by
  have hp := (passive 0 x z (by grind) hz).1
  have hb := power_balance 0 x z
  unfold acceptedNum at *
  grind

end EMKit.Port

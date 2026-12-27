import Std

/-!
# Cartesian box flux and the two-point Gauss rule

Use outward normals and right-handed Cartesian axes. The three positive
half-lengths are in m. Electric field is in V/m, its gradient in V/m²
and electric flux in V m. Panel coordinates u,v range from −1 to 1.

All statements are polynomial identities. Over the reals take g = 1/√3.
The reference moments on [−1,1] for powers 0 through 3 are 2, 0, 2/3, 0.
We check the rule against those moments with denominators cleared. This
does not formalise integration, estimate quadrature error for general
fields, handle singularities or bound floating-point rounding.
-/

namespace EMKit.BoxFlux

open Lean.Grind

variable {R : Type} [CommRing R]

/-- The two weights on the reference interval are both one. -/
def gauss (g : R) (f : R → R) := f (-g) + f g

/-- Odd terms vanish for any symmetric node pair. -/
theorem odd_cancel (g : R) (f : R → R) (odd : ∀ u, f (-u) = -f u) :
    gauss g f = 0 := by
  unfold gauss
  rw [odd]
  grind

/-- Coefficients in ascending powers of one reference coordinate. -/
structure Cubic (R : Type) where
  a : R
  b : R
  c : R
  d : R

def eval (p : Cubic R) (u : R) := p.a + p.b*u + p.c*u^2 + p.d*u^3

/-- Three times the weighted sample sum equals three times the exact
cubic integral on [−1,1]. Both signs of g give the same rule. -/
theorem cubic_exact (g : R) (hg : 3*g^2 = 1) (p : Cubic R) :
    3 * gauss g (eval p) = 6*p.a + 2*p.c := by
  have h := congrArg (fun s => p.c*s) hg
  unfold gauss eval
  grind

/-- The inner rule acts in u, the outer in v. The Jacobian is the product
of the two physical panel half-lengths h,k. -/
def panel (g h k : R) (f : R → R → R) :=
  h*k * gauss g (fun v => gauss g (fun u => f u v))

/-- The four coefficients in u are arbitrary cubics in v. -/
def bicubic (a b c d : Cubic R) (u v : R) :=
  eval ⟨eval a v, eval b v, eval c v, eval d v⟩ u

/-- Tensor-product exactness for degree at most three in each coordinate.
Only the four even-even moments survive. -/
theorem bicubic_exact (g h k : R) (hg : 3*g^2 = 1) (a b c d : Cubic R) :
    9 * panel g h k (bicubic a b c d) =
      4*h*k * (9*a.a + 3*a.c + 3*c.a + c.c) := by
  let row (v : R) := gauss g (fun u => bicubic a b c d u v)
  have inner (v : R) : 3 * row v = 6*eval a v + 2*eval c v :=
    cubic_exact g hg ⟨eval a v, eval b v, eval c v, eval d v⟩
  have outer : 3 * gauss g row = 6 * gauss g (eval a) + 2 * gauss g (eval c) := by
    have hm := inner (-g)
    have hp := inner g
    unfold gauss
    grind
  have both : 9 * gauss g row = 4 * (9*a.a + 3*a.c + 3*c.a + c.c) := by
    have ha := cubic_exact g hg a
    have hc := cubic_exact g hg c
    grind
  change 9 * (h*k * gauss g row) = _
  rw [show 9 * (h*k * gauss g row) = h*k * (9 * gauss g row) by grind, both]
  grind

/-- A normal component with centre value e and tangential derivatives
a,b has the same panel flux as its constant centre value. -/
theorem affine_panel (g h k e a b : R) :
    panel g h k (fun u v => e + a*h*u + b*k*v) = (2*h)*(2*k)*e := by
  unfold panel gauss
  grind

/-- Replacing an affine panel by two adjacent panels of half-widths l,r
leaves the flux unchanged. Their centres move by −r and +l relative to
the original centre. The two identities allow repeated splits in either
tangential direction, including unequal subpanels. -/
theorem affine_split (g l r k e a b : R) :
    panel g (l+r) k (fun u v => e + a*(l+r)*u + b*k*v) =
      panel g l k (fun u v => (e-a*r) + a*l*u + b*k*v) +
      panel g r k (fun u v => (e+a*l) + a*r*u + b*k*v) ∧
    panel g k (l+r) (fun u v => e + a*k*u + b*(l+r)*v) =
      panel g k l (fun u v => (e-b*r) + a*k*u + b*l*v) +
      panel g k r (fun u v => (e+b*l) + a*k*u + b*r*v) := by
  simp only [affine_panel]
  grind

/-- Integral of the positive-axis field component before applying the
outward sign, so the value itself can be negative. The normal coordinate
is displaced by n from the box centre, where Eᵢ = e. The gradient row
is ordered as normal derivative d, then tangential derivatives a,b. -/
def face (g h k e d a b n : R) :=
  panel g h k (fun u v => e + d*n + a*h*u + b*k*v)

/-- The outward sum subtracts the low face. The centre field and both
off-diagonal derivatives cancel, leaving Gᵢᵢ times the box volume. -/
theorem face_pair (g w h k e d a b : R) :
    face g h k e d a b w - face g h k e d a b (-w) =
      d * ((2*w)*(2*h)*(2*k)) := by
  unfold face
  rw [affine_panel, affine_panel]
  grind

/-- For an arbitrary affine field and a box centred anywhere, the six
oriented face fluxes sum to trace(G) times volume. Tangential axes are
ordered cyclically on the three face pairs. -/
theorem affine_box (g x y z ex ey ez xx xy xz yx yy yz zx zy zz : R) :
    (face g y z ex xx xy xz x - face g y z ex xx xy xz (-x)) +
    (face g z x ey yy yz yx y - face g z x ey yy yz yx (-y)) +
    (face g x y ez zz zx zy z - face g x y ez zz zx zy (-z)) =
      (xx + yy + zz) * ((2*x)*(2*y)*(2*z)) := by
  rw [face_pair, face_pair, face_pair]
  grind

end EMKit.BoxFlux

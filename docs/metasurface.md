# Programmable metasurface

Open [the metasurface sandbox](https://tonyxtyan.github.io/EMKit/lab/metasurface/).
The 32 tiles form a reflecting strip, uniform out of the screen. The animation
shows the reflected electric field above it. Move a focus, paint individual
tile phases and see how much flux reaches each direction.

## Try three designs

1. **Metalens**. Drag the ring to a target, then select **Magnitude**.
   The ring marks the design target. A finite aperture and coarse phase
   levels can move the brightest point. Switch to **Twin foci** or reduce
   quantisation to two levels. Drag on the colour strip to overwrite tiles.
   Use the arrow keys and Space for individual edits. **Undo** restores a design.
   The ring readout samples |E| at the closest grid point in incident
   amplitude units. For two targets it samples the one you dragged.
2. **Binary twin beams**. Look for the two equal peaks. Try to remove just
   one with a 0° or 180° brush. Then choose **Break the twin beam**, which
   uses four phases. Reverse the tile order. Sweep the frequency and watch
   the beam angle change. Frequency, pitch and incidence changes keep the
   programmed phases fixed. Dragging in the field redesigns a lens at
   10 GHz for the current pitch and incidence. Drag the lower plot to
   write a steering ramp k₀ x (sin θᵢ − sin θₜ) at the marked target θₜ.
   An infinite periodic surface can radiate only into discrete orders,
   so the requested direction need not be available.
3. **Reactive reflector**. This adds a 45° bias to the four-phase code
   and switches to a coupled boundary solve. Compare its output with
   **Periodic phase mask** for the same tiles. Add conductance, increase
   the retained orders and compare the power change with the flux imbalance.
   A small imbalance alone cannot establish convergence.

Wave colours run from cyan for negative through dark for zero to orange for
positive. Magnitude uses brighter colours for larger fields. Both displays
compress large amplitudes. The plot stretches to fit. Height ticks are one
current wavelength apart. Read angles on the lower plot, which scales to
the strongest sample. Its labels give absolute flux ratios or density.

## Coordinates and aperture

Use millimetres, GHz and a right-handed frame. The sheet lies at z = 0.
Positive x points right, positive z up. The electric field is along y
(TE) with unit incident amplitude at the origin. With exp(+iωt), incidence
from above has wavevector k(s, 0, −q₀), where s = sin θᵢ, q₀ = cos θᵢ
and k = 2π/λ. Positive angles point towards +x. λ = 299.792458 / f in air
approximated as vacuum. Brush phases multiply the incident phasor at the
sheet. The lens phase is k₀ times the path to the target plus k₀ s x,
up to a common constant. Twin foci use the phase of the sum of two such
phasors. No physical dispersion is assumed for a tile.

Let L be the width, p = L/32 the pitch and xⱼ each tile centre. For a
prescribed mask aⱼ = exp(iφⱼ), the exact rectangular-cell coefficient is

$$
A(m)=\frac{\operatorname{sinc}(\pi m/32)}{32}
\sum_j a_j \exp(2\pi i m x_j/L),\quad \operatorname{sinc}(x)=\sin(x)/x.
$$

For a periodic strip take integer m. Define uₘ = s + mλ/L and
qₘ = √(1 − uₘ²) for propagating waves. The scattered phase is
exp[−ik(uₘ x + qₘ z)]. For |uₘ| > 1 use qₘ = −i√(uₘ² − 1) so the field
decays. The code treats |1 − uₘ²| below 10⁻¹² as grazing. Evanescent and
grazing orders carry zero normal flux. Each propagating order has flux
fraction qₘ |A(m)|² / q₀. The index counts orders of the full 32-tile
strip, so a four-tile motif repeated eight times produces m = ±8.

For the finite aperture evaluate m = (sin θ − s)L/λ continuously.
The outgoing flux density per radian divided by incident flux on L is
(L/λ) cos²θ |A(m)|² / q₀. One cosine comes from TE admittance and one
from the angular Jacobian. The integral uses 720 midpoint samples. The
finite near field uses a four-width repeat distance and 1024 Fourier bins.
Periodic previews use 512 bins. Both omit the Nyquist term and display
144 heights. Repeated images, grazing waves and ringing at tile edges
limit the near-field approximation. Prescribing a reflected electric field
does not enforce passivity. Its flux may fall short of or exceed unity.

## Coupled impedance model

The impenetrable periodic sheet instead enforces Z₀ Hₓ = Y Eᵧ for total
fields with Y = g + i b. The dimensionless conductance g is uniform and
nonnegative. Each b = −tan(φ/2) uses the signed target phase clipped to
±165° to avoid an infinite admittance. A uniform lossless load at normal
incidence gives (1 − i b)/(1 + i b). The painted phase calibrates a uniform surface.
At a discontinuity the realised phase can change.

With eₘ the total tangential electric harmonic, the projected boundary is

$$
q_m e_m + \sum_{n=-M}^{M} Y_{m-n} e_n = 2q_0\delta_{m0},
\qquad R_m=e_m-\delta_{m0}.
$$

The coefficients of Y use the same cell integrals. Complex elimination
with partial pivoting retains propagating and evanescent modes. A uniform
sheet uses the analytic solution with no unforced harmonics. A pivot below
10⁻¹¹ in modulus stops the solve. Shift frequency or add loss. Reflected
flux uses Rₘ in place of A(m). Absorption is g Σ |eₘ|² / q₀. The residual
is the largest retained equation error divided by 2q₀. Refinement reports
the largest absolute order flux change against max(24, floor(2M/3)).
If the cutoff omits open orders, increase **Orders per side** until all
propagating channels are included, even when the flux imbalance is tiny.
This is a sensitivity test. Resonances and truncation can change the
pattern even when the projected equations balance. This model omits
finite edges, substrate thickness, microscopic inclusions and cross-polarisation.

## Checks

Run `node --test tests/metasurface.test.mjs`. With the default pitch
3λ₀/8 and normal incidence, the first motif orders are at ±arcsin(2/3).
A binary half-period mask gives |A|² = 4/π² on each side. The clockwise
quarter-turn code gives 8/π² on the positive side and zero opposite.
Both give total normal flux 8√5/(3π²). The [Lean code checks](../lean/EMKitChecks/Metasurface.lean)
prove the four-tile sums and the uniform-load algebra before rounding.

Binary64 measurements on Node 24.22.3 gave these maximum absolute errors.

| Check | Observed | Limit |
|---|---:|---:|
| Periodic flux against the two exact codes | 8.89 × 10⁻¹⁶ | 2 × 10⁻¹³ |
| Complex reflected plane wave, three angles and two losses | 1.07 × 10⁻¹⁴ | 2 × 10⁻¹³ |
| Finite uniform slit against its sinc pattern, per radian | 5.33 × 10⁻¹⁵ | 2 × 10⁻¹³ |
| Coupled flux imbalance, g = 0 or 0.12 | 7.78 × 10⁻¹⁶ | 2 × 10⁻¹¹ |
| Coupled projected residual | 6.76 × 10⁻¹⁶ | 2 × 10⁻¹¹ |

At M = 96 the biased lossless ramp sends 72.02% into +8. Against M = 64
the largest change was 0.177 percentage points, or 0.200 with g = 0.12,
below the one-point test limit. The finite lens test targeted x = 1.5λ₀
at z = 4λ₀. The strongest sample on that line was column 160 as predicted,
within two columns, with amplitude above three. These checks cover the
[engine](../js/metasurface.js) on those samples only.

See the [shared Fourier conventions and Lean proofs](waves.md) for the other wave experiments.

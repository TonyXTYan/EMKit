# One-dimensional dispersive Maxwell solver

[fdtd.js](../fdtd.js) evolves plane waves at normal incidence in a
stationary layered medium. In right-handed Cartesian coordinates i
increases along +z, E points along x and H along y. E is sampled at
integer nodes and times. The returned magnetic array is **Z₀H** on
edges i + ½ at half times n − ½. Both arrays have units V/m.
Use c = 299792458 m/s, ε₀ = 8.8541878128 × 10⁻¹² F/m,
μ₀ = 1/(ε₀c²) and Z₀ = 1/(ε₀c).

## Send a pulse through a slab

```js
import { createFDTD } from "./js/fdtd.js";
const w = 2*Math.PI*1e10;
const material = { epsilonInf: 1, oscillators: [
  { omega0: 1.5*w, gamma: 0.2*w, strength: 0.9*w*w }
] };
const grid = createFDTD({
  cells: 241, dz: 299792458 / (48*1e10), courant: 0.8,
  source: 48, layers: [{ start: 96, end: 144, material }]
});
const trace = [];
for (let j = 0; j < 3000; j++) {
  const cycle = j*grid.dt*1e10;
  grid.step(Math.exp(-(((cycle-8)/1.8)**2))*Math.cos(2*Math.PI*cycle));
  trace.push(grid.e[192]);
}
console.log(grid.dt, grid.dtMax, grid.balance());
```

`cells` counts electric nodes, at least four. `dz` is the pitch in metres.
Layer indices are integers in half-open intervals [start,end) without
overlap. Uncovered nodes use `background`, vacuum by default. All use
the [same electric material records](materials.md) and μᵣ = 1. Polarisation
and its staggered current start at zero. Optional `initialE` and `initialH`
supply the two staggered arrays of length cells and cells − 1. They are
copied. Treat the live arrays `grid.e` and `grid.h` as read-only.

`step(drive)` advances by `dt` seconds. The scalar drive, zero by default,
is an additive electric kick in V/m at the interior `source` index, applied
after the Ampère update. It corresponds to an impressed current density
−ε₀ ε∞ drive/Δt. With no source index, only zero drive is accepted.
To accelerate both field updates, pass `yee: kernels.yee` from
[createKernels](../kernels.js). Oscillator, boundary and diagnostic
updates remain in JavaScript.

## Staggered update

Write S = c Δt/Δz, e = E and h = Z₀H. Each oscillator uses p = P/ε₀
at integer times and j = Δp at half times. Put f = F Δt², w = (ω₀Δt)²
and d = γ Δt/2. Superscripts − and + label the old and new half steps.

> (1+d) j⁺ = (1−d) j⁻ + f e − w p, p′ = p + j⁺
>
> h⁺ᵢ = h⁻ᵢ + S (eᵢ − eᵢ₊₁)
>
> e′ᵢ = eᵢ + [S (h⁺ᵢ₋₁ − h⁺ᵢ) − Σ j⁺ᵢ] / ε∞,ᵢ + driveᵢ.

`boundary: "pec"` holds initially zero end nodes at zero.
The default `"mur"` requires two equal, nondispersive nodes at each end.
For v = S/√ε∞ use e′end = ein + (v−1)/(v+1) (e′in − eend),
where in is the adjacent interior node. This is a first-order outgoing
condition with finite reflection. A discontinuity is represented at grid
resolution. There is no subcell fit, lateral structure or transverse mode.

## Stability and energy accounting

For the interior let εmin be the minimum ε∞, Fmax the maximum sum of
strengths at one node and ωmax the largest resonance, with absent poles
contributing zero. The solver requires positive Δt strictly below

> Δtmax = 2 / √{[4(c/Δz)² + Fmax]/εmin + ωmax²}.

Set `courant` to request S. Omitting it uses 80% of Δtmax. This sufficient
bulk limit can be restrictive in mixed materials. In homogeneous vacuum
the Yee relation sin(ωΔt/2) = S sin(kΔz/2) gives the familiar limit S ≤ 1.
Resolve the material resonances, wavelengths and pulse bandwidth even
when the stability test passes.

`energy()` returns the staggered stored energy per unit area at n − ½.
In units of ε₀Δz/2 the sum covers interior electric nodes, all magnetic
edges and all interior oscillators.

> U = Σ ε∞ eⁿ eⁿ⁻¹ + Σ (h⁻)² + Σ [(j⁻)² + w pⁿ pⁿ⁻¹]/f.

For unforced PEC boundaries, substitute the preceding update. The
quadratic form becomes |X|² + |Y|² plus a cross term, where
X collects √ε∞ e and √(w/f) p and Y collects h⁻ and j⁻/√f.
The operator coupling Y to X has squared norm at most
(4S² + max Σf)/εmin + max w. Indeed the difference of neighbouring
magnetic values has norm at most twice the magnetic norm. Cauchy–Schwarz
bounds Σj⁻ by √(Σf) times the local norm of j⁻/√f. Combining those
two terms gives the first bound and the polarisation rows add max w.
Requiring this sum below four makes the cross term smaller than
|X|² + |Y|² for nonzero X or Y. A free Drude displacement has no
restoring energy. This argument covers the bulk with closed ends.

`balance()` returns `steps` and cumulative terms in J/m². Its residual is
`stored - startEnergy - work + absorbed + escaped`. At initialisation the
previous electric field is reconstructed from the initial magnetic field
with no previous kick. Each step contributes the following in the same
ε₀Δz/2 units.

- Source work is ε∞ e times the sum of consecutive electric kicks.
- Material absorption is Σ d (j⁺ + j⁻)² / f.
- Net escaped energy is S times the right boundary e(h⁺ + h⁻) minus
  the left boundary value, using the adjacent edge on each side.

These terms telescope by the two consecutive electric updates and
the magnetic and polarisation updates. Boundary exchange can change
sign. The balance does not certify low reflection or solution accuracy.
Invalid grid or material values and unstable requested steps are rejected.
A non-finite balance raises `RangeError`.

## Checks

Run `node --test tests/fdtd.test.mjs`. The following observations use
Node 24.22.3 binary64 arithmetic with S = 0.8 except for the PEC mode.

- In a 100-interval PEC vacuum cavity the seventh standing mode at S = 0.75
  follows the discrete phase through 500 steps. Maximum E error is below
  9.61 × 10⁻¹⁵ V/m and relative energy drift below 2.76 × 10⁻¹⁵.
  Both tolerances are 10⁻¹².
- In the example above, divide the Fourier coefficient at 10 GHz by
  a second run in vacuum. For slab index n, thickness one vacuum wavelength
  and p = exp(−2πi n), the continuum multiple-reflection sum gives
  4 n p / [(1+n)² − (1−n)²p²]. At 24, 48 and 96 cells per wavelength the
  absolute complex errors are below 0.010122, 0.002491 and 0.000620.
  Each refinement must reduce error by more than a factor of three
  and the last error must be below 0.005. The largest absolute balance
  residual relative to source work across the six runs is below
  6.86 × 10⁻¹⁵, against a tolerance of 10⁻¹¹.
- A vacuum Gaussian pulse sent towards Mur ends leaves stored fractions
  below 1.83 × 10⁻⁷, 1.13 × 10⁻⁸ and 7.00 × 10⁻¹⁰ after 240, 480 and
  960 steps with equal physical duration. The first tolerance is
  2 × 10⁻⁷ and each doubling must reduce the fraction tenfold.

[Lean checks](../../lean/EMKitChecks/FDTD.lean) cover the local electric,
magnetic and oscillator energy identities, the Mur affine profile,
the difference inequality and a scalar square completion. They concern
exact arithmetic. Whole-grid stability with absorbing ends and rounding
are outside these proofs.

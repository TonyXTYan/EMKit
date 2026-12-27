# Full-field Maxwell propagation in nonlinear dielectrics

[nonlinearMaxwell.js](../nonlinearMaxwell.js) propagates a real plane
wave at normal incidence through stationary, lossless layers. In a
right-handed frame z increases to the right, E points along x and H
along y. The live arrays `e`, `d` and `h` hold E, D/ε₀ and Z₀H, all in
V/m. Use c = 299792458 m/s, ε₀ = 8.8541878128 × 10⁻¹² F/m and Z₀ = 1/(ε₀c).
The magnetic permeability is μ₀ throughout.

## Send a pulse through a saturating slab

```js
import { createNonlinearMaxwell } from "./js/nonlinearMaxwell.js";
const grid = createNonlinearMaxwell({
  cells: 300, dz: 0.001, source: 30, courant: 0.7,
  layers: [{ start: 90, end: 230, material: {
    eps: 1.2, chi3: 1e-12, beta: 2e-12
  } }]
});
for (let i = 0; i < 800; i++) {
  grid.step(1e5 * Math.exp(-(((i - 80) / 19) ** 2)));
}
const { stored, work, residual } = grid.balance();
console.log(grid.dt, stored / work, residual / work);
```

`cells` counts electric nodes, at least four, spaced by `dz` metres.
Non-overlapping layers occupy integer ranges [start,end). Other nodes
use `background`, vacuum by default. Optional `initialE` at t = 0 and
`initialH` at t = −Δt/2 are copied. Supply E at the nodes and **Z₀H**
on the cells − 1 edges between them. Both default to zero. Treat the
live arrays as read-only and use `.slice()` to save earlier fields.

## Constitutive law and inversion

Set ε = `eps` > 0, the weak-field relative permittivity. The instantaneous
coefficients χ = `chi3` and β = `beta` are nonnegative in m²/V² and default
to zero. For real E, the displacement and its slope are

> d(E) = E [ε + χ E²/(1 + β E²)]
>
> Q(E) = d′(E) = ε + χ E² (3 + β E²)/(1 + β E²)² ≥ ε.

For β = 0 this is the cubic Kerr law. For β > 0 the nonlinear part of
d/E approaches χ/β. The function is odd, strictly increasing and
unbounded, so every real d has one inverse. The JavaScript solver halves
the upper bound |d|/ε until it is within a factor of two of the root
magnitude. It then uses bracketed Newton steps with a midpoint fallback,
allowing 64 iterations and a displacement residual of eight machine
epsilons times |d|. Zero maps exactly to zero. In the tails of a pulse,
when |d|/ε falls below 2⁻¹⁰²² V/m, the solver uses d/ε directly, allowing
rounding to zero. For nonzero binary64 d this implies ε ≥ 2⁻⁵², so the
relative nonlinear correction χ (d/ε)²/ε is below 2⁻⁹⁶⁸ even for the
largest finite χ. Invalid inputs, unresolved roots and non-finite
intermediate results can raise errors. In particular, the binary64
JavaScript and SIMD solvers evaluate βE² while bracketing the root.
An extreme linear upper bound can overflow that product even when the
final root would be representable.

`constitutive(E, material)` returns `d`, `differential` (Q) and electric
`energy` U in J/m³. Since dU = E dD, integration by parts gives

> U/ε₀ = E d(E) − ε E²/2 − χ [t − log(1+t)]/(2β²), t = β E².

A series for [t − log(1+t)]/t² avoids cancellation below t = 0.001.
At β = 0, U/ε₀ = ε E²/2 + 3χ E⁴/4.

The bulk function `invertD(d, eps, chi3, beta, out)` takes five disjoint,
equal-length, nonempty Float64Arrays. It writes E to `out` only on success.
For Wasm acceleration pass `invertD: kernels.invertD` from
[createKernels](../kernels.js) to the constructor.

## Yee step and energy balance

Let S = c Δt/Δz = `courant`. Superscripts − and + denote old and new
magnetic half times. A prime on a sample denotes its next integer time.
One `step(drive)` advances by `dt` seconds using the transverse curl equations.

> h⁺ᵢ = h⁻ᵢ + S (eᵢ − eᵢ₊₁)
>
> d′ᵢ = dᵢ + S (h⁺ᵢ₋₁ − h⁺ᵢ) + driveᵢ, e′ᵢ = d⁻¹(d′ᵢ).

The optional drive adds ΔD/ε₀ in V/m at the interior `source` node.
It represents impressed current density −ε₀ drive/Δt. Without a source
only zero drive is allowed. With `boundary: "pec"` both end nodes must
start and remain at E = 0. The default first-order [Mur ends](fdtd.md)
require two matching linear nodes at each end and can reflect weakly.

The local characteristic speed c/√Q gives a frozen-field bulk CFL
limit `dtMax` = Δz √(min ε)/c. Require 0 < Δt < dtMax, defaulting to
80% of dtMax. This check alone cannot guarantee nonlinear stability.
Refine space and time to resolve new harmonics and steepening fronts.
The model excludes physical dispersion, absorption and diffraction.
Once characteristics intersect the scheme has no shock selection rule.

`energy()` estimates stored J/m² at the electric time using interior
nodes and all edges. Write ā = (a + a′)/2. Each step contributes

> stored = Δz Σ U(eᵢ) + ε₀ Δz Σ h⁻ᵢ h⁺ᵢ / 2
>
> Δwork = ε₀ Δz ēsource drive
>
> Δescaped = ε₀ Δz S (ēright h⁺last − ēleft h⁺first).

The magnetic difference telescopes against interior electric work.
`balance()` reports `steps`, `startEnergy`, `stored`, cumulative `work` and
`escaped`, and `residual` = stored − startEnergy − work + escaped.
For linear layers this cancels in exact arithmetic. In a Kerr layer each
step leaves the electric trapezoid defect ε₀ Δz χ (e′−e)³(e′+e)/4 per
node. Monitor it separately from `inversionError`, the current maximum
|d(eᵢ) − dᵢ| in V/m.

## Reproducible checks

Run [the tests](../../tests/nonlinearMaxwell.test.mjs) with
`node --test tests/nonlinearMaxwell.test.mjs`. The following bounds on
observed errors use Node 24.22.3 binary64.

- Across 168 constitutive cases the largest relative errors in inverse E,
  slope and energy were below 1.56 × 10⁻¹⁵, 2.23 × 10⁻¹⁶ and 3.47 × 10⁻¹⁴.
  Tolerances are 10⁻¹³, 2 × 10⁻¹⁵ and 5 × 10⁻¹⁰. The energy reference
  integrates ε₀ E Q(E) by Simpson's rule on 8192 intervals. Zero is checked
  separately.
- The example leaves less than 2.29 × 10⁻⁶ of the input work stored
  (limit 10⁻⁴). Absolute residual divided by work is below 9.55 × 10⁻⁷
  (limit 10⁻⁵), falling below 1.30 × 10⁻¹⁵ with χ = 0 (limit 10⁻¹²).

For an independent propagation reference set x = E/A, u = ct and
q(x) = Q(Ax). Choosing h/A = ∫₀ˣ √q(y) dy reduces both curl equations
to ∂ᵤx + ∂zx/√q(x) = 0. Before characteristics cross, solve
x = x₀(z − u/√q(x)) with 55 bisections and integrate h with 128 Simpson
intervals. Use x₀(z) = exp(−[(z−0.35)/0.065]²) on a 1 m PEC interval,
A = 10⁵ V/m, ε = 1.5, χ A² = 0.2, S = 0.75 and u = 0.09375 m.
The table bounds the maximum absolute error of e and h divided by A
at their respective staggered times.

| β A² | 160 intervals | 320 intervals | 640 intervals |
| --- | ---: | ---: | ---: |
| 0 | 0.00297 | 0.000752 | 0.000191 |
| 1.25 | 0.00155 | 0.000389 | 0.0000976 |

Each refinement must improve the error by a factor above three and the
last error must be below 0.001. Worst relative energy drift was below
1.39 × 10⁻⁵ (limit 0.001). [Lean checks](../../lean/EMKitChecks/NonlinearMaxwell.lean)
cover exact local slope, Newton, magnetic work and Kerr defect identities.
They give no floating-point or whole-grid convergence guarantee.

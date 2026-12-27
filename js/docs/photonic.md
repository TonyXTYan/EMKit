# Photonic bands in two dimensions

[The plane-wave solver](../photonic.js) computes the source-free
Maxwell modes of an infinite square lattice of lossless dielectric
rods or holes. Inspect the bands along Γ–X–M–Γ, change the unit cell
and reconstruct the complex field of a mode. The examples run from
the package root as ES modules.

## A gap between two TM bands

A rod with radius 100 nm and relative permittivity 12 sits in each
500 nm square of air. Compare the two polarisations and increase the
Fourier order. The first four TE bands overlap on this sampled path.
For TM at order 4 the first two bands leave a sampled interval of
about 0.28077 to 0.41755 in units of f a/c.

```js
import {bands,squarePath} from "./js/photonic.js";

const period = 500e-9;
const cell = {background:1,epsilon:12,radius:.2};
for (const polarisation of ["TE","TM"]) {
  for (const order of [2,3,4]) {
    const result = bands({cell,period,polarisation,order,count:4,path:squarePath(4)});
    console.log(polarisation,order,result.gaps);
  }
}
```

These are **sampled gaps**. The extrema can move between path points or
into the interior of the Brillouin zone. Even a gap covering one entire
polarisation need not survive in the other. Test a dense zone mesh and
convergence of both polarisations before inferring a complete gap.

## A field in an asymmetric cell

Use a raster to specify a translated rectangular inclusion. Compare
a field point with its counterpart in the next cell. The power is
unchanged, while the complex field acquires the Bloch phase.

```js
import {modes} from "./js/photonic.js";

const cell = {pixels:[[1,1,1,1],[1,1,5,5],[1,1,5,5],[1,1,1,1]]};
const period = 500e-9, k = [.19,-.3];
const result = modes({cell,period,k,order:2,count:3,polarisation:"TM"});
const band = result.modes[0];
console.log(band.frequency,band.residual);
console.log(band.field(0,0),band.field(period,0));
```

## Inputs and results

Call `modes({period,cell,k,polarisation,order,count,eigen})` for a
single point. Use a positive lattice period a in metres, real positive
relative permittivity and relative permeability one. The structure is
invariant along z and k_z = 0. Each component of `k=[kx,ky]` is in
[−1/2,1/2] in units 2π/a. Use `"TE"` for longitudinal H_z and
`"TM"` for longitudinal E_z. TE is the default.

All lengths **inside the cell description** are fractions of a.
The square extends from −1/2 to 1/2 along both axes. The following
cell options are alternatives.

| Cell | Meaning |
|---|---|
| `{background}` | Constant relative permittivity |
| `{background,epsilon,radius}` | Disk with relative permittivity ε and radius in (0,1/2] |
| `{background,epsilon,width,height}` | Axis-aligned rectangle with sides in (0,1]. Height defaults to width |
| `{pixels}` | Complete rectangular grid of relative permittivities, up to 512 rows and 512 columns |

An analytic inclusion can take an `offset=[x,y]` in the centred cell,
default [0,0]. The inclusion wraps through periodic boundaries.
Raster row zero starts at the negative y boundary, column zero at
negative x. Each pixel is constant over its area. All retained Fourier
coefficients use integrated pixel areas.

The integer `order` M ranges from 0 to 8 and defaults to 2. Keep
N = (2M+1)² plane waves. Choose `count` from 1 to N, default min(4,N).
The optional `eigen` hook replaces the [real symmetric diagonalisation](../symmetric.js).
The result gives the reduced `k`, integer reciprocal pairs `G` and
ordered `modes`. Each mode has

- `frequency` in Hz and `normalised` = f a/c, with c = 299792458 m/s.
- `coefficients` in the same order as G, as complex [real,imaginary]
  pairs. For TE the cell mean of |H_z|² is one. For TM the cell mean
  of ε|E_z|² is one. The absolute field scale and phase are arbitrary.
- `field(x,y)` returning the longitudinal phasor at a position in metres.
  Degenerate modes can mix, so compare their span across calculations.
- `residual` measuring the eigen-equation error in the finite basis.

`bands({period,cell,path,polarisation,order,count,eigen})` uses an array
of reduced wavevectors. The default `squarePath(8)` goes from Γ = [0,0]
through X = [1/2,0] and M = [1/2,1/2] back to Γ, with eight intervals
per leg. Pass an integer from 1 to 10,000 to `squarePath`. The function
returns only path coordinates. For asymmetric motifs this conventional
path can omit inequivalent directions.

The result of `bands` contains `points` and `gaps`. Each point reports
the reduced `k`, cumulative reduced `distance`, arrays `normalised` and
`frequencies`, and maximum `residual`. Frequencies are sorted locally
at crossings. Each gap lists one-based band numbers `below` and `above`,
the maximum `lower` and minimum `upper` in f a/c, and `relativeWidth`
equal to width divided by midpoint. Differences within 128 machine
epsilons of the upper edge are omitted.

## Maxwell equations and discretisation

Take the time factor exp(+iωt). Expand the longitudinal field as
Σ v_G exp(−2πi (k+G)·r/a). A lattice translation by a along x therefore
multiplies the field by exp(−2πi kₓ). With qᵢ = k+Gᵢ and λ = (fa/c)²
write the Galerkin equations as A v = λ B v. For a periodic function p,
define C[p]ᵢⱼ by averaging p(r) exp(+2πi(Gᵢ−Gⱼ)·r/a) over the cell.

| Polarisation | Scalar wave equation | Aᵢⱼ | B |
|---|---|---|---|
| TE | −div(ε⁻¹ grad H_z) = (ω/c)² H_z | (qᵢ·qⱼ) C[1/ε]ᵢⱼ | Identity |
| TM | −Δ E_z = (ω/c)² ε E_z | (qᵢ·qᵢ) δᵢⱼ | C[ε] |

For TE the gradient form enforces the flux condition weakly across
dielectric jumps. For TM, factor the positive mass B = L L† and
diagonalise L⁻¹ A L⁻†. Recover the physical coefficients with L⁻†.
For complex cells each matrix entry becomes a 2×2 real multiplication
block. The lift doubles eigenvalue multiplicities. Pivoted complex
Gram–Schmidt recovers one complex direction per phase pair while
preserving true degeneracies.

A rectangular inclusion contributes contrast times its area fraction,
two sinc factors and an offset phase. A disk contributes contrast
times πr² and 2J₁(t)/t with t = 2πr |Gᵢ−Gⱼ|. The solver evaluates this
form factor as the periodic mean of 2 sin²θ cos(t cos θ) at 256
equally spaced angles, with the exact limit 1 at zero. This quadrature
was checked against Bessel coefficients in the example below.

The code recomputes λ by the Rayleigh quotient in the original pencil.
At Γ the lowest eigenfunction is exactly constant with zero frequency.
The reported backward error is

> ‖A v − λ B v‖₂ / [(‖A‖∞ + λ ‖B‖∞) ‖v‖₂]

using the maximum absolute row sum in the real representation and
zero error for the exact zero equation. An error of 10⁻⁸ or more,
an unresolved mass factor, invalid dimensions, unsupported media or
out-of-zone points raise `RangeError`. Check the grid independently.
A small backward error does not quantify basis truncation. Dense
storage grows as N² and the eigensolve as N³ per k point. Costs are
higher for a non-centrosymmetric cell. This model omits finite-height
slabs, radiation loss, material dispersion and anisotropy.

## Checks

Run `node --test tests/photonic.test.mjs`. The [tests](../../tests/photonic.test.mjs)
use Node 24.22.3 binary64. Maximum absolute discrepancies are rounded
upwards. Frequency errors use f a/c.

| Check | Error | Test limit |
|---|---:|---:|
| Homogeneous folded bands and field norm | 2.23 × 10⁻¹⁶ | 5 × 10⁻¹⁴ |
| Six rod bands per polarisation against SciPy at order 4 | 2.87 × 10⁻¹⁴ | 10⁻¹² |
| Translated rods, Bloch phase and opposite-k spectra | 1.67 × 10⁻¹⁴ | 10⁻¹¹ |
| Shifted rectangle versus raster | 2.23 × 10⁻¹⁶ | 2 × 10⁻¹³ |
| TM gap edge change from order 3 to 4 | 4.24 × 10⁻⁴ | 5 × 10⁻⁴ |
| Largest TM backward error on the gap scan | 1.43 × 10⁻¹⁵ | 10⁻¹² |

For the independent finite-basis check take the example rods at
k = [0.21,0.37], G in [−4,4]². Use SciPy 1.17.0 `special.j1` for
the disk coefficients, then `linalg.eigvalsh(A)` for TE and
`linalg.eigvalsh(A,B)` for TM. Take square roots of the first six
eigenvalues. The first normalised frequencies are 0.377121989835
and 0.235648587673 respectively.

A separate continuum benchmark uses a rectangle of ε = 4, width 1/3
and height 1 in air. Both layers have optical thickness 2a/3.
At X the normal-incidence transfer matrix gives
−1 = 1−(9/4)sin²(4π f a/(3c)). The first two solutions are
0.293869914023 and 0.456130085977. The larger edge errors were

| Order | TE | TM |
|---:|---:|---:|
| 1 | 0.05008 | 0.003692 |
| 2 | 0.02468 | 0.001004 |
| 4 | 0.00984 | 0.0000774 |
| 8 | 0.00567 | 0.00001341 |

The order-8 limits are 0.006 for TE and 0.000015 for TM. The jump
in permittivity makes the TE gradient expansion converge slowly here.
[Lean checks](../../lean/EMKitChecks/Photonic.lean) cover complex blocks,
projection and mass reduction. The companion
`PhyslibElectromagnetism.Photonic` module proves reciprocal eigenvalue
pairing and nonnegative squared frequencies under positive cell forms.

For plane-wave methods see [Johnson and Joannopoulos, Optics Express
8, 173–190 (2001)](https://doi.org/10.1364/OE.8.000173).

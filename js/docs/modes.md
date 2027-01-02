# Cavity, guide and periodic modes

[The mode module](../modes.js) offers three complementary calculations.
Use separated vector solutions for rectangular perfect electric conductors,
a finite-difference eigenproblem for a nonuniform dielectric between plates,
and Bloch propagation for an infinite periodic stack.

```js
import { rectangularMode, waveguideMode, layeredModes, photonicBand, bandEdges }
  from "@tonyxtyan/emkit/modes";

const section = {width: .02286, height: .01016, polarisation: "TE", m: 1, n: 0};
const guide = waveguideMode({...section, frequency: 10e9});
console.log(guide.cutoff, guide.beta, guide.field(.01, .005, .02));
console.log(rectangularMode({...section, length: .03, p: 1}).frequency);

const epsilon = Array.from({length: 191}, (_, j) => j < 63 ? 4 : j === 63 ? 2.5 : 1);
const {modes} = layeredModes({length: .03, epsilon, count: 3});
console.log(modes.map(m => [m.frequency, m.relativeResidual]));

const f = 10e9, wavelength = 299792458 / f;
const layers = [{eps: 4, thickness: wavelength/8}, {thickness: wavelength/4}];
console.log(photonicBand({frequency: f, layers}));
console.log(bandEdges({layers, min: .5*f, max: 1.5*f}));
```

All frequencies are in Hz, distances in metres and wavenumbers in rad/m.
Use the right-handed Cartesian frame and exp(+iωt − ik·r).
Materials are positive, real, isotropic and nondispersive. The guide and
periodic solvers accept relative `eps` and `mu`, each 1 by default.

## Rectangular conductors

Walls lie at x = 0 and a (width), y = 0 and b (height). In a closed
cavity the end walls lie at z = 0 and L (length). Use nonnegative integer
indices m, n and, for the cavity, p. TE requires m or n positive and p > 0.
TM requires m and n positive and allows p = 0. There is no TEM branch in
a hollow simply connected guide.

With kₓ = mπ/a, kᵧ = nπ/b, κ² = kₓ² + kᵧ² and v = c / √(εᵣμᵣ), the
cutoff frequency is vκ/(2π). The cavity frequency is v √(κ² + (pπ/L)²)/(2π).
At frequency f the guide has β² = (2πf/v)² − κ². The complex pair `beta`
selects the positive root above cutoff and a negative imaginary root
below cutoff for decay towards +z. At cutoff β is zero. `groupVelocity`
is v²β/(2πf) in m/s for a propagating mode, zero at cutoff and null
for evanescence.

`field(x,y,z)` returns E in V/m and H in A/m as Cartesian triples of
complex pairs. In TE use Hᶻ = cos(kₓx) cos(kᵧy) F(z) with unit peak A/m,
and in TM use Eᶻ = sin(kₓx) sin(kᵧy) F(z) with unit peak V/m. F is
exp(−iβz) for a guide, sin(pπz/L) for a TE cavity and cos(pπz/L) for a
TM cavity. The primary transverse field is the transverse gradient of
the axial derivative divided by κ². The other transverse field follows
by crossing the axial component's transverse gradient with the z axis
in the order ẑ × ∇ₜ, then multiplying by iωμ/κ² in TE or −iωε/κ² in
TM, with absolute SI constants. The amplitudes are independent of source
coupling. The module omits wall losses, loaded Q and mode competition.

[`burst.js`](../burst.js) sends a Gaussian burst down such a guide.
`burst({ratio,cycles,span})` takes the cutoff over the carrier, the full
width at half maximum of the power in periods, and the longest time that
will be asked for. Time is in periods and distance in wavelengths of the
carrier without walls. `at(z,times)` gives the analytic signal at one place and
`along(length,count)` a function of time for evenly spaced places. `guided(ratio)`
gives the velocities, the guide wavelength and the decay. See
[how it is integrated](../../docs/guided-waves.md#the-burst).

## Patterns of a glass fibre

```js
import { dispersion, fibre, first, kerr, launch, patterns, spot, travel }
  from "@tonyxtyan/emkit/fibre";

const its = {radius: 4.1e-6, aperture: 0.12, wavelength: 1550e-9};
const glass = fibre(its), all = patterns(glass.V);
all[0].name; // "LP01"
travel(all[0], glass).index;
spot(all[0], glass).field; // mode field diameter in m
dispersion(its).beta2; // s²/m
launch(all, glass, {width: 5.2e-6, offset: 1e-6}); // amplitudes, for a spot of power 1
```

[`fibre.js`](../fibre.js) has the LP patterns of a step in the index, with
fused silica for the cladding. `fundamental(glass)` is the exact vector wave HE₁₁,
to see what weak guidance leaves out. `aperture` is √(n₁² − n₂²), the same at
every wavelength. `spot` and `dispersion` are for LP₀₁. See
[the glass fibre](../../docs/guided-waves.md#the-glass-fibre).

With `graded: true` in `its` the index squared falls as a parabola to the edge. Then
give `true` to `patterns(V, true)`, `lone` and `first` as well. `groupIndex(all[3], glass)` tells how late a
pulse in any pattern is.

[`beam.js`](../beam.js) sends in a beam of another shape, with dirt in its way:

```js
import { beam, tabulate, take, veil } from "@tonyxtyan/emkit/beam";

const at = [0, 1e-6], light = beam({shape: "round", waist: [5e-6, 4e-6], at,
  tilt: [0.02, 0], focus: 30e-6, wavelength: its.wavelength});
const dirt = veil([{kind: "dust", x: 2e-6, y: 0, r: 1e-6}], its.wavelength);
const {passed, amounts} = take(tabulate(all, {reach: 6}), glass, light, {at, dirt});
amounts[0].c; // [re, im] in LP01
```

## Dielectric cavity between parallel plates

`layeredModes` solves −E″ = (ω/c)² εᵣ E for a tangential electric field,
normal incidence, μᵣ = 1 and E zero at both perfectly conducting plates.
Give `epsilon` at N equally spaced interior nodes. The grid spacing is
h = length/(N + 1). At an interface on a node use a cell average and
repeat with a finer grid to test the representation of the discontinuity.

Set vⱼ = √εⱼ Eⱼ and λ = (ωh/c)². The symmetric tridiagonal operator
on v has diagonal 2/εⱼ and coupling −1/√(εⱼ εⱼ₊₁). `sturmCount` returns
the negative pivot count of that operator minus a trial shift. A pivot
smaller than 10⁻¹⁰⁰ in magnitude is replaced by −10⁻¹⁰⁰ to count ties
from the right. Round-off can affect a count at a root.

The solver bisects each of the first `count` eigenvalues simultaneously
using 4/min ε as an upper bound. The optional `counts` callback accepts
the diagonal, off-diagonal and trial shifts, returning one binary64 count
per shift as a Float64Array. Use the matching `sturmCount` method from
[the optional kernels](../kernels.js) for a batched accelerated solve.

Three shifted inverse iterations with orthogonalisation recover each
mode. The returned `field` includes the two zero wall values and has
Σ εⱼ Eⱼ² = 1. Its overall sign is arbitrary. `relativeResidual` is
‖Av − λv‖₂ / λ for unit v. Spacings below 128 machine epsilons times
the upper bound and residuals of 10⁻⁶ or more are rejected. A small
residual certifies only the discretised equation. This method targets
the first few isolated modes of well-scaled meshes.

## Photonic crystal

Supply one period of positive real layers, in order along +z. Each layer
requires a positive thickness. The transverse index `u` = kₓ/k₀ is
fixed during a frequency scan and defaults to zero. The polarisation
defaults to TE. See [multilayer conventions](multilayer.md) for the
signed magnetic companion H and the characteristic matrix. In the basis
(E,−iH) each block becomes real. For a propagating layer the rows are
(cos δ, −sin δ/Y) and (Y sin δ, cos δ). The same change of basis applies
to cutoff and evanescent blocks. The raw transfer conditioning limits
also apply here. Avoid large repeated supercells.

For period D and ordered product M, the returned `discriminant` is
tr(M)/2 = cos(βD) from unit determinant. A magnitude below 1 gives a
pass band. Above 1 the decaying branch has Im β = −acosh(|tr(M)/2|)/D.
The real phase lies between 0 and π and labels a half-zone. It does
not determine the sign of group velocity. Values within 10⁻¹² of unit
magnitude are classified as edges. `blochDiscriminant` evaluates the
half trace from the real row-major `blocks`.

`bandEdges` samples the frequency interval in 256 equal subintervals
by default and bisects sign changes relative to ±1. Sampled exact hits
are included. Increase `samples` and compare the edge list. Tangencies,
very narrow gaps and close crossings can be missed.

## Verification

Run `node --test tests/modes.test.mjs`. The [tests](../../tests/modes.test.mjs)
use Node 24.22.3 and binary64 arithmetic.

| Check | Largest observed discrepancy | Limit |
| --- | ---: | ---: |
| Maxwell curls in TE and TM, centred differences with 100 nm step | 3.78 × 10⁻⁹ | 2 × 10⁻⁸ |
| Uniform first four discrete eigenvalues, relative | 2.34 × 10⁻¹³ | 10⁻¹¹ |
| Uniform grid relative residual | 1.57 × 10⁻¹² | 10⁻¹⁰ |
| Uniform fundamental against continuum, 255 interior nodes | 6.28 × 10⁻⁶ | 7 × 10⁻⁶ |
| Two-section fundamental, 191 interior nodes | 1.89 × 10⁻⁵ | 3 × 10⁻⁵ |
| Two gap edges in units of centre frequency | 2.23 × 10⁻¹⁶ | 2 × 10⁻¹³ |

Curl component errors are scaled by the largest expected component
magnitude in each equation. Uniform tests use εᵣ = 4 with 31, 63, 127
and 255 interior nodes. Exact discrete eigenvalues are sin²(jπ/(2N+2)).
The two-section case uses indices 2 and 1 over lengths 1 m and 2 m.
Both segments are quarter waves at c/8 Hz with an electric antinode at
their join. Halving h reduced the fundamental relative error by factors
above 3.97 in both cases. For the quarter-wave bilayer with index ratio 2
the half trace at centre is −5/4 and the fractional half-gap is
2 arcsin(1/3)/π. The [Lean checks](../../lean/EMKitChecks/Modes.lean)
cover the elimination identity, row scaling and cyclic half trace
algebra with exact scalar operations.

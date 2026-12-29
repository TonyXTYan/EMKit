# Field and wave calculations

Import the modules directly from this directory in a browser, or use the
package exports from Node 22 or later inside the repository. No DOM, worker,
graphics device or sibling checkout is needed.

See [models and units](../docs/conventions.md) for the choice of solver
and [worked examples](../docs/worked-examples.md) for runnable comparisons.

## Three-dimensional fields

Start with a [matched slab](../docs/worked-examples.md#recover-a-negative-index)
whose index is known. Next compare the two illumination directions of an
asymmetric ring. Use the following modules individually or together.

| Module | Calculation | Key assumption |
| --- | --- | --- |
| [`volume`](docs/volume.md) | Advance all six components with electric and magnetic poles, Bloch phases and absorbing layers. | Cubic SI cells and component-wise material response. |
| [`geometry`](docs/geometry.md) | Sample solids, STL meshes and PCB layers on staggered locations. | Surface detail must survive voxelisation. |
| [`unitCells`](docs/unitCells.md) | Generate periodic split rings, wires and fishnets. | Metal edges are perfect conductors. |
| [`ports`](docs/ports.md) | Calibrate scattering, resolve diffraction and retrieve a slab index. | The inverse requires a symmetric model and the branch choice matters. |
| [`nearFar`](docs/nearFar.md) | Transform a closed surface to radiated intensity and directivity. | A finite source in a homogeneous lossless exterior. |
| [`inverse`](docs/inverse.md) | Fit traces with a bounded dielectric and a maximum fill fraction. | Real fields, fixed step, static media and PEC or periodic boundaries. |
| [`volumeKernels`](docs/volumeKernels.md) | Advance a source-free batch in JS, Rust/Wasm SIMD or WebGPU. | Real nondispersive grids without absorption or phase twists. |

The [verification guide](../docs/physics-checks.md#three-dimensional-fields)
links each physical assumption to the corresponding exact result and
implementation check.

## Metamaterials

Start with the [worked comparisons and SIMD guide](docs/metamaterials.md).
Use exp(+iωt), frequencies in Hz and distances in metres.

| Guide | What you can calculate |
| --- | --- |
| [Effective media](docs/effective.md) | Spherical mixtures, loaded split-ring permeability and branch-aware retrieval from complex slab data. |
| [Tensor waves](docs/tensors.md) | Laminates, tilted uniaxial interfaces, hyperbolic refraction and zero-index slab limits. |
| [Vector sheets](docs/sheets.md) | Huygens retarders, general tangential jumps, polarisation conversion and absorption. |
| [Photonic bands](docs/photonic.md) | Two-dimensional periodic rods, holes and pixel cells, Bloch fields and sampled gaps. |
| [Diffraction gratings](docs/rcwa.md) | Coupled Fourier orders and internal fields in shifted dielectric layers. |
| [Transformation optics](docs/transformation.md) | Coordinate maps, cloaks, concentrators, material tensors, mapped rays and flux. |
| [Tunable resonators](docs/modulation.md) | Travelling modulation, directional sideband conversion, bias work and Kerr bistability. |

## Nonlinear models

| Guide and module | What you can calculate |
| --- | --- |
| [Three-wave mixing](docs/threeWave.md) · `threeWave` | Generate sum and difference frequencies, deplete a pump, reverse the coupling in a poled crystal and find the oscillation threshold of a singly resonant cavity. |
| [Kerr phase and mixing](docs/kerr.md) · `kerr` | Apply self- and cross-phase modulation. Follow a selected four-wave interaction with one or two pumps. |
| [Fibre propagation](docs/nlse.md) · `nlse` | Resolve solitons, modulation instability and broadband pulse propagation with dispersion, loss, delayed Raman response and self-steepening. |
| [Nonlinear Maxwell](docs/nonlinearMaxwell.md) · `nonlinearMaxwell` | Resolve the real carrier and its harmonics on a 1D staggered grid in instantaneous cubic and saturating dielectrics. |
| [Driven Kerr ring](docs/resonator.md) · `resonator` | Find homogeneous branches and their stability, then seed sidebands and evolve a transient frequency comb. |
| [Magnetic hysteresis](docs/hysteresis.md) · `hysteresis` | Sweep a population of magnetic relays, retain minor-loop history and measure loss and harmonics. |

The travelling optical envelopes use exp(i(kz−ωt)) and power in W.
The ring uses normalised units. The Maxwell and magnetic solvers use SI
fields. See the [cross-model checks and optional SIMD kernels](docs/nonlinear.md)
for phase conventions, numerical tolerances and examples.

## Field solvers

See [electrostatics and induction](../docs/fields.md) for layered dielectrics,
fixed-potential Poisson problems, coupled coils and the cavity convergence check.

| Guide | What you can calculate |
| --- | --- |
| [Magnetostatics](docs/magnetostatics.md) | Integrate a straight current segment, assemble a polygonal loop, sample a circular loop and compute mutual inductance between disjoint filaments. |
| [Materials](docs/materials.md) | Specify passive Drude and Lorentz oscillators once. Evaluate εᵣ, complex poles and the causal impulse response. |
| [Multilayers](docs/multilayer.md) | Compute oblique TE and TM scattering, transfer matrices, internal fields and absorbed power per layer, including negative-index and evanescent cases. |
| [Time-domain Maxwell](docs/fdtd.md) | Step a one-dimensional Yee grid with the same dispersive material records, source work, oscillator loss, stored energy and flux through the ends. |
| [Relativity](docs/relativity.md) | Transform fields and events, find retarded times for uniform motion and evaluate Liénard–Wiechert potentials and fields given the emission event. |
| [Modes](docs/modes.md) | Evaluate rectangular cavities and guides, solve a one-dimensional dielectric eigenproblem and locate bands of a periodic stack. |

Use SI units and right-handed axes for these six modules. For harmonic
fields take the real part with exp(+iωt). Material frequencies are angular
frequencies in rad/s. The multilayer and modal frequency inputs are in Hz.
See the [optional Rust and Wasm SIMD guide](docs/kernels.md) for packed
batches, solver hooks, precision checks and measured costs.

### One slab in two domains

Run `node examples/dispersive-slab.mjs` from the repository root.
[The example](../examples/dispersive-slab.mjs) compares the complex
electric reflection and transmission of a Lorentz slab at 1 GHz. Its
thickness is a quarter of a free-space wavelength. The time-domain run
launches a Gaussian pulse at normal incidence and transforms two probe
traces at the carrier. A second run through air supplies the reference.
The example removes the propagation phase between each probe and its
reference plane. The frequency-domain calculation solves the same problem
by cascading scattering matrices.

| Nodes per free-space wavelength | Absolute error in r | Absolute error in t |
| ---: | ---: | ---: |
| 24 | 0.005758 | 0.006821 |
| 48 | 0.001418 | 0.001657 |
| 96 | 0.000354 | 0.000410 |
| 192 | 0.0000884 | 0.000102 |

These binary64 results used Node 24.22.3 and a Courant number of 0.75.
In [the regression test](../tests/kernels.test.mjs) each error must fall
by more than a factor of three on doubling the resolution. The finest
limits are 0.0001 for r and 0.00012 for t. The largest energy discrepancy
relative to injected work was 2.74 × 10⁻¹⁵ or less (limit 10⁻¹¹).
The finite pulse window, Mur boundaries and grid dispersion all affect
this comparison. Repeat the refinement for a new material or geometry.

### What Lean checks

The six [EMKit proof modules](../lean/EMKitChecks) check exact identities
used by the algorithms. These include cancellation-resistant segment and
retarded-time formulae, the sign of oscillator loss, cascade elimination,
local staggered energy balances and tridiagonal elimination. The companion
[physics library](https://github.com/TonyXTYan/physlib_Electromagnetism/blob/main/README.md#six-field-and-material-models)
proves the underlying continuum and algebraic results. Floating-point
errors, convergence and agreement between implementations are tested
separately. From the repository root run

```sh
cd lean
lake build
lake env lean CheckAxioms.lean
```

## A six-face check

Run [the complete example](../examples/gauss-box.mjs) with
`node examples/gauss-box.mjs`. The second charge changes the individual
readings but contributes no enclosed charge.

```js
import {flux} from "@tonyxtyan/emkit";

const box = {min:[-1,-1,-1], max:[1,1,1]};
const charges = [
  {position:[.08,.25,-.1], charge:2e-9},
  {position:[3,-1,0], charge:-1e-9}
];
const analytic = flux.pointChargeFlux(box, charges);
const sampled = flux.surfaceFlux(box, flux.coulombField(charges), {panels:16});
console.log(analytic.faces, analytic.enclosedCharge, sampled.flux);
```

Use a right-handed Cartesian frame at one instant, positive side lengths
in metres and outward normals. The public [flux module](flux.js) returns
`faces` keyed by `xMin`, `xMax`, `yMin`, `yMax`, `zMin` and `zMax`, and
`flux` for their compensated sum. The low face of each pair has negative
normal. Electric flux is in V m and magnetic flux in Wb.

| Calculation | Inputs and result |
| --- | --- |
| `surfaceFlux(box, field, options)` | Evaluate a vector callback `field(x,y,z)` on the faces. Use E in V/m or B in T. |
| `volumeIntegral(box, density, options)` | Integrate a scalar callback over the volume. A density in C/m³ yields charge in C. |
| `gaussLaw(box, electric, density, options)` | Integrate E and total charge density independently. Use smooth fields with no unresolved jumps or singular sources. |
| `affineFlux(box, centreField, gradient)` | Closed form for E(x) = E(centre) + G(x − centre), with rows of G in V/m². Each opposing pair contributes Gᵢᵢ times volume. |
| `coulombField(charges)` | Build an E callback for static vacuum point sources. Each entry gives a position in m and charge in C. |
| `pointChargeFlux(box, charges)` | Compute all six faces by signed solid angles and compare with the sum of strictly interior charges. |

The last three electric flux calculations that compare with charge
(`gaussLaw`, `affineFlux`, `pointChargeFlux`) also report `fluxCharge`
= ε₀Φ, `enclosedCharge` = Q and `residual` = ε₀Φ − Q in C. Here
ε₀ = 8.8541878128 × 10⁻¹² F/m, as in the crystal module.
`scaledResidual` divides the absolute residual by
|Q| + ε₀ Σ |Φᵢ| and returns zero when both terms vanish. This scale
remains meaningful for a net flux of zero with nonzero face readings.
Cancellation inside a single sample or face can still cost precision.

### Smooth fields and point charges

The smooth rule uses `options.panels` equal panels along each axis (integer
1 to 128, default 1) with the two Gauss–Legendre nodes ±1/√3 per panel.
Each face takes (2p)² field evaluations and the volume takes (2p)³ density
evaluations. Increase p and compare each face with its previous value.
The rule integrates cubics in each coordinate in exact arithmetic. A
small residual alone cannot detect under-resolution on both sides.

For a static point charge the flux is qΩ/(4πε₀) per face. In
`rectangleSolidAngle(d,u0,u1,v0,v1)`, d is the face displacement from the
source dotted with the outward normal. The increasing in-plane bounds
are relative to its projection, in the same units as d. The signed result
is in steradians. The [algorithm](solid-angle.js) splits about the
projection and uses the [triangle formula](https://doi.org/10.1109/TBME.1983.325207)
on each quadrant. The determinant factors into the distance and two
widths divided by ray lengths. Carrying the original box widths avoids
subtracting almost identical offsets from a very distant source.

A point charge exactly on a face, edge or corner raises `RangeError`.
A coplanar charge beyond the face contributes zero on that face.
Zero-strength sources are ignored. Evaluating a nonzero charge's field
at its position raises `RangeError`. There is no softening radius.
For q = ε₀ in SI numerical units at (1 − 10⁻⁸, 0, 0) in the example box,
the high x face receives 0.4999999955 V m. Eight panels per axis give
only about 1.47 × 10⁻⁷ V m by direct sampling. Use the solid-angle
calculation for these sources.

Use finite binary64 data. Nonfinite samples and malformed vectors raise
`TypeError`. The code rejects nonpositive side lengths, collapsed
quadrature nodes, overflow and an unrepresentably small nonzero solid
angle. Choose units and scales for which intermediate quantities are
representable. The code cannot recover coordinate detail lost before a
call or detect every underflow in a supplied field.

### Verification

[EMKit's Lean checks](../lean/EMKitChecks/BoxFlux.lean) prove polynomial
moment identities and affine face cancellation. The companion
[Physlib result][box-proof] derives the integral laws from smooth fields
in Physlib coordinates. The point-charge formula is checked separately
against high-precision values and direct integration. No proof gives a
binary64 error bound.

Run `node --test tests/flux.test.mjs tests/solid-angle.test.mjs`.
These are observed maxima rounded up on Node 24.22.3.
The [field tests](../tests/flux.test.mjs) use explicit integrals and the
[angle tests](../tests/solid-angle.test.mjs) include the independent
150-digit mpmath recipe.

| Comparison | Difference | Threshold |
| --- | --- | --- |
| Translated affine box, 1, 3 and 7 panels | 4.27 × 10⁻¹⁴ V m | 2 × 10⁻¹³ |
| 64 tensor monomials, degree ≤ 3 per axis | 5.56 × 10⁻¹⁶ relative | 5 × 10⁻¹⁵ |
| exp(x + y + z) on the example cube, 32 panels, boundary and volume divided by ε₀ where applicable | 9.18 × 10⁻⁸ and 1.38 × 10⁻⁷ V m | 10⁻⁷ and 1.5 × 10⁻⁷ |
| Two-charge example, face against direct integration at 128 panels | 2.74 × 10⁻⁹ V m | 10⁻⁸ |
| Interior and exterior, 42 positions through the six faces | 1.82 × 10⁻¹⁶ scaled residual | 2 × 10⁻¹⁵ |
| Signed solid angles, 9 fixtures each at 3 scales | 2.75 × 10⁻¹⁶ relative | 5 × 10⁻¹⁵ |
| Two solid angles against 512-panel Simpson integration | 1.02 × 10⁻¹¹ sr | 10⁻¹⁰ |

## Complex waves

The [wave engine](waves.js) represents scalar amplitudes as real/imaginary
pairs. `fft(re, im)` transforms two disjoint arrays in place with the
unnormalised negative exponential. `fft(re, im, true)` applies the inverse
and divides by N. The length must be a power of two from 1 through 2²⁴.
`propagate(re, im, hr, hi)` applies an unshifted complex spectral multiplier
to the periodic field. Keep transfer arrays separate from the field.
`frequencyBin(i, N, step)` gives radians per unit of positive sample spacing
with a negative Nyquist bin. Pad the window when modelling an isolated pulse.

```js
import {slab, metasurface, poling} from "@tonyxtyan/emkit";

const lens = slab.solveSlab({source:"beam", tilt:35, polarisation:"TE"});
const pitch = 3 * metasurface.designWave / 8;
const reflector = metasurface.analyse({
  pitch, frequency:10, phases:metasurface.design("ramp",pitch)
});
const laser = {crystal:"ktp", nm:1064, temperature:40};
const pulse = poling.simulate({...laser, period:poling.medium(laser).period,
  chirp:0, signs:poling.alternating(64), width:100, intensity:1.1});
console.log(lens.T, reflector.peak.m, pulse.frames.at(-1).harmonic);
```

- [Slab](slab.js) uses exp(+iωt − ik·r) with vacuum on both sides,
  TE Eᵧ or TM Hᵧ, lengths in reference wavelengths at 10 GHz and
  tilt in degrees. The complex square root in the engine is principal.
  The material solver selects the outgoing branch. Passive loss has
  negative imaginary part. R and T weight propagating components by
  normal power. The thin window can include evanescent modes up to
  2.5 times the vacuum wave number. The calculation is monochromatic.
  A beam wider than the FFT period can sample just one Fourier mode.
  If the sampled weights vanish or the incident beam power falls below
  the smallest normal binary64 value, `solveSlab` throws a `RangeError`.
  Reduce the waist or change the tilt to resolve the spectrum.
- [Metasurface](metasurface.js) uses exp(+iωt), TE incidence from z > 0,
  32 tile phases in degrees, pitch in mm and frequency in GHz.
  `design` requires positive pitch, incidence strictly between −90° and
  90°, steering within ±90° and positive focal distance for a lens or
  split focus. `quantise` wraps a finite angle to one turn. Use zero
  levels for continuous phase or a positive integer for stepped phase.
  The finite and periodic masks prescribe a field. For a coupled periodic
  impedance use `model:"coupled"`, compare cutoffs and inspect
  `diagnostics.missingOpen`, `change` and `residual`. The model cannot
  predict the fabricated cell geometry.
- [Poling](poling.js) has a [four-case KTP comparison](docs/poling.md). It uses collinear carriers exp(i(kz − ωt)), with
  physical detuning opposite to the FFT bin. Enter wavelength in nm,
  temperature in °C, mean pitch at 25 °C in µm, chirp in percent, input
  intensity FWHM in fs and peak intensity in GW/cm². Signed half-domain
  pairs control lossless quadratic exchange with pump depletion. The
  time window moves with the fundamental. Test conversion accuracy with
  `{samples:512, refinement:4}` as the second argument to `simulate`.
  The energy drift alone cannot diagnose pulse or domain resolution.

[Fourier tests](../tests/waves.test.mjs) give a maximum absolute difference
of 7.11 × 10⁻¹⁵ against direct sums through 64 samples (tolerance 10⁻¹³)
and relative Parseval error below 6.11 × 10⁻¹⁵ through 4096 samples
(tolerance 2 × 10⁻¹⁴). See the [slab](../tests/slab.test.mjs),
[sheet](../tests/metasurface.test.mjs) and [pulse](../tests/poling.test.mjs)
tests for closed forms and refinement checks. Run the extended 16-case
pulse study with `EMKIT_POLING_STUDY=1 node --test tests/poling.test.mjs`.

[box-proof]: https://github.com/TonyXTYan/physlib_Electromagnetism/blob/add29d49b9b372ed68df2190177df5d499215afd/docs/PhyslibElectromagnetism/Fields/BoxFlux.md

# Connecting the nonlinear models

If you know which waves can exchange power, try [three](threeWave.md)
or [four](kerr.md) carriers. To allow new sidebands, evolve a
[fibre pulse](nlse.md) or a [driven ring](resonator.md). To follow the
real electric field within an optical cycle, use the [Maxwell grid](nonlinearMaxwell.md).
The [magnetic model](hysteresis.md) follows a separate quasistatic field
history. Each guide lists the assumptions behind its predictions.

## Check one model against another

Run `node examples/nonlinear.mjs` from the repository root with Node 22
or later. The [example](../../examples/nonlinear.mjs) compares **complex
amplitudes** so that a sign error cannot hide behind a correct power.
The [tests](../../tests/nonlinear-kernels.test.mjs) repeat each experiment
in binary64 with both the JavaScript and Wasm implementations.

### Two routes to frequency doubling

In the three-wave equations set the two lower frequencies equal, with
distinguishable modes A = B = F/√2. Their combined power is |F|².
The upper mode is then driven by κF²/2. Set κ = 2g to recover the
single fundamental of [the poled-crystal solver](../poling.js).
Compare one midpoint exchange per cell with the same integrated coupling
including its signed phase mismatch. At Δk = 3 rad/m over 1.2 m, 256
cells gave 11.366% conversion and absolute field differences below
7 × 10⁻¹⁶ √W in both channels (limit 10⁻¹² √W). This checks the
normalisation of a common step. It does not measure integration error.

### A narrow slice of a broadband pulse

Seed the upper sideband of a 1 W, 200 THz pump at +2 THz with
10⁻⁴ √W. The four-wave model keeps just the pump and the symmetric
pair. The fibre calculation uses 64 Fourier bins. Take γ = 1 W⁻¹ m⁻¹,
β₂ = −10⁻²⁶ s²/m, Δk = β₂Ω² and L = 0.45 m. Set the shock time to
1/ω₀ to reproduce the frequency weights of the three optical channels.

With exp(i(kz−ωt)), positive optical detuning corresponds to bin n−1
for this seed. Remove exp(iΔkL/2) from both sidebands to compare the
interaction-picture envelopes. The larger complex difference, divided
by seed amplitude, fell from 6.38 × 10⁻⁶ at 32 steps to 1.02 × 10⁻⁷
at 256 (limit 2 × 10⁻⁷). At larger seed powers the fibre can excite
additional lines that this isolated quartet omits.

### The same cubic response with and without the carrier

Use a matched, dispersionless slab one vacuum wavelength thick at
1.55 µm. The real peak field E is about 10⁸ V/m, with χ₃ = 10⁻²⁰ m²/V².
For a weak instantaneous response at linear index one, the fundamental
of cos³θ is 3 cos θ/4. To first order the added phase is

> Δφ = 3 k₀ L χ₃ E² / 8 = γ P L, with n₂ = 3χ₃/(4 ε₀ c).

The third harmonic has one third the source amplitude and three times
the wavenumber. With perfect phase matching its leading amplitude ratio
|E₃|/|E₁| is also Δφ. Compare the Maxwell solution with an identical
empty grid to remove the incident phase and residual third harmonic.
At 128 cells per wavelength the phase was 0.000235865 rad against
0.000235868 rad. Relative phase and amplitude-ratio errors were below
1.24 × 10⁻⁵ and 0.00308 (limits 10⁻⁴ and 0.005). Both fell by more
than a factor of three on each doubling from 32 to 128 cells. Higher
orders in χ₃ E² and finite boundaries limit this comparison.

## Accelerate a calculation

Importing the package loads no binary. To use SIMD128, create one
[kernel instance](kernels.md) and pass the relevant methods to the
solver. This example propagates a fundamental soliton by one dispersion
length. Its centre gains approximately 0.5 radians.

```js
import {readFileSync} from "node:fs";
import {kernels, nlse} from "@tonyxtyan/emkit";

const url = new URL(import.meta.resolve("@tonyxtyan/emkit/fields-simd.wasm"));
const fast = kernels.createKernels(readFileSync(url));
const dt = 10e-15, beta2 = -20e-27, gamma = .01;
const pulse = nlse.soliton({samples:512, dt, width:100e-15, beta2, gamma});
const out = nlse.propagate(pulse, {
  dt, length:.5, steps:128, beta:[beta2], gamma, ...fast
});
console.log(Math.atan2(out.im[256], out.re[256]));
```

Omit `...fast` to run in JavaScript. The [Rust crate](../../rust/fields/src/lib.rs)
exports the same numerical operations for native use. It uses SSE2 on
x86-64 and has a portable path. The benchmark includes the parts of each
public solver that still run in JavaScript.

| Solver | Option | What runs in Rust |
| --- | --- | --- |
| `threeWave.threeWave`, `threeWave.opo` | `mix: fast.mix3` | Midpoint exchange of packed [A,B,C] rows with weight fA/fC |
| `kerr.fourWave` | `mix: fast.mix4` | Midpoint exchange of [A,B,C,D] with weights fⱼ / mean(fA,fB). A single pump uses two equal slots internally. |
| `nlse.propagate` | `...fast` | Phase rotations, spectral steps, delayed convolution and Runge–Kutta stages for self-steepening |
| `resonator.evolve` | `...fast` | Phase rotations and driven spectral steps |
| `nonlinearMaxwell.createNonlinearMaxwell` | `invertD: fast.invertD` | Safeguarded inversion of D/ε₀ at grid nodes |
| `hysteresis.createHysteresis` | `relaySweep: fast.relaySweep` | Relay transitions, magnetisation and switching loss over a field history |

Use disjoint nonempty `Float64Array` views for the low-level nonlinear
methods. Complex mixing rows interleave real and imaginary parts in √W.
`mix3(state,weight,p,q)` and `mix4(state,weights,p,q)` update the state
using the integrated coupling p + iq. Each checks the residual after
12 fixed-point iterations. Reduce the propagation step if it fails.

The fibre and cavity use separate real and imaginary arrays. The
[split-step interface](nlse.md#kernels-and-failures) includes the optional
delayed and shock arrays. The FFT plan is reused for a fixed grid length.
For a standalone Kerr rotation use `fast.phase(re,im,factor,offset)` with
angle factor × |A|² + offset in radians. For small angles the
[paired approximation](../../rust/fields/src/optics.rs) uses sine and
cosine through degrees 13 and 14. Larger angles use full range reduction.

The Wasm bridge commits writable buffers only after a successful call.
The 64 MiB exchange limit counts all inputs and outputs. FFT plans and
integration work arrays need additional memory. For native Rust, discard
partial results on error. Each solver guide distinguishes zero signal,
an invalid domain and a failed numerical solve.

## Reproduce the comparisons

```sh
node --test tests/nonlinear-kernels.test.mjs
node rust/fields/bench-nonlinear.mjs
python3 oracle/nonlinear/generate.py --check
```

The last command needs mpmath 1.3.0. The [reference generator](../../oracle/nonlinear/generate.py)
integrates the continuous coupled equations at 36 decimal digits with
a Taylor method and stores 22 significant digits. At 1,024 steps the
largest absolute quadrature differences against the stored answers
were 1.84 × 10⁻⁸ √W for three-wave mixing (limit 2 × 10⁻⁸), and
1.07 × 10⁻⁸ √W across the two four-wave cases (limit 1.2 × 10⁻⁸).
JavaScript and Wasm gave the same errors on this run.

The [benchmark](../../rust/fields/bench-nonlinear.mjs) checks both
outputs before timing. These are median microseconds per complete solve
over 15 warmed windows on Linux x86-64, Node 24.22.3, Rust 1.85.1.
They include validation, allocation and copying, with inputs and the
Wasm instance prepared in advance. Problem size and machine matter,
especially for small batches.

| Work per solve | JS µs | Wasm SIMD µs | JS time / Wasm time |
| --- | ---: | ---: | ---: |
| Three-wave mixing, 257 rows × 64 steps | 4,087 | 1,492 | 2.74 |
| Four-wave mixing, 257 rows × 64 steps | 6,944 | 3,177 | 2.19 |
| Kerr fibre, 1,024 samples × 64 steps | 6,866 | 2,382 | 2.88 |
| Raman and shock, 1,024 samples × 64 steps | 73,531 | 24,948 | 2.95 |
| Driven ring, 1,024 samples × 128 steps | 15,127 | 4,747 | 3.19 |
| Saturating Maxwell grid, 2,049 nodes × 64 steps | 8,324 | 6,903 | 1.21 |
| Magnetism, 961 relays × 1,025 field samples | 2,891 | 1,609 | 1.80 |

## What Lean checks

The [physics library](https://github.com/TonyXTYan/physlib_Electromagnetism)
covers continuous wave balances, spectral photon flux, electromagnetic
work, cavity stability and magnetic loss under explicit hypotheses.
[EMKit checks](../../lean/EMKitChecks.lean) focus on discrete identities.
For example, [a frozen Fourier mode](../../lean/EMKitChecks/SpectralStep.lean)
with phase x over one RK4 substep has squared gain minus one equal to
x⁶(x²−8)/576. This proves no growth for x² ≤ 8 in that scalar problem.
A coupled nonlinear calculation still needs convergence tests. Exact
algebra supplies no general bound on floating-point error.

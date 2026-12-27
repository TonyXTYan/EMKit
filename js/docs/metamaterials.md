# Connecting metamaterial models

Run `node examples/metamaterials.mjs` in the checkout with Node 22+.
[The example](../../examples/metamaterials.mjs) combines the modules
below. Units are SI, with peak phasors exp(+iωt) and forward propagation
exp(−ikz). Negative imaginary parts describe passive loss for scalar ε
and μ. Check each guide for its reference planes and field normalisation.

## Can a passive medium have negative phase velocity?

Start with [an RLC split ring](effective.md) of radius 1 mm, cut
width 10 µm, wire radius 80 µm and pitch 2.5 mm. A lumped 4 pF load and
0.5 Ω series resistance give a resonance near 1.388 GHz. Align H with the
ring normal. Independently prescribe a Drude electric response with
plasma frequency 2.3 GHz, damping 2π × 20 MHz and high-frequency
permittivity one. This represents one polarisation at normal incidence.
Ring interactions, electric coupling to the gap and spatial dispersion
can change the response in a real array.

At 1.457 GHz the simulation gives εᵣ ≈ −1.491 − 0.034i and
μᵣ ≈ −1.527 − 0.453i. [The outgoing mode](tensors.md) carries positive
normal power with n ≈ −1.522 − 0.239i. The wave decays with increasing z
while its phase fronts move towards the entrance. A 10 mm
[slab](multilayer.md) reflects 0.33%, transmits 86.50% and absorbs
13.17% of the incident power.

The example then feeds the complex reflection and transmission back to
the slab inverse. In 101 samples from 1.01 to 1.11 times resonance the
principal branch recovers εᵣ, μᵣ and n with maximum absolute complex
error below 3.21 × 10⁻¹⁵ (tolerance 10⁻¹²). This checks the consistency
of two algorithms on synthetic data. For measured data, branch choice,
reference-plane offsets, finite thickness and the validity of the local
material model need independent checks.

## When is a patterned dielectric effectively homogeneous?

Compare the [diffraction solver](rcwa.md) against a uniaxial slab with
its optic axis along x. Ridges of εᵣ = 4 occupy 40% of each period, in
air. In the long-wavelength limit the normal component uses the harmonic
mean and the other components the arithmetic mean. The slab thickness
is 0.24λ₀ and incidence is 0.27 rad. At Fourier order 9 the example gives

| Period / λ₀ | TE reflectance | TM reflectance | Total power in nonzero orders, TE / TM |
| ---: | ---: | ---: | ---: |
| 1.5 | 0.03720 | 0.15400 | 0.33143 / 0.29223 |
| 0.25 | 0.11512 | 0.02135 | 0 / 0 |
| 0.015625 | 0.10634 | 0.02340 | 0 / 0 |
| Homogeneous limit | 0.10632 | 0.02355 | 0 / 0 |

At the largest pitch the laterally uniform slab has no way to represent
the extra beams. The [two-dimensional band solver](photonic.md) answers
a different question about periodicity. It computes the allowed
frequencies of an infinite square lattice at a given Bloch wavevector.
A gap seen on Γ–X–M–Γ requires further sampling across the zone before
it can be called a complete band gap.

## Can a shorter layer give the same phase?

[Transform vacuum](transformation.md) with J = diag(1,1,s), s > 0.
Both relative tensors become diag(1/s,1/s,s). At thickness sL the
[tensor slab](tensors.md) should transmit with the same phase as vacuum
of length L, with zero reflection. The [integration tests](../../tests/metamaterial-kernels.test.mjs)
sweep four stretches from 0.05 to 2.4 and four angles for TE and TM.
For L = 37 mm at 10 GHz the largest absolute complex error is below
3.11 × 10⁻¹⁵ (limit 10⁻¹²). The radial cloak and concentrator examples
give ideal tensors and mapped rays. Scattering by a fabricated, discretised
cloak requires a separate finite-wave calculation.

## Which channel receives the power?

- A matched [Huygens sheet](sheets.md) with principal phases ±π/2
  rotated by 45° takes unit x input to i times the y unit vector at
  normal incidence. A purely electric sheet between equal ports can
  absorb at most half of one-sided incident power.
- In the [biased chain](modulation.md), holding the travelling bias
  fixed gives 72.06% carrier transmission in one direction and 21.16%
  in the other. The balance appears in sidebands for this lossless
  example. Carrier contrast alone says nothing about total isolation.
  In general the modulation can exchange power with the waves.

## Optional Rust and Wasm kernels

The [existing loader](kernels.md) also supplies the new operations.
No binary loads by default. This example runs a grating and a sideband
calculation with the same instance.

```js
import {readFileSync} from "node:fs";
import {kernels, rcwa, modulation} from "@tonyxtyan/emkit";

const url = new URL(import.meta.resolve("@tonyxtyan/emkit/fields-simd.wasm"));
const fast = kernels.createKernels(readFileSync(url));
const grating = rcwa.grating({
  frequency:299792458, period:1.5, angle:.27, order:9, polarisation:"TE",
  layers:[{epsilon:4, fill:.4, thickness:.24}], ...fast
});
console.log(grating.R, grating.T, grating.missingOpen);

const chain = modulation.modulatedChain({
  frequency:1e9, resonance:1e9, external:1e6, modulation:2e6, depth:1e6,
  phases:[0,Math.PI/2], delay:125e-9, orders:12, ...fast
});
console.log(chain.carrier, chain.converted, chain.work);
```

| Operation | How to use it |
| --- | --- |
| `fast.ringBatch` | Pass as the second argument to `ring.sweep`. Frequencies and resonant linewidths are in Hz. |
| `fast.pushForward` | Supply to `radialDevice` or map equally sized batches of real 3×3 Jacobians and tensors in row order. |
| `fast.eigen` | Supply to `photonic.modes`, `photonic.bands`, `sheets.scatter` and `rcwa.grating` as `eigen`. |
| `fast.solveComplex` | Also available as `fast.solve`. Supplies the `solve` option for sheets, gratings and the optional dense Floquet check. |
| `fast.floquet` | Pass to `modulatedChain` as `floquet`. Uses a paired tridiagonal solve and reuses the factors at each resonator. |

The new Wasm methods read nonempty `Float64Array` inputs and return
owned results. The 64 MiB exchange limit includes the full output.
Native Rust uses SSE2 on x86-64 or a portable fallback. Its dense solvers
overwrite their scratch arguments. Discard partial output on error.

[The symmetric solver](../symmetric.js) takes a square real matrix in row
order. Cyclic Jacobi rotations return ascending `values` and a row-major
matrix `vectors` with unit eigenvectors in columns. Compare subspaces at
repeated eigenvalues. The input must be exactly symmetric. The rotation
threshold is machine epsilon times the maximum absolute entry. Failure
to settle in 64 sweeps raises an error.

[The complex solver](../scattering.js) takes A and B for AX = B in
row order, interleaving real and imaginary parts. A is n by n and B may
have multiple columns. After scaling each equation by its largest real
or imaginary coefficient, partial pivoting rejects pivots no larger than
32n machine epsilons and growth beyond 1/√ε for machine epsilon ε.
These tests catch some singular and unstable systems. Compare residuals
and refine the physical discretisation separately.

## Reproduce the timings and checks

```sh
node rust/fields/bench-metamaterials.mjs
node --test tests/metamaterial-kernels.test.mjs tests/rcwa.test.mjs
cargo test --locked --manifest-path rust/fields/Cargo.toml
cargo test --locked --manifest-path rust/fields/Cargo.toml --features portable
node rust/fields/build.mjs --check
```

[The benchmark](../../rust/fields/bench-metamaterials.mjs) checks output
agreement before timing full public calls. These are median microseconds
per call across 15 warmed windows in one Linux x86-64 run with Node
24.22.3 and Rust 1.85.1. Input preparation and Wasm instantiation happen
before timing. Validation, allocation, JS orchestration and copies are
included. Speedups depend on problem size and machine.

| Work | JS µs | Wasm SIMD µs | JS time / Wasm time |
| --- | ---: | ---: | ---: |
| Ring, 8,193 frequencies | 1,227 | 198 | 6.21 |
| 2,049 tensor transformations | 1,178 | 997 | 1.18 |
| 97 complex rows, 8 sources | 1,718 | 587 | 2.93 |
| Photonic crystal, 81 plane waves | 18,526 | 9,730 | 1.90 |
| Grating, 41 orders and two layers | 21,667 | 15,349 | 1.41 |
| Four-port sheet | 165 | 158 | 1.04 |
| 65 frequencies through four biased sites | 342 | 44 | 7.78 |

The [Lean checks](../../lean/EMKitChecks.lean) cover steps in the
discrete algorithms. [The physics library](https://github.com/TonyXTYan/physlib_Electromagnetism)
proves identities under explicit physical assumptions. Each solver guide
gives independent tests, including numerical tolerances and limits of
the model.

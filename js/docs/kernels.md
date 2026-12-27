# Rust and WebAssembly field kernels

Use the JavaScript solvers directly for single evaluations. For large sweeps
the [Rust crate](../../rust/fields/src/lib.rs) groups independent binary64
calculations in pairs. On x86-64 it uses SSE2. The supplied WebAssembly
module uses SIMD128. Other native targets have a portable path. An odd final
sample is repeated in the unused lane so padding cannot introduce a pole
or a point on a wire. The grid kernel handles its last cell separately.

## Load once and reuse

Run this as a Node ES module inside the repository.

```js
import {readFileSync} from "node:fs";
import {kernels, modes} from "@tonyxtyan/emkit";

const url = new URL(import.meta.resolve("@tonyxtyan/emkit/fields-simd.wasm"));
const fast = kernels.createKernels(readFileSync(url));
const material = {epsilonInf:2, oscillators:[{omega0:0,gamma:1,strength:5}]};
console.log(fast.sweepPermittivity(material,[1,2,3])); // εᵣ(2) = 1 − 0.5i
const result = modes.layeredModes({
  length:.12, epsilon:new Float64Array(127).fill(2.25),
  count:7, counts:fast.sturmCount
});
console.log(result.modes.map(m => m.frequency)); // Hz
```

Importing EMKit does no I/O. Pass the shipped bytes or a compiled
`WebAssembly.Module` to `createKernels` when SIMD128 is available. Without
it, use the ordinary JS functions and omit `counts` and `yee` in the solvers.
Each instance owns its scratch memory. The maximum combined exchange size
is 64 MiB including inputs and outputs. The wrapper copies out each result
so it survives subsequent calls and memory growth.

The [nonlinear models](nonlinear.md) use the same loader. Their optical
carrier, in-place arrays and coupled time steps are described separately.

The [metamaterial kernels](metamaterials.md#optional-rust-and-wasm-kernels)
add real eigenmodes, complex scattering, ring sweeps, coordinate maps
and time-modulated resonators.

For 3D source-free batches, see [the volume kernels](volumeKernels.md)
for the required material coefficients, WebGPU option and precision checks.

## Linear field kernels

Use flat arrays or `Float64Array` for numeric buffers. Complex entries take
two consecutive slots, real followed by imaginary, with exp(+iωt).
Coordinates are right-handed. The methods below return a fresh
`Float64Array` except for the two in-place time updates.

| Method | Inputs and outputs |
| --- | --- |
| `loopField(vertices, current, probes)` | Closed polygon as an array of xyz vertices in metres. Current follows vertex order in A. Flat xyz probe triples in metres give flat B triples in T. |
| `boostFields(fields, velocity)` | Rows [Eₓ,Eᵧ,E_z,Bₓ,Bᵧ,B_z] in V/m and T transform to the observer moving at the supplied common xyz velocity in m/s. |
| `sweepPermittivity(material, omega)` | One [material](materials.md) and a buffer of positive angular frequencies in rad/s give complex εᵣ. |
| `cascade(blocks, count)` | At each of `count` samples connect successive two-ports from left to right. Each block has four complex entries S₁₁, S₁₂, S₂₁, S₂₂. The result is one two-port per sample. |
| `blochDiscriminant(blocks, count)` | Use four real entries in row order per layer acting on [E, −iH] as in [modes](modes.md). Returns half the trace of the product at each sample. |
| `sturmCount(diagonal, offDiagonal, shifts)` | Real symmetric tridiagonal with n and n−1 entries. Counts negative elimination pivots at each shift, replacing pivots smaller than 10⁻¹⁰⁰ in magnitude by −10⁻¹⁰⁰. |
| `yee(e,h,current,epsilonInf,S)` | Advance a staggered curl step at S = cΔt/Δz. Current is ΣΔPₓ/ε₀ in V/m. The caller supplies boundary and source updates. Pass as `yee:fast.yee` to [createFDTD](fdtd.md). |
| `yeePEC(e,h,epsilon,S,steps)` | Run multiple source-free steps on a nondispersive dielectric, with both E endpoints held at zero. Use a nonnegative integer step count and 0 < S² < min interior εᵣ. |

Both matrix methods take one or more blocks. Store **all samples of block 0**,
then all samples of block 1 and so on. For an array of equal-depth results
from `multilayer` or `photonicBand`, pack with
`rows[0].blocks.flatMap((_,i) => rows.flatMap(s => s.blocks[i].flat()))`.
Use the same basis on connected ports. The default sample count is one.

Both Yee methods require separate writable `Float64Array` views for Eₓ
at n nodes and Z₀Hᵧ at n−1 edges, in V/m, with n ≥ 3. Use length n
`Float64Array` inputs for permittivity and current. E starts at an integer
time and h half a step earlier. The standalone PEC batch updates only these
arrays. Keep them separate from any `createFDTD` solver tracking material
history, source work and boundary flux.

A singular sample fails the batch, including at zero current on a filament.
The wrapper throws for invalid inputs, unresolved poles or resonances and
detected out-of-range arithmetic. Caller-owned Yee arrays are updated only
on success. In native Rust discard the output on error. Finite inputs alone
cannot guarantee resolution of very small gaps, extreme boosts or cancellation.
In particular, `loopField` squares distances in metres directly. At extreme
scales those squares can underflow or overflow in binary64 even when the
JavaScript solver can still evaluate a distance with `Math.hypot`.

## Reproduce and compare

Follow the [Rust setup and checks](../../docs/wasm.md#rebuild-and-check)
to reproduce both shipped modules. To check only the field kernels,
use Rust 1.85.1 with its `wasm32-unknown-unknown` target and Node 22+
from the repository root.

```sh
cargo test --offline --locked --manifest-path rust/fields/Cargo.toml
cargo test --offline --locked --manifest-path rust/fields/Cargo.toml --features portable
node rust/fields/build.mjs --check
node --test tests/*kernels.test.mjs tests/rcwa.test.mjs
```

The `portable` feature exercises the scalar fallback on SIMD-capable hosts.
The build check compares the SIMD128 release with
[`fields-simd.wasm`](../fields-simd.wasm). Omit `--check` only to replace
that binary. The [native linear tests](../../rust/fields/tests/physics.rs)
include a square current loop, a transverse boost, the Drude response, a
discrete standing wave, a matched phase delay, a quarter-wave gap and the
Dirichlet spectrum. The [integration tests](../../tests/kernels.test.mjs)
also check failure paths, buffer reuse and a [dispersive slab](../README.md#one-slab-in-two-domains).
Maximum observed off-axis difference was 4.24 × 10⁻²² T against JS
(limit 10⁻¹⁸ T). At 37 frequencies the TE and TM scattering entries agreed
exactly on this run (limit 2 × 10⁻¹²). The 501-step vacuum cavity differed
from its discrete sine solution by at most 4.89 × 10⁻¹⁵ V/m (limit 10⁻¹² V/m).

Run `node rust/fields/bench.mjs` to time the linear kernels.
One Linux x86-64 run of [the benchmark](../../rust/fields/bench.mjs) with
Node 24.22.3 gave these median times in microseconds over 15 warmed timing
windows. They include validation, allocation, dispatch and copying. Inputs
were prepared in each API's native layout before timing. These ratios
include the benefits of batching and differences in validation work.
They vary by machine and workload.

| Work per call | JS µs | Wasm SIMD µs | JS time / Wasm time |
| --- | ---: | ---: | ---: |
| 4,097 frequencies, three poles | 986 | 82 | 11.97 |
| 257 probes, 31 edges | 2,215 | 129 | 17.22 |
| 2,049 boosts | 670 | 40 | 16.58 |
| 257 shifts, 129 rows | 3,289 | 123 | 26.83 |
| 1,025 Bloch traces, six layers | 454 | 28 | 16.02 |
| 513 cascades, five blocks | 1,062 | 64 | 16.61 |
| One Yee step, 4,097 nodes | 20 | 39 | 0.50 |
| 64 PEC steps, 4,097 nodes | 908 | 350 | 2.60 |

For a single curl step the cost of moving the fields into and out of Wasm
can exceed the arithmetic savings. Prefer JS in that case. Time the full
solver on the intended input before selecting an accelerator.

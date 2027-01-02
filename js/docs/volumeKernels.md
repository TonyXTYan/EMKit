# Accelerated three-dimensional field updates

[The batch interface](../volumeKernels.js) advances real E and
$h=Z_0H$ in V/m on the [same Yee grid](volume.md) as the general solver.
Use it between prescribed field edits in static, nondispersive media,
with PEC edges and periodic or PEC boundaries. For absorbing layers,
material poles, complex fields or nonzero Bloch phase use `createVolume`.
The batch interface rejects those cases.

## Run a batch

```js
import {readFileSync} from "node:fs";
import {kernels,volumeKernels} from "@tonyxtyan/emkit";

const grid = {shape:[16,12,24],spacing:.002,courant:.48};
grid.initialE = new Float64Array(3*16*12*24);
grid.initialE[8+16*(6+12*12)] = 1;
const bytes = readFileSync(new URL(import.meta.resolve("@tonyxtyan/emkit/fields-simd.wasm")));
const fast = kernels.createKernels(bytes);
const first = await volumeKernels.evolve(grid,{steps:40,kernels:fast});
const next = await volumeKernels.evolve({
  ...grid,initialE:first.e,initialH:first.h
},{steps:40});
console.log(first.backend,next.backend,next.dt,next.e[8+16*(6+12*12)]);
```

The result contains `e`, `h`, `dt` in seconds, the batch length `steps`
and `backend`. The caller's inputs stay unchanged. For a continuation
keep the time step and material fixed. The returned magnetic field
still lags E by half a step. Each batch includes setup and a final
readback. For frequent per-step measurements use the reference solver.

| Option to `evolve` | Arithmetic | Implementation |
| --- | --- | --- |
| Neither | binary64 | JavaScript `createVolume` |
| `kernels` | binary64 | [Rust](../../rust/fields/src/volume.rs) via [SIMD128](kernels.md) |
| `device` | binary32 | WebGPU on a caller-owned GPUDevice |

Pass a device obtained with `await adapter.requestDevice()` in a secure
browser context. Errors propagate to the caller. The program can retry
without that option to use JavaScript. The caller chooses when to destroy
the device. Loading the package itself requests no adapter.

## From the curl to a dispatch

With $S=c\Delta t/\Delta x$, the two signed coefficients are
$-S/\mu_r$ and $S/\varepsilon_r$. At conducting edges the latter is zero
and the initial E is clamped. Cyclic indexing supplies the correct
tangential ghost on a PEC seam. On a periodic seam it wraps to the
opposite side. The [Rust entry point](../../rust/fields/src/volume.rs)
also accepts these coefficients directly as `yee_volume(shape,e,h,ce,ch,steps)`.
It processes adjacent x samples in pairs and handles the seam and a
possible odd tail separately. Native callers discard partial output
on error. The Wasm bridge checks for overlapping buffers and only copies
the two fields back after success. Four 3N arrays plus three dimensions
must fit the 64 MiB exchange buffer.

Each GPU invocation owns one cell and updates three components. Separate
dispatches order the magnetic and electric updates. Chunks of up to 256
steps retain fields on-device until the final readback. The GPU path
requires normal binary32 inputs or zero, a relative CFL margin of at
least $10^{-6}$ and a grid within the device storage and dispatch limits.
The margin is a guard against rounding. It gives no bound on accumulated
phase error.

## Reproduce the comparisons

```sh
node --test tests/volume-kernels.test.mjs
cargo test --locked --manifest-path rust/fields/Cargo.toml --test volume
cargo test --locked --manifest-path rust/fields/Cargo.toml --test volume --features portable
node rust/fields/bench-volume.mjs
```

For the optional browser check install Playwright with Chromium, then
run `node tests/volume-webgpu.mjs --swiftshader`. Set `CHROMIUM_PATH` to
use an existing Chromium executable. Omit `--swiftshader` to request
the platform adapter. The separate GitHub Actions `3D WebGPU kernels (SwiftShader)`
job runs this same comparison on Chromium's software adapter without adding
a browser dependency to `npm test`.

[The reference wave](../../tests/volume-reference.mjs) has discrete
frequency $\Omega=2\arcsin(S\sin(\pi/17))$ radians per step. In a
259-step run on Node 24, the maximum field error for both JS and Wasm
was below $10^{-14}$ V/m (test limit $2\times10^{-12}$). A 77-step
heterogeneous comparison across six row lengths agreed within
$5.0\times10^{-15}$ V/m. Chromium with software WebGPU gave errors
$4.70\times10^{-7}$ and $2.15\times10^{-6}$ V/m or less on the plane
wave and one heterogeneous grid (limit $5\times10^{-5}$). This checks
shader execution on a software adapter. Physical GPU performance and
long-time binary32 phase accuracy remain unmeasured.

The benchmark times seven calls after two warm-ups on a 48 × 32 × 24
grid for 48 steps. One x86-64 Node 24 run gave medians of 97 ms in
JavaScript and 59 ms with Wasm SIMD, including copies. Rerun on the
target machine before choosing a backend.

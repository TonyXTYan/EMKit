# Rust and WebAssembly in the radio labs

The radio labs ship a [24 KiB module](../labs/radio/web/wasm-radio.wasm) built
from [Rust](../rust/src/lib.rs). No Rust installation is needed to run the
site or its Node tests. The [loader](../labs/radio/web/wasm.js) makes one
asynchronous request relative to its own URL in each JavaScript context.
JavaScript remains available while the module loads and if fetching or SIMD
compilation fails. A successful load accelerates subsequent CPU calculations.
[WebGPU](webgpu.md) can take over wave rendering on supported devices.

## Numerical scope

- **Antenna display.** Two adjacent pixel centres share a SIMD calculation
  of distance and inverse distance. Distances and source coordinates are in
  wavelengths. At distance r a source contributes its normalised weight
  divided by max(r, 0.15). The phase in turns is r plus the source delay,
  with a positive source phase advance subtracted from the delay. The
  display rounds to the nearest of 32,768 phase bins and uses the same
  binary32 trigonometric table as JavaScript. The two coefficients multiply
  cos(ωt) and sin(ωt). Contrast compression follows summation. An odd final
  column runs the scalar formula. Muted sources contribute zero. The cap
  regularises the point source for display only. The probe keeps its
  unquantised JavaScript calculation.
- **Radar sweep.** For each unit viewing vector pointing towards the receiver,
  let c be its dot product with a unit facet normal. The surface model sums
  the area fractions times min(1, 0.15 c² + 0.85 c³²). This is illustrative
  relative power. Azimuth increases from +y towards +x, elevation towards +z.
  SIMD evaluates eight bearings per pass, preserving the summation order
  within each. After eight distinct integer queries a mesh with at least 64
  facets can cache the full 360° cut for the current elevation. Fractional
  bearing probes and range profiles stay on the scalar path.
- **PCB field solver.** The [two staggered updates](../rust/src/yee.rs)
  advance adjacent pairs of interior cells. First update Z₀H from forward
  differences of E, then E from backward differences of the new Z₀H.
  The [JavaScript reference](../labs/radio/web/board/fdtd.js) supplies the
  2 mm spacing, Courant number 0.55, dielectric edge coefficients, damping,
  conducting edges and drive. The 88 × 72 TMz grid evolves Ez, Hx and Hy.
  The 88 × 72 × 40 grid evolves all six components. Zero outer fields and a
  graded sponge approximate an open boundary. A solver owns its field
  buffers for its entire lifetime. It needs no per-step copies.

All three kernels use binary64 arithmetic. The wave display and field
solver round outputs to binary32. The sweep keeps binary64 results. The
module has no imports, shared memory or callbacks. Each instance reserves
about 15.4 MiB of linear memory. Fixed buffers allow 16 emitters, 524,288
pixels and 16,384 facets. Larger requests use the JavaScript implementation.

## Rebuild and check

EMKit ships two independent Rust crates. The radio labs use
[`emkit-radio`](../rust/Cargo.toml). The [field kernels](../js/docs/kernels.md)
use [`emkit-fields`](../rust/fields/Cargo.toml). Both binaries were built
with Rust 1.85.1 and its matching standard library on x86-64 Linux.
Use Node 22 or later and run these commands from the repository root.

```sh
rustup toolchain install 1.85.1 --profile minimal --target wasm32-unknown-unknown
export RUSTUP_TOOLCHAIN=1.85.1
cargo test --offline --locked --manifest-path rust/Cargo.toml
cargo test --offline --locked --manifest-path rust/fields/Cargo.toml
cargo test --offline --locked --manifest-path rust/fields/Cargo.toml --features portable
node rust/build.mjs --check
npm test
```

The [shared builder](../rust/build.mjs) runs Cargo offline with each
crate's lockfile, release profile and explicit `+simd128`. It verifies
that both modules compile without imports. The `--check` flag also
checks the Rust version and compares every byte without writing to the
shipped files. The Node tests exercise the checked-in binaries directly.

For a single module use `node labs/tools/wasm.mjs --check` for radio
or `node rust/fields/build.mjs --check` for fields. After an intentional
source change, omit `--check` to replace the selected binary with a build
from the active toolchain. Keep the pinned toolchain for reproducible
updates, then rerun the check and Node tests.

The native radio tests cover the point-source amplitude cap, phase sign,
cancellation and two perpendicular facets. Node also checks invalid-module
fallback and independent solver state.

On Node 24.22.3 the two display buffers agreed exactly with the JavaScript
table calculation on the [test grids](../labs/radio/tests/wasm.mjs). The
worst absolute difference from an independent calculation using direct
sine and cosine at the rounded phase was 3.06 × 10⁻⁵ display levels, within
the 6.11 × 10⁻⁵ tolerance. The perpendicular-facet power error was below
2.23 × 10⁻¹⁵ with a 10⁻¹⁴ tolerance. An airliner cut agreed exactly with
JavaScript. The linear-field test checks curl signs and magnitudes. All six
field arrays matched byte for byte after 130 TMz steps and 24 volume steps
on a driven board. These comparisons check implementation agreement for the
tested inputs. They do not establish physical accuracy of the board model.

## Example timings

Run `node labs/tools/wasm-bench.mjs` to time the radio kernels.
Median milliseconds on an AMD EPYC 9V74 under Node 24.22.3 in one run.

| Work per sample | JavaScript | Wasm SIMD | Speed-up |
| --- | ---: | ---: | ---: |
| 800 × 525 antenna display, 16 elements | 62.55 | 37.55 | 1.67× |
| 360 bearings, 4,380 aircraft facets | 3.31 | 2.01 | 1.65× |
| One TMz step | 0.0497 | 0.0154 | 3.22× |
| One volume step | 15.73 | 1.68 | 9.35× |

The [benchmark](../labs/tools/wasm-bench.mjs) discards four warm-up runs
and takes the median of eleven. Each TMz sample averages forty steps. The
antenna test changes one phase and includes cache rebuilding and pixel
colouring with a dummy canvas. Each radar sweep starts at a new elevation
after preparing the mesh and profile. The timings exclude network requests,
compilation, GPU and browser painting. Results vary with hardware and load.

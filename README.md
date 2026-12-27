# EMKit

Electromagnetism for teaching and simulation. EMKit combines proton NMR, classical optics from
[QMKit](https://github.com/TonyXTYan/QMKit) and electromagnetic fields from
[GRKit](https://github.com/TonyXTYan/GRKit). The JavaScript modules run in a browser
or Node without a build or third-party packages.

[EMKit documentation](https://tonyxtyan.github.io/EMKit/docs/) · [Browse the labs](https://tonyxtyan.github.io/EMKit/)

## Find your way around

| Goal | Start here |
| --- | --- |
| Pick a model | [Units, phases and assumptions](docs/conventions.md) · [worked examples](docs/worked-examples.md) |
| Use the library | [Field and wave API](js/README.md) · [nonlinear models](js/README.md#nonlinear-models) · [metamaterials](js/README.md#metamaterials) |
| Simulate a structure | [Three-dimensional fields](js/README.md#three-dimensional-fields) · [inverse design](js/docs/inverse.md) · [acceleration](js/docs/volumeKernels.md) |
| Explore the experiments | [Magnetic resonance](#play-nmr-detective) · [antennas and radar](#design-antennas-and-explore-radar) |
| Check a result | [Physics proofs](docs/physics-checks.md) · [numerical tests](tests/) · [Lean checks](lean/EMKitChecks.lean) |
| Build the documentation | [Source layout and local checks](docs/provenance.md#documentation-sources) |

## Play NMR detective

[Play NMR detective](https://tonyxtyan.github.io/EMKit/) · [Try a hidden ratio](https://tonyxtyan.github.io/EMKit/lab/nmr/?mode=ratio&seed=5) · [Explore spin echo](https://tonyxtyan.github.io/EMKit/lab/spin-echo/)

What’s in the tube? Inspect a simulated ¹H spectrum and compare four structures.
Play a set of five unknowns from **50 pure substances in nine families** or
**1,225 two-compound pairs**. In **Mixture**, adjust the molar ratio to see
how each ingredient changes the trace. In **Ratios**, identify both compounds
and deduce their relative amounts. Nine ratios give **11,025 possible mixtures**.
After each guess, select a peak to see its source on the molecule, isolate
either component and check the calculation.

Run `npm run labs` with Node 22 or later and open **`dist/index.html`** in a
browser. The file works offline. Choose **All labs → Spin echo** to fire a radio
pulse and watch the signal return. See the [lab guide](docs/labs.md) for
controls, classroom links and instructions for embedding a lab. The build also
writes the [catalogue and control metadata](docs/provenance.md#shared-page-integration) to `dist/labs.json`.

To build the full site with the [guides](docs/labs.md#use-in-a-class-or-on-another-page),
install Pandoc 3 and run `npm run pages`. Serve `dist/` over HTTP and open
`/docs/`. The standalone lab build only needs Node.

## Design antennas and explore radar

[Arrange an antenna array](https://tonyxtyan.github.io/EMKit/lab/antenna/) or
[browse eight PCB designs](https://tonyxtyan.github.io/EMKit/lab/antenna/#pcb).
Select a Butler input to load its amplitudes and phases. Steer the beam towards a
[moving radar target](https://tonyxtyan.github.io/EMKit/lab/radar/), then
[draw an outline](https://tonyxtyan.github.io/EMKit/lab/shape/) or
[inspect a 3D airliner](https://tonyxtyan.github.io/EMKit/lab/solid/) to compare
the return from different directions.

The [full-wave PCB sandbox](https://tonyxtyan.github.io/EMKit/lab/pcb/) lets you draw
copper and watch the local field, far field and frequency response together.
[Import KiCad or Gerber copper](docs/pcb-import.md), connect sheets with vias
and compare [input impedance, S₁₁, VSWR and estimated gain](docs/board-port.md).
Select **Far field** to explore the [3D radiation pattern](docs/pcb.md#far-field)
of your layout. [Try a pulse](docs/pcb.md) or compare the full-wave solver with the
two-dimensional teaching model. The browser can use [WebGPU](docs/webgpu.md)
or [Rust compiled to WebAssembly SIMD](docs/wasm.md), with a JavaScript fallback.
[Lean and symbolic checks](docs/radio-verification.md) and
[wave propagation tests](docs/board-checks.md) explain what has been verified.

The [radio lab guide](labs/radio/README.md) explains the models and their limits.
For local use, run `npm run labs`, serve `dist` over HTTP and choose **All labs**.

## Try the calculations

With Node 22 or later, run these commands from the repository root.

```sh
npm test
npm run example
```

[The example](examples/beam-stress.mjs) follows a 1.064 µm beam through an ideal BBO
quarter-wave plate and a horizontal analyser. The plate turns 45° linear polarisation
into circular polarisation. The analyser transmits half the incident energy flux.
The example checks that prediction using the Maxwell stress–energy tensor in vacuum.

```js
import { polarisation as P, crystals, maxwell } from "./js/emkit.js";

const beam = P.light("linear", 45);
console.log(P.share(beam, [{ angle: 0, delay: 90 }, { angle: 0 }])); // 0.5

const angle = crystals.matchAngle({ crystal: "bbo", type: "I" }, { pump: 0.405 });
console.log(angle * 180 / Math.PI); // about 29° for 0.810 µm → 0.405 µm

const point = maxwell.kerrNewman({ mass: 1, spin: 0, charge: 0.5, r: 5, theta: Math.PI / 2 });
console.log(point.field[1][0]); // F_rt = 0.02
```

Run `node examples/gauss-box.mjs` to compare the six outward face fluxes
of a box with the enclosed charge. The [field and wave API](js/README.md)
also covers complex Fourier propagation, planar slabs, reflectors and
second-harmonic pulse propagation. All calculations run independently
of the lab interface.

Run `node examples/dispersive-slab.mjs` to compare a 1 GHz pulse with
the complex reflection and transmission predicted by a multilayer stack.
The [six field solver guides](js/README.md#field-solvers) cover magnetic
loops, passive dispersion, multilayers, one-dimensional Maxwell evolution,
relativistic fields and eigenmodes. The [Rust and Wasm SIMD guide](js/docs/kernels.md)
explains how to accelerate batches and reproduce the numerical comparisons.

Run `node examples/nonlinear.mjs` to compare frequency doubling, four-wave
mixing and third-harmonic generation across independent models. The
[nonlinear guides](js/README.md#nonlinear-models) also cover optical
parametric oscillation, pulse broadening, Kerr combs, saturating media
and magnetic hysteresis. Each solver runs in JavaScript with optional
[Rust and Wasm SIMD acceleration](js/docs/nonlinear.md).

Run `node examples/metamaterials.mjs` to retrieve the index of a loaded
ring array with a specified electric response, compare a grating with
a homogeneous slab and trace power into polarisation and frequency
channels. The [metamaterial guides](js/README.md#metamaterials) include
2D photonic bands, transformation optics and optional SIMD acceleration.

Run `node examples/volume.mjs` to extract the complex index of a
matched dispersive slab from a broadband 3D field calculation. Add
`--cells` for a [wire grid, split ring and perforated films](docs/worked-examples.md#replace-the-slab-with-metal-patterns).
Run `node examples/inverse.mjs` to fit two field traces with a constrained
dielectric profile. These examples use the library directly.

## Choose a calculation

| Module | What it computes | Conventions to check |
| --- | --- | --- |
| [Polarisation](docs/polarisation.md) | Jones fields, mixed Stokes beams, filters, splitters and retarders | Angles and phase delays in **degrees**, transmissions in power |
| [Crystals](docs/crystals.md) | Dispersion, walk-off, phase matching and second-harmonic power in BBO, KDP, KTP and MgO:LiNbO₃ | **Radians**, µm, fs and °C. Check the fit range with `modelDomain`. |
| [Maxwell](docs/maxwell.md) | F = dA, stress–energy in a supplied metric, Kerr–Newman fields and the spherical limit | Signature −+++, G = c = 1, covariant components, θ in **radians** |
| [Proton spectra](docs/spectrum.md) | First-order multiplets, line shapes and integrals for assigned groups | Chemical shifts in ppm, coupling in Hz, reference frequency in MHz |
| [Spin echo](docs/nmr.md) | Magnetisation and the receiver signal after one or two pulses | Rotating frame, time in ms, offsets in Hz, field in T |

The [NMR samples](docs/samples.md) use rounded teaching values. The crystal fits and
focused-beam estimates carry no specimen calibration. Read the [source and comparison notes](docs/provenance.md)
for the sibling revisions, numerical checks and how to rerun them.

## Background

The [survey](docs/scout/README.md) maps [sibling work](docs/scout/siblings.md),
compares [simulators and teaching tools](docs/scout/tools.md), and includes
[reproducible calculations](docs/scout/checks.py) for a current loop and a dielectric interface.
[physlib_Electromagnetism](https://github.com/TonyXTYan/physlib_Electromagnetism)
is the companion Lean library for reusable mathematical results. See the
[physics proof guide](docs/physics-checks.md) for the seven models, assumptions,
implementation checks and measured errors.

See the [open questions](.ai/memory/project_open-questions.md) and [contributor notes](AGENTS.md).
Released under the [MIT licence](LICENSE).

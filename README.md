# EMKit

EMKit calculates electric and magnetic fields and the waves they make, from
Gauss’s law to light in crystals, layers and patterned materials. It also
simulates antennas and circuit boards, radar echoes and magnetic resonance.

The JavaScript library runs in a browser or Node without a build or
third-party packages.

## Find your way around

| Goal | Start here |
| --- | --- |
| Run an experiment | [Complex waves](#explore-complex-waves) · [Guided waves](#send-waves-down-a-guide) · [NMR and spin echo](#play-nmr-detective) · [Antennas, PCBs and radar](#design-antennas-and-explore-radar) |
| Use the library | [Run a calculation](#try-the-calculations) · [Worked examples](docs/worked-examples.md) · [Field and wave API](js/README.md) |
| Pick a solver | [Model guide](#choose-a-calculation) · [Units, phases and assumptions](docs/conventions.md) |
| Check a result | [Physics proofs and numerical checks](docs/physics-checks.md) · [Reference data](tests/reference/) |
| Work on EMKit | [Repository layout and checks](#working-on-emkit) · [Documentation sources](docs/provenance.md#documentation-sources) |

[EMKit documentation](https://tonyxtyan.github.io/EMKit/docs/) · [Browse the labs](https://tonyxtyan.github.io/EMKit/)

## Explore complex waves

Run `npm run labs`, serve `dist/` over HTTP and open one of the paths below.
The [shared engine and verification guide](docs/waves.md) explains how to
check the numerical models against exact solutions and Lean proofs.

| Experiment | Lab path | Try this |
| --- | --- | --- |
| [Negative-index slab](docs/slab.md) | [`lab/slab/`](https://tonyxtyan.github.io/EMKit/lab/slab/) | Move a source through the focal range of a flat lens. Compare how loss changes transmitted power and resolution. |
| [Programmable metasurface](docs/metasurface.md) | [`lab/metasurface/`](https://tonyxtyan.github.io/EMKit/lab/metasurface/) | Paint tile phases, drag a focus and switch from a phase mask to a coupled impedance boundary. |
| [Nonlinear crystal](docs/poling.md) | [`lab/poling/`](https://tonyxtyan.github.io/EMKit/lab/poling/) | Reverse domains in a poled crystal and track both colours as they exchange energy and separate in time. |

## Send waves down a guide

In [Microwave waveguide](https://tonyxtyan.github.io/EMKit/lab/waveguide/), drag the walls
and the frequency of a metal pipe until the wave stops getting through, or
send a burst and watch its crests overtake it. In
[Optical fibre](https://tonyxtyan.github.io/EMKit/lab/fibre/), shape a beam, send it into the
end of a glass fibre, clean or dirty, and turn the light in it round in 3D. In
[Pulse in a fibre](https://tonyxtyan.github.io/EMKit/lab/pulse/), send a short flash down the
same fibre and set its power so that it holds itself together. The
[guide](docs/guided-waves.md) has the formulas and how they were checked.

## Play NMR detective

[Identify a substance](https://tonyxtyan.github.io/EMKit/) from its simulated ¹H spectrum.
Pick from 50 [teaching samples](docs/samples.md) or
[try a hidden mixture](https://tonyxtyan.github.io/EMKit/lab/nmr/?mode=ratio&seed=5).
Select a peak after guessing to find its source on the molecule. In
[Spin echo](https://tonyxtyan.github.io/EMKit/lab/spin-echo/), fire a second
pulse and watch the signal return. The [lab guide](docs/labs.md) covers
controls, classroom links and embedding.

## Design antennas and explore radar

[Arrange an antenna array](https://tonyxtyan.github.io/EMKit/lab/antenna/) or
[browse eight PCB designs](https://tonyxtyan.github.io/EMKit/lab/antenna/#pcb).
Steer the beam towards a [moving target](https://tonyxtyan.github.io/EMKit/lab/radar/),
[draw an outline](https://tonyxtyan.github.io/EMKit/lab/shape/) or
[inspect a 3D airliner](https://tonyxtyan.github.io/EMKit/lab/solid/).
The [radio guide](labs/radio/README.md) explains how the return depends on direction.

In the [full-wave PCB sandbox](https://tonyxtyan.github.io/EMKit/lab/pcb/),
draw copper or [import KiCad or Gerber layers](docs/pcb-import.md).
Compare the [local field and radiation pattern](docs/pcb.md#far-field)
with the [port and frequency sweep](docs/board-port.md).

## Try the calculations

From the repository root with Node 22 or later, run `npm run example`.
The [beam example](examples/beam-stress.mjs) checks that a quarter-wave
plate and horizontal analyser transmit half the incident energy flux.
Here is the polarisation calculation alone.

```js
import { polarisation as P } from "./js/emkit.js";

const beam = P.light("linear", 45);
console.log(P.share(beam, [{ angle: 0, delay: 90 }, { angle: 0 }])); // 0.5
```

Run `npm run examples` for the full [worked examples](docs/worked-examples.md),
from six-face flux to inverse design. For a longer comparison of patterned
conductors, run `node examples/volume.mjs --cells`.

## Choose a calculation

| Topic | Guides |
| --- | --- |
| Fields and sources | [Electrostatics and induction](docs/fields.md) · [Gauss's law](js/README.md#a-six-face-check) · [Magnetostatics, layers and modes](js/README.md#field-solvers) · [Maxwell stress](docs/maxwell.md) |
| Optics | [Cavities, interferometers and laser dynamics](docs/optical-bench.md) · [Polarisation](docs/polarisation.md) · [Crystals](docs/crystals.md) · [Complex waves](js/README.md#complex-waves) |
| Material response | [Nonlinear optics and magnetism](js/README.md#nonlinear-models) · [Metamaterials and periodic waves](js/README.md#metamaterials) |
| Three-dimensional fields | [Geometry and time evolution](js/README.md#three-dimensional-fields) · [Scattering](js/docs/ports.md) · [Radiation](js/docs/nearFar.md) · [Inverse design](js/docs/inverse.md) |
| Magnetic resonance | [Proton spectra](docs/spectrum.md) · [Spin echo](docs/nmr.md) |

## Working on EMKit

Run `npm run check` for the Node tests and examples. No sibling checkout is
required. Use the following checks when working on a specific part of the project.

The short film at the top of the front page is a stand-in, recorded from the metasurface lab, until EMKit has a film of its own. To change it,
replace `intro.mp4` and `intro.webp`, and the words for it in `FILM` in [labs/tools/front.mjs](labs/tools/front.mjs).

That film and the pictures of the labs are on the branch [`assets-only`](https://github.com/TonyXTYan/EMKit/tree/assets-only),
which has a root of its own, so that `main` stays small: the film in `pictures/`, and the labs in `thumbs/`, each with a clip and a still of it.
[`assets-only.lock`](assets-only.lock) holds the id of one commit there, and the build takes the files of that commit, fetching it once where this
clone hasn't it. [labs/tools/thumbs.mjs](labs/tools/thumbs.mjs) records them from the labs' own code, without a browser, and says at its top what it
needs. The clips of the antenna, radar and slab labs are older than it. To change a picture:

```sh
git fetch origin assets-only
git worktree add -B assets-only ../emkit-assets origin/assets-only
node labs/tools/thumbs.mjs --with /tmp/thumbs ../emkit-assets/thumbs pcb
git -C ../emkit-assets add thumbs && git -C ../emkit-assets commit -m "A new picture of the PCB lab"
git -C ../emkit-assets push origin assets-only
git -C ../emkit-assets rev-parse HEAD > assets-only.lock
```

Then commit the lock. Only ever add commits to `assets-only`: older versions of the site still need theirs.

What EMKit says about itself is in [`kit.json`](kit.json): its words, its numbers, and the title, area, level, tags and related labs of each lab.
Its front page is made from that, and so is the [page of all kits](https://tonyxtyan.github.io/PhysicsKits/), which takes it from `main`
once a night, or at once with **Run workflow** under Actions, Pages, in [PhysicsKits](https://github.com/TonyXTYan/PhysicsKits).
A new lab needs its entry there, and its picture for both pages in `thumbs/` on `assets-only`: `LAB.webp` and `LAB.mp4`, or `LAB-dark` and
`LAB-light` of each if it looks different in the two, 8 by 5. A lab with one picture for both also needs its name in `ONE` in
[labs/tools/front.mjs](labs/tools/front.mjs).

| Source | How to check it |
| --- | --- |
| [Calculations](js/) and [tests](tests/) | `npm test` runs the library and lab tests, including both shipped Wasm modules. |
| [Experiments](labs/) | `npm run labs` builds `dist/`. Open `dist/index.html` offline for NMR or serve `dist/` over HTTP for all labs. |
| [Guides](docs/) and [solver notes](js/docs/) | `npm run check:pages` builds the full site with Pandoc 3 and checks links, equations and embeds. Serve `dist/` and open `/docs/`. |
| [Rust crates](rust/) | [Set up Rust 1.85.1](docs/wasm.md#rebuild-and-check), then run `node rust/build.mjs --check` to reproduce both binaries. See [3D acceleration](js/docs/volumeKernels.md) for WebGPU. |
| [Algorithm proofs](lean/EMKitChecks.lean) | In `lean/` run `lake build` and `lake env lean CheckAxioms.lean`. The [Yee convergence proof](lean/convergence/EMKitConvergence.lean) needs Mathlib and is built on its own in `lean/convergence/`. Reusable physics proofs live in [physlib_Electromagnetism](https://github.com/TonyXTYan/physlib_Electromagnetism). |
| [Independent references](oracle/) | See the [radio checks](docs/radio-verification.md) and [sibling comparisons](docs/provenance.md#reproduction) for optional tools and pinned revisions. |

## Background

The [survey](docs/scout/README.md) compares existing simulators and teaching
tools. The [source notes](docs/provenance.md) trace the original optical
models to [QMKit](https://github.com/TonyXTYan/QMKit) and the relativistic
field calculations to [GRKit](https://github.com/TonyXTYan/GRKit).

[Open questions](.ai/memory/project_open-questions.md) · [Contributor notes](AGENTS.md) · [MIT licence](LICENSE)

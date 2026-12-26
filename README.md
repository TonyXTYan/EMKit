# EMKit

Electromagnetism for teaching and simulation. EMKit brings classical optics from
[QMKit](https://github.com/TonyXTYan/QMKit) and electromagnetic fields from
[GRKit](https://github.com/TonyXTYan/GRKit) into three JavaScript modules.
They run in a browser or Node without a build or third-party packages.

## Try it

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

## Choose a calculation

| Module | What it computes | Conventions to check |
| --- | --- | --- |
| [Polarisation](docs/polarisation.md) | Jones fields, mixed Stokes beams, filters, splitters and retarders | Angles and phase delays in **degrees**, transmissions in power |
| [Crystals](docs/crystals.md) | Dispersion, walk-off, phase matching and second-harmonic power in BBO, KDP, KTP and MgO:LiNbO₃ | **Radians**, µm, fs and °C. Check the fit range with `modelDomain`. |
| [Maxwell](docs/maxwell.md) | F = dA, stress–energy in a supplied metric, Kerr–Newman fields and the spherical limit | Signature −+++, G = c = 1, covariant components, θ in **radians** |

These are point and beam calculations. The crystal fits and focused-beam estimates carry
no specimen calibration. Read the [source and comparison notes](docs/provenance.md)
for the sibling revisions, numerical checks and how to rerun them.

## Background

The [survey](docs/scout/README.md) maps [sibling work](docs/scout/siblings.md),
compares [simulators and teaching tools](docs/scout/tools.md), and includes
[reproducible calculations](docs/scout/checks.py) for a current loop and a dielectric interface.
[physlib_Electromagnetism](https://github.com/TonyXTYan/physlib_Electromagnetism)
is the companion Lean library for reusable mathematical results.

See the [open questions](.ai/memory/project_open-questions.md) and [contributor notes](AGENTS.md).
Released under the [MIT licence](LICENSE).

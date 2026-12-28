# Sources and reproducible comparisons

The implementations are local ES modules. EMKit can run independently of both source
kits. The adapted code, tests and data retain Tony Yan's 2026 copyright under the
[MIT licence](../LICENSE). The original [QMKit licence][qm-licence] and
[GRKit licence][gr-licence] are at the revisions used here.

## Lab interface from [QMKit at adba4ab](https://github.com/TonyXTYan/QMKit/tree/adba4ab1d2e9a4741fa63ff2a57715703d11b267)

The [labs](labs.md) use QMKit's palettes, controls, canvas and SVG
drawing, playback and export tools. The game, molecular diagrams, signals and
physics are local to EMKit. The [manifest](../labs/qmkit.json) lists 23 files
from QMKit, including nine with code adaptations and one with a trailing blank
line removed. The [import script](../labs/tools/from_qmkit.mjs)
records the changes. These keep the JavaScript lab usable offline and remove
dependencies on the quantum library, workers and volume rendering. The
[offline bundler](../labs/tools/bundle.mjs) separately adapts QMKit's
`tools/bundle.mjs` at the same revision.

Run `node labs/tools/from_qmkit.mjs --sums` to check the local copies.
With a sibling checkout containing the pinned commit, run
`node labs/tools/from_qmkit.mjs ../QMKit --check` to reproduce the comparison.
Omitting `--check` regenerates the copies and their manifest.

## Shared page integration

The [V23 checkpoint](https://github.com/TonyXTYan/TonyXTYan.github.io/commit/ff3bccd72e7ffce567e19ac1de516c7258a7923f)
records the lab prototype used for this integration. EMKit keeps the QMKit
revision above and [pins the radio assets](../labs/radio/labs-shared.lock)
separately. No build step fetches code from the prototype.

- [`manifest(demos)`](../labs/integration.js) combines native parameters with
  EMKit’s explicit roles, placement, units, physics levels, related routes and
  [evidence identifiers](shared-evidence.md). The build writes these local
  records to `dist/labs.json`. Levels refer to the physics, independently
  of game difficulty. Both the levels and the IDs are provisional.
- [The page](../labs/workbench.js) places each live control once. For example,
  `mhz` belongs to Simulation even though the native `look` flag lets it change
  without redealing the samples. The receiver projection belongs to View.
  The specialised game choices and pulse timing stay next to the picture.
- [The settings adapter](../labs/sharing.js) reads old query names and prefixed
  parameters. Invalid manual edits fail before changing the run. Existing
  links keep any settings the lab can still read. The [export code](../labs/export.js)
  keeps route handling separate from the model. TeXCast remains specific to QMKit.
- When the shared runtime is ready, compare the generated catalogue with its
  schema, map the page controls and rerun the same settings, stills, readings
  and embed checks before changing the pin. EMKit retains its own simulation,
  spectrum, molecule diagrams, pulse controls and scoring.

## From QMKit at [f33b0c1][qm]

- [Polarisation](polarisation.md) adapts the classical part of
  [polarisers.js][polarisers] and the [analyser checks][analyser].
  [QMKit's Lean proofs][lean] relate the field and Stokes formulas over the reals.
  EMKit adds a direct Jones-to-Stokes conversion and avoids subtracting nearly equal
  powers at extinction. Propagate a known complex field with `through` to keep phase.
  Photon sampling and the interactive bench stay in QMKit.
- [Crystals](crystals.md) adapts [crystals.js][crystals], [crystal tests][crystal-tests],
  [laser tests][laser-tests] and the classical rows of [the reference data][data].
  These cover material fits, wave surfaces, three-wave phase matching and power conversion.
  Pair creation, spectra, entanglement and detection statistics stay in QMKit.
- EMKit uses the principal indices directly for axial KTP wave numbers and chooses the
  grating order at the **requested frequencies**. QMKit's `Cut.mismatch` chooses the
  order at equal signal and idler frequencies. In type-II KTP at 25 °C, pump 0.5 µm,
  signal 1.5 µm and idler 0.75 µm, the required sign is −1. Assuming equal frequencies
  gives +1 and leaves about −0.361 rad/µm mismatch for a 34.803 µm period. The
  [regression test](../tests/crystals.test.mjs) checks the result against the principal
  indices. EMKit also bounds integration work and retains the accumulated phase in
  the weak-focusing limit.

## From GRKit at [0a15a86][gr]

[Maxwell](maxwell.md) follows the [Kerr–Newman geometry][geometry] and
[electrovacuum calculation][electrovac]. The JavaScript code differentiates the
four-potential analytically, and exposes the exterior derivative and stress calculation
separately for other fields and metrics. The [Rust reference](../oracle/grkit/README.md)
uses GRKit dual numbers to obtain the field and computes curvature from the geometry.
The test compares 8πT with that independent Ricci tensor. The spacetime integrator and
renderer stay in GRKit.

## Documentation sources

Edit each guide in one place. The [native builder](../labs/tools/docs.mjs)
orders the public groups, records experiment links and maps source paths
to routes. Lab and concept chapters live in `docs/`, the radio
guide in [its README](../labs/radio/README.md) and numerical guides under
[the field API](../js/README.md). Relative links between these sources
become local guide links. Solver routes use a `solver-` prefix so that
a calculation and a lab can have different chapters.

Run from the repository root with Node 22 or later and Pandoc 3.

```sh
npm run check:pages
```

The build writes the navigation and `dist/docs/sources.json` from the
same groups. The index records each article's source, route, heading
anchors, SHA-256 of the exact Markdown bytes and optional lab link.
GitHub Actions supplies the commit SHA for the source links. Local builds
without that information report a null revision and link to the default
branch. A digest identifies content. It conveys no physical verification.

Preserve old filenames and anchors when revising a guide. Use LaTeX
math delimiters for new equations and fenced code for runnable examples.
Keep mathematical hypotheses alongside claims and link to the exact Lean
revision when referencing a companion result. The [shared documentation
contract](https://github.com/TonyXTYan/TonyXTYan.github.io/blob/35975385c1c12a4c01c2fc4638b1da0c60c6327b/DOCUMENTATION.md)
describes the cross-kit reading structure. EMKit retains its own builder,
MathML, on-demand experiments and Pages deployment.

## Reproduction

`npm test` uses local fixtures and independent calculations. `npm run example` checks
the connection between polarisation, crystals and Maxwell stress. For the optional comparisons, pass a QMKit
repository containing the pinned commit and a clean GRKit checkout at its pinned
commit with the SRKit submodule initialised.

```sh
node oracle/qmkit.mjs ../QMKit
python3 oracle/grkit/generate.py ../GRKit --check
```

The [QMKit comparison](../oracle/qmkit.mjs) reads and executes its two original modules
from the pinned Git objects. The 667 shared values include mixed and pure optical
trains, propagation, phase matching and second-harmonic power. On Node 24.22.3
the maximum |EMKit − QMKit| / max(1, |QMKit|) was 3.83 × 10⁻¹⁴ rounded up,
against a tolerance of 2 × 10⁻¹². This measures agreement on common cases.
The independent checks and their tolerances are in the three module guides.

The GRKit command rebuilds the [eight reference events](../tests/reference/grkit.json)
in a temporary directory and compares the bytes. See the [generator notes](../oracle/grkit/README.md)
for toolchain details. To update a port, review changes in the source equations, units
and tests, then update the pinned links, comparison scripts and any affected fixtures
together. Record any intentional differences here.

[qm]: https://github.com/TonyXTYan/QMKit/tree/f33b0c1b81ca7e1accac5d2112fbfa56886a59ac
[qm-licence]: https://github.com/TonyXTYan/QMKit/blob/f33b0c1b81ca7e1accac5d2112fbfa56886a59ac/LICENSE
[polarisers]: https://github.com/TonyXTYan/QMKit/blob/f33b0c1b81ca7e1accac5d2112fbfa56886a59ac/demos/parts/polarisers.js
[analyser]: https://github.com/TonyXTYan/QMKit/blob/f33b0c1b81ca7e1accac5d2112fbfa56886a59ac/tests/js/demos/polarisers.test.mjs
[lean]: https://github.com/TonyXTYan/QMKit/blob/f33b0c1b81ca7e1accac5d2112fbfa56886a59ac/lean/QMKitChecks/Polarisers.lean
[crystals]: https://github.com/TonyXTYan/QMKit/blob/f33b0c1b81ca7e1accac5d2112fbfa56886a59ac/js/crystals.js
[crystal-tests]: https://github.com/TonyXTYan/QMKit/blob/f33b0c1b81ca7e1accac5d2112fbfa56886a59ac/tests/js/crystals.test.mjs
[laser-tests]: https://github.com/TonyXTYan/QMKit/blob/f33b0c1b81ca7e1accac5d2112fbfa56886a59ac/tests/js/demos/laser-doubling.test.mjs
[data]: https://github.com/TonyXTYan/QMKit/blob/f33b0c1b81ca7e1accac5d2112fbfa56886a59ac/tests/reference/crystals.json
[gr]: https://github.com/TonyXTYan/GRKit/tree/0a15a86d0ecf77301ef9a296c563d43b3a299236
[gr-licence]: https://github.com/TonyXTYan/GRKit/blob/0a15a86d0ecf77301ef9a296c563d43b3a299236/LICENSE
[geometry]: https://github.com/TonyXTYan/GRKit/blob/0a15a86d0ecf77301ef9a296c563d43b3a299236/crates/grkit-metric/src/kerr_newman.rs
[electrovac]: https://github.com/TonyXTYan/GRKit/blob/0a15a86d0ecf77301ef9a296c563d43b3a299236/crates/grkit-metric/tests/metric_algebra.rs#L164-L254


## Hosted presentation package

The hosted page builder uses the public [presentation-core lock](../labs-shared.lock) and verifies the vendored manifest and all nineteen byte-identical generic source files before generating the catalogue. Local adapters and native EMKit catalogue metadata are separate from this package. The wave workbenches use an isolated presentation adapter over the same native EMKit calculation modules; the adjacent original paths and embedded pages use the existing workbench. The portable NMR builder remains independent.

The four source excerpts refer to the immutable EMKit revision `8bab870d70080de9ea2fb27e123c3f4cf722bed5`, whose original code and model limits are recorded in the [local evidence metadata](../labs/site/evidence.json). The slab and poling poster SVGs were rendered from that native revision and their hashes are included in the generated `showcase-evidence.json`. NMR and Spin echo stills and Spin echo frames are rebuilt from the native headless rendering API. Specialised pages without a reviewed screenshot are truthfully labelled rather than illustrated with invented output. Font files retain their licence notices in the vendored font directories.

The docs builder still derives scientific content and MathML from local Markdown; the generated `agent-index.json` binds the actual generated human route and Markdown SHA-256 to the source manifest. Reading controls, search and navigation are presentation, not proof or additional model validation.

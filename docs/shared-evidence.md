# NMR graphics and evidence

This inventory follows the provisional shared graphics and claims proposals.
EMKit owns the models, interactions and tests. Its [current interface](provenance.md)
uses the [QMKit source manifest](../labs/qmkit.json). The identifiers below
are proposed keys for a future shared catalogue.

## Claims and checks

Both labs use JavaScript with binary64 arithmetic. Run `npm test` from the
repository root. The guides give domains, tolerances and observed errors.
Test links in the table use exact name fragments for `--test-name-pattern`.
The [spin-echo proof and checks](physics-checks.md#spin-echo) cover
ideal refocusing with static detuning and instantaneous pulses. Chemical
assignments, the frequency constant and the packet illustrations depend
on separate data and numerical checks.

| Claim ID | Implementation and scope | Independent evidence |
| --- | --- | --- |
| `emkit/nmr/multiplets` | [`lines` and `spectrum`](../js/spectrum.js) give binomial splitting for 0–6 equivalent neighbours under weak coupling. J stays fixed in Hz. | Enumerate [neighbour orientations](../tests/spectrum.test.mjs) and compare with the [Fourier transform of the free decay](../tests/spectrum.test.mjs). The [21 comparisons](spectrum.md#independent-checks) differ by at most 5.70 × 10⁻¹⁴ in normalised units. |
| `emkit/nmr/mixtures` | [`spectrum`](../js/spectrum.js) adds areas weighted by molar parts, assuming equal response and unchanged shifts, widths and couplings. | [Integer counts and weighted sums](spectrum.md#mixture-checks) cover [every pair and proportion](../tests/mixture-spectra.test.mjs). All 11,025 ideal line lists are distinct at each of 200, 400 and 600 MHz. Finite resolution can hide differences. |
| `emkit/nmr/assignments` | [`samples`](../labs/parts/samples.js) and [`structure`](../labs/parts/structures.js) assign protons to 94 groups in 50 teaching examples. | Check that [every proton is assigned once](../tests/samples.test.mjs) and [each assignment marks the right sites](../tests/structures.test.mjs). The [shift windows](samples.md#checks) test plausibility only. The rounded values lack specimen calibration. |
| `emkit/spin-echo/larmor` | [`larmorMHz`](../js/nmr.js) scales the free proton frequency with field strength. The lab uses 3 T. | Converting the [free proton frequency](../tests/nmr.test.mjs) back to angular units agrees with [CODATA](nmr.md#numerical-checks) within 0.01 rad s⁻¹ T⁻¹. |
| `emkit/spin-echo/refocusing` | [`sample`](../js/nmr.js) gives transverse magnitude sin α exp(−2τ/T₂) at 2τ for instantaneous pulses and static Gaussian offsets. The maximum may occur earlier. | Check [ideal refocusing](physics-checks.md#spin-echo) and compare the [ensemble against direct frequency quadrature](../tests/nmr.test.mjs) with separate packet rotations. The [36 comparisons](nmr.md#numerical-checks) differ by at most 2.56 × 10⁻¹⁵ of equilibrium magnetisation. |
| `emkit/spin-echo/packets` | [`spins`](../js/nmr.js) samples equal-probability Gaussian bins for illustration. The receiver uses the continuous mean. | Compare [illustrative packets](../tests/nmr.test.mjs) with Python’s `NormalDist.inv_cdf` at the outer quantiles for 1, 2 and 1,024 packets. The [drawing](nmr.md#model-and-conventions) can show accidental alignments. |

## What the pictures encode

**[NMR detective](../labs/nmr.js)** advances by actions at time zero. Preserve
the seed and ordered actions when replaying a round. On the [stage](../labs/parts/spectrum.js),
chemical shift decreases to the right towards 0 ppm. Intensity rises upwards
from the baseline. The integral accumulates from high to low shift.
Isolating a component retains the mixture scale. The
close-up rescales its own axes, so compare areas using the inspector. Keep
separate [label and peak hit tests](../tests/spectrum-labels.test.mjs) for
coincident groups. The molecular drawings show connectivity, with no length scale.

**[Spin echo](../labs/spin-echo.js)** shares one 0–400 ms clock between
[`stage` and `chart`](../labs/parts/spins.js). In right-handed rotating axes,
the field points along +z and positive offsets turn +x towards −y.
[`Globe.put`](../labs/kit/globe.js) projects orthographically from the sphere
centre, with screen y down and one radius per unit of magnetisation. Far
packets draw first. Read magnitudes from the numbers, since projection
foreshortens the arrow. Time increases rightwards. The solid trace is Mₓ
or Mᵧ and the dashed envelope is the transverse magnitude. With no pulse
at τ, the echo reading is `null`. A 0° excitation gives zero signal.

## Integration checks still needed

- Preserve [routes, embeds and offline pages](labs.md#use-in-a-class-or-on-another-page)
  and the [live and still API](../labs/index.js). Compare both themes and
  the same seeded actions or times before accepting changed readings or pictures.
- Keep the calls to `spectrum` in EMKit’s adapter. Shared drawing helpers
  should receive sampled values and the plot transform. The molecule and
  magnifier SVGs use page CSS for chemical labels and selection. Assign
  separate colour roles and resolve them for standalone export.
- Check repeated SVG IDs across mounts, keyboard and touch input, high
  contrast, resized views, slides and physical devices separately from the
  [headless tests](../tests/nmr-lab.test.mjs).
- Once the shared schema is stable, validate these IDs, test selectors and
  anchors in `docs/claims.json`. Record build provenance and pin any external
  theorem metadata before exposing proof links.

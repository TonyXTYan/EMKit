# Magnetic hysteresis, losses and harmonics

[hysteresis.js](../hysteresis.js) models a stationary scalar material
with a finite Preisach distribution. H is the **internal** magnetic field
along one fixed axis. Positive M points along the same axis. Both are in
A/m and B = μ₀(H + M) is in tesla, with μ₀ = 1/(8.8541878128 × 10⁻¹² × 299792458²)
in H/m. Samples specify a piecewise monotone field history. Include every
reversal, since omitting an extremum can change future magnetisation.

## Trace a minor loop and measure a saturated cycle

```js
import { createHysteresis, gaussianRelays } from "./js/hysteresis.js";
const relays = gaussianRelays({
  ms: 1e5, coercivity: 60, coercivitySpread: 10, biasSpread: 5
});
const model = createHysteresis({ relays, initialField: -180 });
model.trace([70]);
const before = model.snapshot();
const minor = model.trace([-50, 70]);
console.log(before.upFraction, model.snapshot().upFraction, minor.loss);
const loop = model.cycle({ amplitude: 180 });
console.log(loop.loss, loop.spectrum.peaks[2]);
```

The two fractions agree on returning to 70 A/m. The saturated cycle
dissipates about 30.16 J/m³. The last pair gives the real and imaginary
parts of the third harmonic of M in A/m.

## Domain populations

Each relay has thresholds `down` < `up` and a positive `weight` w, all in
A/m. Its sign s becomes +1 at H ≥ up and −1 at H ≤ down. Between thresholds
the sign retains its previous value. A nonempty array of relays sets the
irreversible population. Add an optional `reversible: { ms, scale }` branch
with ms ≥ 0 and scale > 0 in A/m. Then

> M = Σ w s + ms tanh(H/scale).

`model.saturation` is Σ w + ms. The default `initialField` is zero and
the default state follows increasing H from negative saturation.
An optional `initialState` supplies one sign ±1 per relay. The constructor
checks compatibility at the initial field. It cannot establish whether
a shared earlier field history produced the signs.

`snapshot()` returns H, M, B, `stored`, a copy of the sign array `state`,
the number `upCount` of positive signs and their share `upFraction` of
the total irreversible weight. `trace(samples)` advances the model along
a nonempty Array or Float64Array of H values. It returns arrays `H`, `M`,
`B` and heat `lost` per interval starting at the previous field. Its
scalars `initialEnergy`, `stored`, `loss` and `work` are in J/m³.

`gaussianRelays` constructs a product Gaussian over positive coercivity
r = (up − down)/2 and bias b = (up + down)/2. Parameters `coercivity`
and `bias` (default zero) centre the two distributions before truncation.
Supply positive `coercivitySpread` and `biasSpread` as standard deviations
in A/m. The midpoint grid extends three standard deviations on either
side, clipped to positive r. The integer `samples` from 1 to 1024
(default 15) sets the resolution on **each** axis. The resulting weights
sum to the requested irreversible saturation `ms`.

## Work and heat

At an up switch the work ∫ H dB is 2μ₀ w up. At a down switch it is
−2μ₀ w down. Splitting the threshold into bias and coercivity assigns
each relay storage μ₀ w (|b| + b s) and a positive loss 2μ₀ w r per switch.
This evaluates crossings at their actual thresholds even on coarse
monotone segments. A full rectangular loop dissipates 4μ₀ w r.
Adding field and reversible storage gives, for x = H/scale,

> stored/μ₀ = H²/2 + Σ w (|b| + b s) + ms scale [x tanh x − log cosh x]
>
> work = stored − initialEnergy + loss.

Differentiation of the last storage term gives H times the reversible
magnetisation increment. A cycle returning to the original field **and**
signs therefore has work equal to heat. The model is rate independent.
It excludes demagnetising corrections, eddy currents, domain wall
geometry and finite switching times. The example uses illustrative
parameters. A measured material requires a fitted distribution.

## Periodic excitation

`cycle({ amplitude, bias = 0, samples = 1024, order = 9 })` drives
H = bias − amplitude cos θ with positive amplitude in A/m. It first
visits the minimum, maximum and minimum, excluding that conditioning
excursion from the returned measurements. Relays beyond both extrema
can retain earlier memory. A successful run ends at the minimum.
The returned trace includes the repeated endpoint, giving samples + 1
values. Its `spectrum` uses the first samples values of M.

`harmonics(values, order)` expects one uniformly sampled cycle without a
repeated endpoint. Use a power-of-two sample count and integer orders
from 1 to strictly below Nyquist. The result gives the mean `dc` and
peak phasors `peaks[k-1]` as [real, imaginary] pairs for
Re[Xₖ exp(+i k θ)]. The DFT uses the negative exponent and multiplies
positive bins by 2/N. Relay jumps generate harmonics beyond the grid.
Increase the sample count to check aliasing and switching phase error.

The low-level `relaySweep(down, up, weights, state, fields)` accepts five
disjoint nonempty Float64Arrays. The first four have equal length.
It updates the signs in `state` and returns interleaved irreversible
magnetisation and loss divided by μ₀ for each field. For Wasm acceleration
pass `relaySweep: kernels.relaySweep` from [createKernels](../kernels.js)
to the constructor. Invalid or non-finite samples raise errors. Failed
traces and cycles leave model memory intact. An interval without a
switch gives exactly zero loss.

## Reproducible checks

Run [the tests](../../tests/hysteresis.test.mjs) with
`node --test tests/hysteresis.test.mjs`. The observations use Node 24.22.3
binary64 arithmetic.

- The 225-relay example has symmetric weights and reaches saturation in
  both directions. Its loss agrees with 4μ₀ × 10⁵ × 60 within relative
  error 6.67 × 10⁻¹⁶. The largest even harmonic through order nine
  divided by saturation is below 1.18 × 10⁻¹⁸. Both tolerances are 10⁻¹³.
- For a single relay with thresholds ±35 A/m, weight 1200 A/m and
  H = −100 cos θ A/m, the waveform is −w sign(cos(θ−δ)) with
  δ = asin(0.35). Integrating its two plateaux gives odd harmonics
  Xₖ/w = −4 (−1)^((k−1)/2) exp(−i k δ)/(π k). At N = 8192 samples
  the largest scaled complex error through order 15 was below
  2.93 × 10⁻⁴ (limit 8/N). Even terms vanished (limit 10⁻¹³).
- Midpoint integration of H dB over 32768 intervals from 0 to 100 A/m
  for reversible ms = 5000 A/m and scale = 25 A/m gave relative work
  error below 8.59 × 10⁻¹⁰ (limit 2 × 10⁻⁹). Separate tests follow a
  three-relay minor loop and compare open-path work against its exact
  threshold sum to 10⁻¹⁸ J/m³.

[Lean checks](../../lean/EMKitChecks/Hysteresis.lean) establish exact
weighted population, switching loss and half-cycle identities. They
do not bound sampling error or assess a particular material fit.

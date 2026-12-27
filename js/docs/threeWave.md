# Sum and difference frequencies, amplification and oscillation

[threeWave.js](../threeWave.js) evolves all three complex fields through a
lossless crystal. To generate the sum frequency, launch A and B. To
amplify A and generate the difference frequency B, launch A with a strong
sum-frequency pump C. Seeding B as well makes the transfer sensitive to
the relative phase. An oscillator returns part of A to the crystal.

## Crossing the oscillator threshold

Run this ES module from the repository root. The illustrative coupling
and length give a threshold of 1.94122 W. With the same 1 µW seed the
returned signal falls below 10⁻¹⁵ W after 250 passes at 75% of threshold.
At 125% the returned signal reaches about 1.068 W and the emitted signal
about 0.601 W.

```js
import {opo, opoThreshold} from '@tonyxtyan/emkit/threeWave'

const ring = {
  frequencies: [90e12, 110e12, 200e12],
  length: 1, coupling: 1, feedback: 0.64, phase: 0.3,
  seed: [0.001, 0], roundTrips: 250, steps: 64
}
const threshold = opoThreshold(ring)
for (const ratio of [0.75, 1.25]) {
  const pump = [Math.sqrt(ratio * threshold), 0]
  const run = opo({...ring, pump})
  const {signalPower, outputPower} = run.trips.at(-1)
  console.log({threshold, ratio, signalPower, outputPower, balance: run.maxError})
}
```

## From a crystal to a propagation step

Use continuous waves propagating along +z in the crystal frame, with
carrier exp(i(kz − ωt)). The envelope A has power |A|² in W. Use positive
`frequencies` [fA, fB, fC] in Hz with fA + fB = fC. The two lower modes
are distinguishable, for example by polarisation at equal frequencies.
Use [poling.js](../poling.js) for a single fundamental and its harmonic.

`coupling({frequencies, indices, dEff, area})` assumes a common uniform
beam area in m², three positive phase indices [nA, nB, nC] and the
signed contracted quadratic coefficient in m/V. With peak electric
phasors E, the conversion to power uses |A|² = ε₀ c nA area |EA|² / 2.
Inserting this normalisation in the sum-wave envelope equation with
source i ωC dEff EA EB / (nC c) gives the real coupling

```text
κ = (2π fC / c) dEff √(2 / (ε₀ c area nA nB nC))     in 1/(m √W).
```

Supply κ directly as `coupling`. Compute `mismatch` = Δk = kC − kA − kB
in rad/m, with kⱼ = 2π nⱼ fⱼ / c for these plane waves. The default is
zero. Set `domains` to a string of ASCII + and - signs, one per equal
length domain. The default is '+'. Use the bare mismatch, since each
sign reversal is already applied. With w = fA/fC and σ the local sign,

```text
g(z) = σ κ exp(−i Δk z)
A′ = i w conj(g B) C
B′ = i (1−w) conj(g A) C
C′ = i g A B .
```

`threeWave({input, frequencies, length, coupling, mismatch, domains, steps, mix})`
takes a positive length in metres and a nonempty Float64Array of independent
rows [Re A, Im A, Re B, Im B, Re C, Im C] in √W. The return includes
a new `output` in the same layout, `powers` in W in channel order,
the actual number of `steps`, and `maxError`. The last quantity is the
maximum absolute final change in total power, PA + w PC or PB + (1−w) PC,
divided by each row's incident power. These Manley–Rowe balances follow
by taking twice the real part of each equation times its conjugate field.
A dark row remains dark and contributes zero.

The positive integer `steps` defaults to 128. With P the largest incident
row power, the solver refines the mesh to keep |κ| √P h ≤ 0.04 and
|Δk| h ≤ 0.2 for step length h. It aligns every domain boundary. Each
step integrates the source phase exactly for fixed midpoint fields,
using p + iq = h g(zmid) sinc(Δk h/2), with sinc(x) = sin(x)/x.

`mix3(state, w, p, q)` updates a batch in place. For input X, initialise
M = X and iterate M ← X + F(M)/2 twelve times, where F is the right
hand side above with g replaced by p + iq. One more evaluation must
change every midpoint quadrature by at most 10⁻¹³ times the largest input
quadrature magnitude in that row. On success write 2M − X. A failed
iteration throws before writing any row. Increase the step count to
resolve it. The optional `mix` callback accepts this signature, including
`createKernels(bytes).mix3` from [kernels.js](../kernels.js).

## Gain and feedback

- `opaGain({frequencies, length, coupling, pumpPower, mismatch, domains})`
  gives signal power gain for an undepleted pump in W and zero incident
  idler. The uniform crystal's linearised signal and conjugate idler
  have propagation exponents ±√x / L after removing the mismatch phase.
  Here b = (κL)² w(1−w) pumpPower and x = b − (Δk L/2)².
  Gain is 1 + b [sinh(√x)/√x]². The bracket becomes 1 at zero
  and sinc(√(−x)) below zero. Zero pump or coupling gives unity gain.
- `opoThreshold({frequencies, length, coupling, feedback})` returns pump W
  at unit round-trip power gain. For partial power feedback 0 < R < 1
  and uniform matched nonzero coupling, R cosh²(√b) = 1 gives
  asinh²(√((1−R)/R)) / ((κL)² w(1−w)). Both analytic helpers reject
  sign changes. The threshold also rejects nonzero mismatch.
- `opo({seed, pump, feedback, phase, roundTrips, ...crystal})` accepts the
  propagation settings above with `input` supplied by the ring. Both
  `seed` and `pump` are ordinary [real, imaginary] pairs in √W. Each
  pass starts with the current signal A, zero B and a fresh C. The
  lossless coupler returns √R exp(i phase) Aout and emits √(1−R) Aout.
  The phase defaults to zero radians. With a fresh idler and no further
  signal injection, this phase rotates the signal without selecting its
  power. Each entry of `trips` contains returned `signal`, `emitted`,
  `idler`, depleted `pump`, returned `signalPower`, emitted `outputPower`
  and `steps`. The result also reports final `signal` and the largest
  per-pass `maxError`. The default is 100 trips.

Invalid rows, unsupported frequencies and unresolved numerical steps
throw. This is a deterministic single-pass or singly resonant model.
A zero seed stays dark even above threshold. It omits vacuum noise,
group delay, diffraction, absorption and cavity mode selection.

## Checks

Run [the tests](../../tests/threeWave.test.mjs) with
`node --test tests/threeWave.test.mjs`. These observations use Node 24.22.3
binary64 calculations. The limits apply to the indicated fixtures.

| Quantity | Observed error below | Test limit |
| --- | ---: | ---: |
| Weak sum power relative to κ² PA PB L² | 1.85 × 10⁻⁸ | 2 × 10⁻⁷ |
| Eight alternating domains, amplitude relative to matched scale against 2/π | 2.46 × 10⁻⁹ | 2 × 10⁻⁷ |
| Matched depleted sech and tanh fields, 1024 steps, √W | 4.29 × 10⁻⁸ | 2 × 10⁻⁷ |
| Complex detuned field, 1024 steps, √W | 1.84 × 10⁻⁸ | 2 × 10⁻⁸ |
| Detuned balance over all meshes | 3.25 × 10⁻¹⁵ | 2 × 10⁻¹² |
| Weak-seed gain at Δk = 0, 2, 5 rad/m, 2048 steps | 7.21 × 10⁻⁸ | 10⁻⁶ |
| First round-trip gain above threshold in the example | 1.36 × 10⁻⁵ | 2 × 10⁻⁵ |

The detuned reference integrates the continuous quadratures at Δk = 2 rad/m
with mpmath 1.3.0 `odefun`, 36 decimal digits, Taylor degree 25 and
tolerance 10⁻²⁸. Each doubling from 128 to 1024 steps reduced the maximum
quadrature error by a factor exceeding 3.99. Balance alone cannot measure
phase error. Check field convergence separately when changing parameters.

The Node tests read the [stored quadratures](../../tests/reference/nonlinear.json).
To verify them independently, install `mpmath==1.3.0` in a Python
environment and run `python3 oracle/nonlinear/generate.py --check` from
the repository root. Omit `--check` to regenerate the file.

[EMKit's Lean checks](../../lean/EMKitChecks/ThreeWave.lean) prove the
exact midpoint balances and ideal coupler identity. PhyslibElectromagnetism
provides derivative balances, matched amplifier solutions and the
small-signal threshold criterion in `Nonlinear.ThreeWave`. Floating-point
roundoff and global numerical error require separate tests.

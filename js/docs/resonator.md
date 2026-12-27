# Driven Kerr ring

[The resonator solver](../resonator.js) finds bistable continuous-wave
solutions, tests each pair of sidebands and evolves a periodic complex
field with the Lugiato–Lefever equation. A branch can be stable to a
uniform perturbation while a spatial pattern grows.

## Find the branches

Run each example as an ES module from the package root. For detuning
δ = 3 and drive F = √5 the intensity equation factors as
(I−1)(I²−5I+5) = 0. The three intensities are approximately 1,
1.382 and 3.618. Only the middle branch grows under a homogeneous
perturbation. Check the individual modes before calling a branch stable
on the ring.

```js
import {branches, sideband} from "./js/resonator.js";

const detuning = 3, drive = Math.sqrt(5), dispersion = 1;
const states = branches({detuning,drive});
console.table(states);
const {intensity} = states.at(-1);
console.table(Array.from({length:6},(_,mode)=>({
  mode, ...sideband({detuning,intensity,dispersion,mode})
})));
```

## Sweep through both folds

Start at zero field with δ = 3 and dispersion D = 28. Hold F² at each of
2, 5, 6 and 5 for 40 decay times, using the previous output as the next
input. The two visits to F² = 5 give different intensities. From below
the system approaches 1, and from above it approaches (5+√5)/2 ≈ 3.618.
The third root (5−√5)/2 is unstable. The large positive dispersion keeps
nonzero modes away from gain on both branches.

The [continuation test](../../tests/nonlinear-kernels.test.mjs) repeats
the sweep with 4,000, 8,000 and 16,000 steps per hold in both backends.
The worst absolute intensity error on the two visits falls by about four
per doubling to less than 1.31 × 10⁻⁵ (limit 2 × 10⁻⁵).

## Seed a comb

For δ = 2, D = 1 and F = √2 the homogeneous upper branch has intensity
2 and real amplitude √2. Its mode-two amplitude growth rate is 1.
Seed both growing quadratures with the same cosine. Change the seed or
duration to follow growth into nonlinear saturation. A uniform initial
condition with a uniform drive can remain exactly uniform even when a
sideband is unstable.

```js
import {evolve} from "./js/resonator.js";

const n = 128;
const im = Float64Array.from({length:n},(_,j)=>.01*Math.cos(4*Math.PI*j/n));
const re = im.map(x=>Math.SQRT2+x);
const out = evolve({re,im},{
  detuning:2,drive:Math.SQRT2,dispersion:1,duration:6,steps:4000,sampleEvery:500
});
console.log(out.combPower);
console.table(out.samples);
console.log(out.spectrum.power.slice(0,9));
```

At time 6 the off-pump power is about 0.35845. The +2, +4 and +6 lines
carry about 0.17143, 0.00746 and 0.000322 respectively. The cosine
selects a half-turn symmetry and also seeds negative modes. Breaking
the symmetry can let odd modes grow. These powers describe a transient
at a specified time. They give no guarantee of a stationary comb.

## Normalisation and stability

Use an envelope in the pump frame with forward optical carrier
exp(i(kz−ωt)) and a periodic angular coordinate θ moving at the group
velocity. Slow time is in amplitude decay times. A freely decaying
field amplitude falls by a factor e in one time unit. Set the nonlinear
phase rate per unit intensity to one. All inputs and outputs are
dimensionless, including detuning δ, real pump amplitude F ≥ 0 and
signed dispersion D. Positive δ represents a red-detuned pump and
positive D is anomalous in this convention.

> ∂ₜ A = −(1+iδ) A + i|A|² A + i D ∂θθ A / 2 + F

`branches({detuning,drive})` returns the resolved homogeneous equilibria
in ascending intensity. Setting the derivatives to zero gives
A = F/[1+i(δ−I)] and I[1+(δ−I)²] = F². The cubic has turning points at
I = (2δ ± √(δ²−3))/3 for δ ≥ √3. The solver partitions [0,F²] at
these points and bisects each sign-changing interval. A turning point
whose residual is within 16 binary64 machine epsilons times F² counts
as a root. Near a fold, unresolved neighbouring roots can coalesce.
The cusp occurs at δ = √3 and F² = 8/(3√3). If both distinct turning
points fall within that tolerance the separation is unresolved and
`branches` throws a `RangeError`. A cubic can have only one double root.

Each state contains `intensity`, quadratures `re` and `im`, the local
slope d(F²)/dI, and `growth` and `stability` for the homogeneous mode.
A negative slope implies homogeneous growth. At a fold the zero slope
signals a marginal mode.

`sideband({detuning,intensity,dispersion,mode})` uses an integer m.
Pass an equilibrium intensity from `branches`. The function evaluates
the linearised coefficients at any nonnegative I. With perturbation
quadratures x and y referred to the phase of the homogeneous solution
and d = δ + Dm²/2, the mode pair ±m satisfies

> x′ = −x + (d−I)y
>
> y′ = −y + (3I−d)x.

The eigenvalues are −1 ± √G with G = (d−I)(3I−d) = I² − (2I−d)².
The returned `growth` is the larger real part, and `frequency` is the
absolute imaginary part in radians per slow-time unit. The field grows
as exp(growth × time) along a growing eigenvector. Small-signal power
has twice that exponent. The returned `stability` is `"unstable"` for
growth, `"stable"` for decay or `"marginal"` when G lies within
32 machine epsilons times max(1,I²,d²) of 1. This classification
concerns a single mode pair and the linearised equation.

## Evolution and diagnostics

`evolve({re,im},options)` expects samples at θⱼ = 2πj/n. Use disjoint
`Float64Array` quadratures of equal power-of-two length from 4 to 2²⁴.
The input stays unchanged. Supply `detuning`, `drive`, `dispersion`,
nonnegative `duration`, positive integer `steps` and optionally an
integer `sampleEvery` ≥ 0. Zero, the default, records the endpoints.
Use the returned quadratures to continue the trajectory, for example
after a small detuning change.

For step h, the solver applies a half-step Kerr rotation
exp(i h |A|²/2), advances the driven dispersive equation exactly and
then applies a second half-step Kerr rotation. In mode m, the linear
multiplier is Hₘ = exp(−h[1+i(δ+Dm²/2)]). The uniform increment after
the inverse FFT is F(1−H₀)/(1+iδ). Evaluating 1−Re H₀ with
`expm1` and a squared half-angle sine retains small increments.
The [fibre solver's kernels](nlse.md#kernels-and-failures) can also
accelerate these steps.

- The final `re` and `im` describe the angular field. The array
  `samples` records `step`, `time`, `meanPower`, `peakPower` and
  `highFraction`, the power fraction at |m| ≥ n/4, zero for a zero field.
- The final `spectrum` contains signed integer `mode`, coherent
  `re`, `im` from the forward FFT divided by n, and per-line `power`.
  Mode zero comes first and Nyquist is −n/2. Total line power equals
  mean intracavity power. `combPower` sums every mode except zero.

This mean-field model assumes a single mode family with quadratic
dispersion, a continuous pump, uniform linear loss and instantaneous
Kerr response. Thermal shifts, avoided crossings, quantum noise,
round-trip maps, coupling to other polarisations and a calibrated
output port require more physics. Check temporal and angular resolution
independently. A small high-frequency fraction alone cannot exclude
aliasing or spurious resonances from large split steps. Non-finite
parameters, invalid modes, negative drive, invalid grids and unresolved
numerical states raise `RangeError`. Invalid array types raise `TypeError`.

## Checks

Run `node --test tests/resonator.test.mjs`. The [tests](../../tests/resonator.test.mjs)
use binary64 in Node 24.22.3. The maxima below are rounded upwards.

| Independent check | Error | Tolerance |
|---|---:|---:|
| Three-root cubic and steady quadratures, absolute | 1.12 × 10⁻¹⁵ | 5 × 10⁻¹⁴ |
| Freely decaying travelling harmonic, 128 steps | 3.33 × 10⁻⁶ | 5 × 10⁻⁶ |
| Driven transient versus 4,096-step unsplit RK4, 512 steps | 3.32 × 10⁻⁶ | 2 × 10⁻⁵ |
| Mode-two amplitude growth, absolute | 1.41 × 10⁻⁶ | 2 × 10⁻⁶ |
| Comb power change from 2,000 to 4,000 steps | 6.09 × 10⁻⁵ | 10⁻⁴ |
| Comb power change from 128 to 256 angular samples | 2.90 × 10⁻¹⁴ | 10⁻¹⁰ |

For the unforced harmonic of amplitude a the exact amplitude at t
is a exp(−t) and the added phase is −dt + a²(1−exp(−2t))/2, using
d = δ + Dm²/2. The driven reference integrates both homogeneous
quadratures from zero at δ = 2.7 and F = 2.2 until t = 1.5. In both
cases relative complex field errors decrease by about four as the
step halves. For the growth test use the comb example with seed
10⁻⁵, duration 0.5 and 512 steps. Measuring the +2 line gives
0.99999859 against the unit prediction. Comb power changes are
relative to the finer run.

[Lean](../../lean/EMKitChecks/Resonator.lean) checks the driven linear
fixed point, fold polynomial and rationalised growth formula in exact
arithmetic. These checks provide no general floating-point bound.
For the underlying mean-field model see [Lugiato and Lefever, Phys.
Rev. Lett. 58, 2209 (1987)](https://doi.org/10.1103/PhysRevLett.58.2209)
and [Coen and Erkintalo, Opt. Lett. 38, 1790 (2013)](https://doi.org/10.1364/OL.38.001790).

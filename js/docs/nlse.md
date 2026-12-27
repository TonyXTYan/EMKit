# Pulses in a nonlinear fibre

[The fibre solver](../nlse.js) advances a complex envelope in the group
frame. Compare a shape-preserving soliton with a pulse that compresses
and generates a broad spectrum. You can also seed a pair of sidebands on
a continuous pump and measure their growth. The examples run as ES modules
from the package root.

## One dispersion length

A fundamental soliton with time scale T has peak power
P = |β₂|/(γT²) and dispersion length L = T²/|β₂|. It propagates as
√P sech(t/T) exp(iz/(2L)) under pure anomalous quadratic dispersion
and instantaneous focusing Kerr response. The phase at z = L is 0.5 rad.

```js
import {soliton, propagate} from "./js/nlse.js";

const width = 100e-15, dt = 10e-15, beta2 = -20e-27, gamma = .02;
const input = soliton({samples:512, dt, width, beta2, gamma});
const out = propagate(input, {
  dt, length:width**2/(-beta2), steps:128, gamma, beta:[beta2], sampleEvery:32
});
console.log(Math.atan2(out.im[256],out.re[256]));
console.table(out.samples);
```

`soliton({samples,dt,width,beta2,gamma,order=1})` returns `{re,im}`
centred at sample n/2, with amplitude multiplied by the positive order N.
A pulse of order N has N² times the fundamental peak power. The intensity
FWHM is 2 acosh(√2) T. The helper requires β₂ < 0, γ > 0 and positive
time scales. Fractional N is allowed as an initial condition. Only N = 1
gives the stationary shape above.

## Seed modulation instability

`instability({beta2,gamma,power,omega})` predicts the amplitude growth
rate in inverse metres at angular detuning Ω in rad/s. Use a lossless
pump of constant power P and only β₂ and γ. In the pump phase frame a
small cosine perturbation x + iy obeys x′ = −d y, y′ = (d+2γP)x where
d = β₂Ω²/2. The gain is √max(0,−d(d+2γP)). A zero result means no
exponential growth. Sideband **power** grows at twice the amplitude rate.
At d = −γP and γP > 0 the growing eigenvector has x = y.

```js
import {instability, propagate} from "./js/nlse.js";

const n = 64, omega = 1e13, dt = 2*Math.PI/(n*omega);
const gamma = .1, power = 10, beta2 = -2e-26, length = 1.1, seed = 1e-5;
const im = Float64Array.from({length:n},(_,j)=>seed*Math.cos(2*Math.PI*j/n));
const re = im.map(y=>Math.sqrt(power)+y);
const out = propagate({re,im},{dt,length,steps:512,beta:[beta2],gamma});
const measured = Math.log(2*out.spectrum.power[1]/seed**2)/(2*length);
console.log(instability({beta2,gamma,power,omega}),measured);
```

This gives 1 m⁻¹ and about 0.99999923 m⁻¹. The initial complex cosine
has two lines of power seed²/2. Keep the modulation small to measure
linear gain before pump depletion.

## A supercontinuum calculation

Start with a 40 fs sech time scale and a peak power of 1,531.25 W.
Include third-order dispersion, a delayed response and self-steepening.
These are illustrative fibre parameters. Repeat with the delayed fraction
set to zero, then double the step count and check the weak spectral wings.

```js
import {soliton, propagate} from "./js/nlse.js";

const samples = 1024, dt = 1.25e-15, beta2 = -20e-27, gamma = .1;
const pulse = soliton({samples,dt,width:40e-15,beta2,gamma,order:3.5});
const carrierOmega = 2*Math.PI*299792458/800e-9;
const out = propagate(pulse,{
  dt,length:.028,steps:512,beta:[beta2,.08e-39],gamma,
  raman:{fraction:.18},shockTime:1/carrierOmega,carrierOmega,sampleEvery:64
});
const {power,omega} = out.spectrum;
const peak = power.reduce((a,b)=>Math.max(a,b),0);
const band = omega.filter((w,i)=>power[i]>.001*peak).map(w=>w/(2*Math.PI*1e12));
console.log(Math.min(...band),Math.max(...band)); // detuning in THz
console.table(out.samples);
```

The outermost bins above −30 dB relative to the peak lie at −59.375
and +146.875 THz. There can be gaps between those bins. The root mean
square detuning about the carrier, weighted by line power, rises from
2.297 to 31.646 THz over 28 mm. This is a deterministic envelope
calculation. Predicting the spectrum or coherence of a specific fibre
needs dispersion data across the band, a suitable response model and
possibly a noise ensemble.

## Equation and API

Use the forward carrier exp(i(kz−ω₀t)). The retarded coordinate is
laboratory time minus β₁z. A has units √W. For the FFT coefficient
at physical angular detuning Ω the generalised nonlinear Schrödinger
equation is

> ∂z Â = (−α/2 + iD(Ω)) Â + iγ (1 + τₛ Ω) FFT[A Q]
>
> D(Ω) = Σₘ βₘ Ωᵐ / m! for m ≥ 2
>
> Q = (1−f)|A|² + f hᵣ ∗ |A|².

`propagate({re,im}, options)` leaves the input unchanged. Use two
disjoint `Float64Array` quadratures of equal power-of-two length n
from 4 to 2²⁴. The input is periodic over n dt. For an isolated pulse,
leave ample empty time on both sides.

| Option | Meaning |
|---|---|
| `dt`, `length`, `steps` | Positive sample spacing in s, nonnegative distance in m and positive integer step count |
| `gamma` | Signed γ in W⁻¹ m⁻¹ |
| `beta` | Array [β₂, β₃, …] in sᵐ/m, default empty. Include zeros for skipped orders |
| `loss` | Nonnegative power attenuation α in m⁻¹, default 0. Multiply dB/m by ln(10)/10 |
| `raman` | Optional `{fraction,tau1,tau2}` with fraction f in [0,1], positive times in s defaulting to 12.2 fs and 32 fs |
| `shockTime` | Nonnegative τₛ in s, default 0. Set to 1/ω₀ for the usual first-order shock term |
| `carrierOmega` | Optional positive ω₀ in rad/s for diagnostics only |
| `sampleEvery` | Nonnegative integer step interval. The default 0 records only entrance and exit |

The causal Raman kernel is a decaying sine exp(−t/τ₂) sin(t/τ₁) for
t ≥ 0, scaled to unit integral. Its exact Fourier multiplier at FFT
angular frequency k = −Ω is

> H(k) = (1/τ₁² + 1/τ₂²) / [(1/τ₂ + ik)² + 1/τ₁²].

The convolution is periodic, including tails from earlier periods. Keep
only the real part of H in the unpaired Nyquist bin. The shock multiplier
acts on the entire nonlinear polarisation. Each Strang step sandwiches
full linear propagation between two nonlinear half-steps. With τₛ = 0,
Q is constant during the nonlinear subflow and the phase rotation is
exact. With τₛ > 0, each half-step uses classical four-stage Runge–Kutta
and recomputes Q and the spectral derivative at every stage.

The result contains `re`, `im`, `samples` and `spectrum`. Spectral
`re` and `im` are the [forward FFT](../waves.js) divided by n, with
phase referenced to sample zero. `power` gives watts per bin and sums
to mean power. The bins are unshifted. The physical `omega` array is
the **negative** of the FFT bin frequency in rad/s, so Nyquist is +π/dt.

Each diagnostic gives `step`, `z` in m, `meanPower` and `peakPower` in W,
and `energy` = n dt times mean power in J. All fractions are zero on a
zero field. Check these three fractions throughout propagation.

- `edgeFraction` measures power in the first and last sixteenths of
  the time window, with fractional end cells on grids of four or eight
  samples. A uniform pump gives 1/8 on every grid.
- `highFraction` measures spectral power at |Ω| ≥ π/(2 dt). Decrease
  dt at fixed window size if substantial power reaches these bins.
- `outsideFraction` measures power with ω₀ + Ω ≤ 0 when `carrierOmega`
  was supplied. Such content lies outside the positive-frequency model.

These are warning indicators. The solver applies no smoothing, padding
or automatic step control. Aliasing can precede a visible warning.
Enlarge the window, refine the grid and halve the distance step separately.
Resolve both the dispersive phase of populated bins and the nonlinear
phase γP Δz, including the shock multiplier. A very short shock front,
large extrapolated dispersion or optical-cycle structure can invalidate
the single-mode, unidirectional envelope approximation.

## Kernels and failures

Both this solver and the [ring](resonator.md) accept optional in-place
`phase`, `linear` and `splitStep` kernels. Instantaneous propagation
prefers `splitStep(re,im,hr,hi,count,h,driveRe,driveIm)`. Here h is the
nonlinear half-step coefficient and hr, hi are full-step spectral
multipliers. The fallback alternates `phase(re,im,h)` with
`linear(re,im,hr,hi,driveRe,driveIm)`, which adds the uniform drive
after the inverse FFT. The fibre drive is zero.

For active Raman or shock terms use the optional
`generalisedStep(re,im,hr,hi,count,h,ramanRe,ramanIm,shockFactors)`.
The delay arrays encode 1−f+fH. The shock factors are h(1+τₛΩ).
Inactive arrays are undefined. Without this kernel the solver uses the
JavaScript nonlinear flow and honours the linear hook. The shared
`splitSteps(field,options)` driver accepts `steps`, `sampleEvery`,
`halfPhase`, `transferAt(i)` returning a complex pair, optional real and
imaginary drive increments, and the instantaneous kernels. A custom
`nonlinear(re,im)` half-step overrides both phase and batched steps.

Expect `TypeError` for invalid buffer or function types and `RangeError`
for invalid scales, overlapping fields, invalid sizes or non-finite
observed power. A genuine zero signal or zero growth gives zero.

## Checks and scope

Run `node --test tests/nlse.test.mjs`. The [tests](../../tests/nlse.test.mjs)
use Node 24.22.3 binary64. Field errors are relative complex Euclidean
norms and numerical maxima below are rounded upwards.

| Check | Error | Tolerance |
|---|---:|---:|
| Pure tones, loss and β₂ through β₄ | 2.26 × 10⁻¹⁵ | 5 × 10⁻¹⁴ |
| Fundamental soliton field after L, 128 steps | 7.86 × 10⁻⁶ | 2 × 10⁻⁵ |
| Soliton energy relative to 2PT | 2.23 × 10⁻¹⁵ | 10⁻¹² |
| Seeded growth, absolute error in m⁻¹ | 7.70 × 10⁻⁷ | 2 × 10⁻⁶ |
| Raman lag on sinusoidal intensity | 5.92 × 10⁻¹⁶ | 10⁻¹³ |
| Shock-only tones at opposite detunings, 32 steps | 1.08 × 10⁻⁸ | 10⁻⁷ |
| Broadband field change, 256 versus 512 steps | 0.00163 | 0.02 |
| Broadband rms detuning change, same refinement | 0.00110 | 0.002 |
| Relative weighted spectral drift | 8.96 × 10⁻¹¹ | 10⁻⁶ |
| Relative photon flux drift, strictly positive frequency grid | 8.80 × 10⁻¹⁴ | 10⁻⁸ |

The soliton field error decreases by about four per doubling. For the
shock-only tone the corresponding factor approaches sixteen. For the
Raman check use τ₁ = τ₂, kτ₁ = 1 and f = 1/2. A cosine modulation gives
0.7 cos(kt) + 0.4 sin(kt) after the mixed response.

For the broadband example the largest sampled edge, high and outside
fractions were 1.55 × 10⁻¹⁰, 3.35 × 10⁻⁷ and 1.80 × 10⁻¹⁷ or less.
The [SIMD test](../../tests/nonlinear-kernels.test.mjs) repeats the
512-step calculation with 2,048 samples. Halving dt at fixed window
changed the complex field on the original grid by 1.30 × 10⁻⁶ or less.
Doubling the window at fixed dt changed it by 7.79 × 10⁻⁶ or less
on the central interval (relative norm, tolerance 10⁻⁵). Absolute rms
detuning changes were below 2.10 × 10⁻⁹ THz (tolerance 10⁻⁸ THz).

With no attenuation and nonzero bin
weights, Σ power/(1+τₛΩ) is conserved by the spatially discretised
equation before distance stepping. Cancelling the shock factor leaves the
real part of i times Σ |A|²Q, which vanishes by Parseval. Ordinary
energy can change for combined delayed and shock terms.

The [companion physics library](https://github.com/TonyXTYan/physlib_Electromagnetism)
proves this local balance as `PhyslibElectromagnetism.PhotonBalance.action_rate`.
For τₛ = 1/ω₀ and **strictly positive** ω₀ + Ω in every bin, dividing
the weighted sum by ℏω₀ gives mean photon flux in photons per second.
The broadband example extends slightly past zero absolute frequency,
so its weighted drift checks an algebraic invariant. A separate 800 nm
test at dt = 1.5 fs keeps every bin positive. Over 10 mm its photon flux
changes by less than 9 × 10⁻¹⁴ in relative terms, while its energy
changes by about 0.056%.

[Lean](../../lean/EMKitChecks/NLSE.lean) checks the delayed multiplier,
the linearised split-step map and a gain identity in exact arithmetic.
None of these checks supplies a general floating-point bound.

For the underlying model see G. P. Agrawal, *Nonlinear Fiber Optics*,
6th edition, and [Dudley, Genty and Coen, Rev. Mod. Phys. 78, 1135
(2006)](https://doi.org/10.1103/RevModPhys.78.1135).

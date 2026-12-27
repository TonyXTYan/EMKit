# Causal electric response

Use [materials.js](../materials.js) to model local, isotropic, linear
electric polarisation. The same material record works in the
[time-domain solver](fdtd.md). These are ideal oscillator parameters.
A measured dielectric needs a fit over the frequencies of interest.

## Try a resonance

Run this JavaScript module from the package root. The input frequency
is **angular** frequency in rad/s. At the resonance the real part of
the oscillator term vanishes. Its imaginary part is −3.

```js
import { permittivity, impulseResponse, poles, sweepPermittivity } from "./js/materials.js";
const w = 2*Math.PI*1e9;
const oscillator = { omega0: w, gamma: 0.25*w, strength: 0.75*w*w };
const medium = { epsilonInf: 1.5, oscillators: [oscillator] };
console.log(permittivity(medium,w));                     // [1.5, −3]
console.log(sweepPermittivity(medium,[w/2,w,2*w]));     // re, im pairs
console.log(poles(oscillator));                          // complex angular frequencies
console.log(impulseResponse(medium,1e-10));              // s⁻¹
```

`validateMaterial` checks and returns the original record. The instantaneous
relative permittivity `epsilonInf` must be positive. Omit `oscillators` for
a constant response. In each term the resonance ω₀ (`omega0`, rad/s) and
damping γ (`gamma`, s⁻¹) are nonnegative, with F (`strength`, s⁻²) positive.
A Drude term has ω₀ = 0. All parameters must be finite.

## Frequency and time conventions

Take real parts with exp(+iωt). The field E is in V/m and each polarisation
P in C/m² satisfies P″ + γP′ + ω₀²P = ε₀ F E. Thus

> εᵣ(ω) = ε∞ + Σ F / (ω₀² − ω² + iγω).

At finite positive frequencies away from a pole the imaginary part is
nonpositive. With peak phasors the absorbed power per unit volume is
−ωε₀ Im(εᵣ)|E|²/2. In time, differentiating (P′² + ω₀²P²)/(2ε₀ F)
gives E P′ − γP′²/(ε₀ F). An initially resting oscillator cannot supply
net energy. No magnetic dispersion or spatial nonlocality is included.

For a = γ/2, the two complex frequency poles are i a ± √(ω₀² − a²).
They lie on or above the real ω axis. For large overdamping the smaller
decay rate is ω₀² divided by the larger one to avoid cancellation.
The causal kernel is zero for negative time. For t ≥ 0 each term in
`impulseResponse` contributes the following.

| Regime | Retarded susceptibility kernel |
| --- | --- |
| ω₀ > a, b = √(ω₀² − a²) | F exp(−a t) sin(b t)/b |
| ω₀ = a | F t exp(−a t) |
| ω₀ < a, b = √(a² − ω₀²) | F exp(−(a−b)t) [1 − exp(−2b t)]/(2b) |

The regular kernel excludes the instantaneous term. Convolve it with
E and add ε∞ E to recover D/ε₀. Undamped modes and the zero Drude pole
require a retarded limiting prescription in a Fourier integral.

`permittivity` returns a real and imaginary pair. `sweepPermittivity`
accepts an array or Float64Array of positive frequencies in any order and
returns a flat interleaved Float64Array. Zero permittivity is a valid result.
A nonpositive frequency, unresolved denominator, non-finite parameter or
non-finite intermediate raises `RangeError`. A malformed array raises
`TypeError`. Near a sharp resonance, accuracy depends on the frequency
resolution and parameter precision. For the optional WebAssembly batch
kernel use [createKernels](../kernels.js) and its `sweepPermittivity` method.

## Checks

Run `node --test tests/materials.test.mjs`. In binary64 on Node 24.22.3
the largest complex difference against direct Simpson integration of
the kernel was below 3.63 × 10⁻¹¹ (tolerance 10⁻⁹). With ω₀ = 2π GHz
and F = 0.75 ω₀², the nine combinations use γ/ω₀ = 0.5, 1, 3 and
ω/ω₀ = 0.35, 1, 1.7. The maximum occurred at 3 and 1.7. The integral
uses 32,768 panels over 0 ≤ ω₀t ≤ 160 with exp(−iωt). A separate seven-point
Drude and Lorentz comparison against expanded scalar expressions gave
relative complex error below 4.54 × 10⁻¹⁶ (tolerance 3 × 10⁻¹⁵).
The [Lean arithmetic checks](../../lean/EMKitChecks/Materials.lean) cover
factored detuning, complex division, overdamped root product and loss
sign in exact arithmetic. These tests give no uniform rounding bound.

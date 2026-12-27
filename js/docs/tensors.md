# Hyperbolic refraction and zero-index slabs

[tensors.js](../tensors.js) solves TE and TM plane waves in a stationary
uniaxial material. In right-handed Cartesian coordinates the interface
normal is +z and the wavevector lies in xz. The electric and magnetic
tensors share an optic axis (sin α, 0, cos α), with α = `tilt` in radians.
Peak phasors use exp(+iωt − ik·r). A passive relative principal value is
a real number or [real, imaginary] with imaginary part ≤ 0. Use a scalar
`eps` or `mu` for isotropy, or provide `{perp, parallel}` relative to the
axis. Both default to vacuum. Parameters are evaluated at one frequency.

## See negative refraction and compare zero limits

```js
import { refract, slab } from "./js/tensors.js";
const eps = { perp: 2, parallel: -3 };
const beam = refract({ eps, polarisation: "TM", angle: Math.PI/6 });
console.log(beam.u, beam.q, beam.fluxAngle, beam.R, beam.T);
const layer = { frequency: 10e9, thickness: 0.002, eps: 0 };
console.log(slab(layer).T, slab({ ...layer, mu: 0 }).T);
```

The transverse phase advances towards +x, while the energy flows towards
−x. The 2 mm electric-zero slab still reflects some power. At normal
incidence a simultaneous electric and magnetic zero gives unit transmission.

## Eigenfields and refraction

`mode({u, eps, mu, tilt, polarisation})` accepts any finite real
u = kₓ/k₀, including |u| > 1. The defaults are u = 0, zero tilt and TM.
Write q = k_z/k₀, k₀ = 2π frequency/c and Z₀ = 1/(ε₀c) with
c = 299792458 m/s and ε₀ = 8.8541878128 × 10⁻¹² F/m. Define tangential
fields U,V in V/m and select the relevant material parameters as follows.

| Polarisation | U | V | a, b | y |
| --- | --- | --- | --- | --- |
| TM | Z₀Hᵧ | Eₓ | ε perpendicular, parallel | μ perpendicular |
| TE | Eᵧ | −Z₀Hₓ | μ perpendicular, parallel | ε perpendicular |

The rotated zz entry B is a sin²α + b cos²α and the xz entry C is
(b−a) sin α cos α. Eliminating the longitudinal field from Maxwell's
two curls gives

> q U = δ U + g V, q V = f U + δ V
>
> δ = −C u/B, g = ab/B, f = y − u²/B.

Take h² = fg, q = δ+h and p = V/U = h/g. Select the decaying wave
Im h < 0, or Re p ≥ 0 in a lossless propagating band. This permits a
negative normal phase velocity. For U = 1, write x = (u + C p)/B.
The TM electric field is (p,0,−x), while TE has Z₀H = (−p,0,x).
The return value includes `q`, `p`, complex Cartesian `E` in V/m and
`H` in A/m. `transverse` and `normal` give Re(x,p)/(2Z₀) in W/m².
`fluxAngle` measures the energy direction from +z towards +x in radians,
or null if both fluxes vanish. At zero tilt, TM with a > 0, b < 0
and y > 0 has q² = a(y − u²/b) > 0 for every real u, and x = u/b.

`refract({angle, ...})` sets u = sin(angle) for incidence from vacuum
in radians, strictly between −π/2 and π/2. It returns the same fields
rescaled to unit incident tangential E, incident normal flux `incident`,
complex tangential electric amplitudes `r`, `t`, and power fractions `R`,
`T` at the interface. In the U basis reflection is (p₀−p)/(p₀+p) for
p₀ = cos(angle). Tangential TM electric reflection reverses this sign.
In a lossy half-space T measures power entering the surface.

## Slab and laminate

`slab({frequency, thickness, angle, ...})` uses Hz, metres and vacuum
ports on both sides. Angle defaults to zero. Its `r` and `t` refer to
tangential E at the two faces. `R` and `T` are squared magnitudes and
`A` = 1−R−T includes binary64 roundoff. Put K = k₀ thickness.
The shifted field generator squares to h² times the identity.
Exponentiation gives C₀ = cos(Kh), S = iK sinc(Kh), and

> D = 2p₀ C₀ + (g p₀² + f) S
>
> rᵤ = (g p₀² − f) S/D, t = 2p₀ exp(−iKδ)/D.

Use r = rᵤ for TE and −rᵤ for TM. For |Kh| < 0.001 the solver uses
fourth-order series for cos and sinc. Elsewhere scaling numerator and
denominator by exp(−iKh) avoids growing exponentials. At normal incidence
in an isotropic material, ε = 0 gives t = 2/(2+iKμ). If μ also vanishes,
t = 1. An isolated eigenmode with g = 0 cannot use the unit U normalisation.
The slab formula remains finite there. A singular longitudinal projection
B is rejected unless the diagonal normal-incidence reduction eliminates it.

`laminate(a,b,f)` returns the local long-wavelength tensor of alternating
isotropic layers with thickness fractions f and 1−f. Continuity of
tangential E gives perpendicular response fa + (1−f)b. Continuity of
normal D gives parallel response ab/[fb + (1−f)a]. The same construction
applies to μ. Unresolved harmonic-mean poles raise an error. Resolve the
period with [multilayer](multilayer.md) near a resonance or when any
wavevector component times the period ceases to be small. A real
periodic material has a finite spatial bandwidth. The local hyperbola
alone supplies no high-wavevector cutoff. General axis orientations that
mix TE and TM, nonlocality and gain are outside this model.

## Numerical checks

Run [the tests](../../tests/tensors.test.mjs) with
`node --test tests/tensors.test.mjs`. On Node 24.22.3 binary64 the largest
scaled Cartesian curl residual for 40 tilted lossy modes was below
1.05 × 10⁻¹⁴ (limit 10⁻¹²). For 30 isotropic slabs the largest complex
amplitude or absorption difference from the scattering cascade was below
4.45 × 10⁻¹⁶ (limit 10⁻¹²). The maximum surface matching or flux error
was below 3.34 × 10⁻¹⁶ (limit 10⁻¹³). Electric-zero reflection and
transmission agreed with the formula above within 6.25 × 10⁻¹⁷ (limit 10⁻¹⁴).

For a 2 mm slab at 10 GHz and 0.45 rad, use ε₁ = 2−0.04i, ε₂ = −6−0.15i,
f = 0.6. Compare the effective tensor with a stack of symmetric cells
having half of material 1 at each end. The table bounds the larger of
the absolute errors in complex r and t.

| Periods | TE | TM |
| ---: | ---: | ---: |
| 4 | 0.001630 | 0.001375 |
| 8 | 0.000409 | 0.000345 |
| 16 | 0.000103 | 0.0000861 |
| 32 | 0.0000256 | 0.0000216 |
| 64 | 0.00000638 | 0.00000539 |

Doubling the period count must reduce the error by more than 3.9 and
the last error must be below 10⁻⁵. [Lean checks](../../lean/EMKitChecks/Tensors.lean)
cover the generator, scaled determinant, boundary matching and electric-zero
power identity in exact arithmetic.

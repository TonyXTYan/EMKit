# Optical cavities, interferometers and laser dynamics

Run `node examples/optical-bench.mjs` from the repository root. A single
laser mode settles, a passive Fabry–Pérot filters the light and a Michelson
measures mirror motion. At quadrature, ±10 nm of travel reverses a
0.775 mW port difference at 1064 nm. This example assumes 10 mW per unit
of normalised intensity. The filter uses a prescribed 1 MHz detuning.
Light passes downstream once, with no feedback to the source.

```js
import {cavity, interferometer, laser} from "@tonyxtyan/emkit";
const filter = cavity.fabryPerot({
  length:.12, index:1, R1:.98, R2:.98, p:1,
  frequency:3e14, detuning:1e6, time:2e-9
});
console.log(filter.transmission, filter.linewidth, filter.ringDown);
console.log(cavity.cavityMode(.1,.3,.2,1e-6,.03));
```

## Passive cavity

Use normal incidence, constant index, length in metres and lossless
mirrors with power reflectances 0 < R1 < 1 and 0 < R2 ≤ 1. The one-way
power survival p lies in (0,1]. The frequency argument in Hz is the
reference resonance for Q. Supply detuning from resonance separately in
Hz to retain precision. The free spectral range fsr is c/(2 n L).
With g = p√(R1 R2) and φ = 2π detuning/fsr, the Airy denominator is

$$D=(1-g)^2+4g\sin^2(\varphi/2).$$

The forward power buildup is (1−R1)/D. Transmission multiplies this by
p(1−R2). Absorption multiplies it by (1−p)(1+p R2). The remainder is
reflection, evaluated independently. On resonance R1 = p² R2 gives
zero reflection. For the exp(−iωt) convention the complex coefficients
r and t are [real, imaginary] with common denominator 1−g exp(iφ).
Their numerators are √R1−p√R2 exp(iφ) and
√((1−R1)(1−R2)p) exp(iφ/2), respectively. The chosen reference resonance
has positive transmitted amplitude. Conjugate for the opposite convention
used by the [multilayer calculation](../js/docs/multilayer.md).

The full transmission width at half maximum in Hz is
2 fsr asin((1−g)/(2√g))/π. Finesse is fsr/linewidth and Q is
frequency/linewidth. All three are null for a closed exit or when
transmission never reaches half maximum. The independently defined
energy lifetime in seconds is −1/(2 fsr log g). After switch-off,
ringDown is the surviving power fraction exp(−time/lifetime), the
continuous envelope through the round-trip samples.

For a Gaussian beam call `cavityMode(length,r1,r2,lambda,at)` in metres.
Here r1 and r2 are signed radii of curvature, positive facing inward,
Infinity for a plane. The returned first, second and here values are
1/e² intensity radii at the mirrors and at distance at from mirror one.
For the ray matrix [A,B,C,D], m = (A+D)/2 = 2g₁g₂−1 with gᵢ = 1−L/rᵢ.
The squared radius is λ|B|/(π√(1−m²)). Outside strict stability
0 < g₁g₂ < 1 the result is null, including degenerate geometries.
This paraxial model omits diffraction losses and thermal lensing.

## Interferometers and readout

```js
console.log(interferometer.measure({kind:"michelson", wavelength:1064e-9,
  power:.01, displacement:10e-9, bias:Math.PI/2, coherence:.99}));
console.log(interferometer.detect({signal:1e-6, local:.001, phase:0,
  beatHz:1e6, time:0, exposure:1e-7, responsivity:.7}));
```

At a balanced combiner, `combine({a,b,phase,coherence})` takes the two
arriving powers in watts, phase in radians including splitter offsets,
and coherence magnitude v in [0,1], default one. Both port powers are
(a+b)/2 ± v√(ab) cos(phase). Visibility is 2v√(ab)/(a+b), null for two
dark arms. The signed difference is `plus − minus` in watts.

The `measure` function first divides power equally. The optional arm1 and
arm2 are net power survival fractions. Add bias to 2π times the following
signed path difference in metres divided by vacuum wavelength in metres.

| kind | Optical path difference |
| --- | --- |
| machZehnder | path, including index and geometric changes |
| michelson | Twice displacement of one mirror in vacuum |
| sagnac | 4 area rotation/c for signed projected area in m² and angular rate in rad/s |

The Sagnac model assumes slow rotation in vacuum. Positive rotation
increases phase for positive projected area. Supply the relevant geometry
explicitly. Omitted changes default to zero. Large absolute phase orders
lose precision. Reduce common paths before calling the solver.

The detector uses signal and local oscillator powers in W. The phase at
the gate centre is phase + 2π beatHz time. A rectangular exposure in
seconds multiplies the beat by sin(x)/x with x = π beatHz exposure.
The zero-frequency limit is homodyne. The default responsivity is 1 A/W.
The output current is the difference current in A. Shot noise, detector
saturation and electronic bandwidth are excluded.

## Class-B laser

```js
const life = {atom:1e-6, light:1e-7, pump:2};
console.log(laser.steady(life));
const trace = laser.evolve({...life, end:50e-6, points:201, modes:[
  {profile:laser.standing(1,12)}, {profile:laser.standing(2,12),loss:1.1}
]});
console.log(trace.at(-1));
```

The atomic lifetime atom and reference photon lifetime light are in
seconds. Pump r is relative to the uniform unit-loss threshold. For one
uniform mode with unit gain and loss and zero spontaneous input, steady
returns the physical lasing branch above threshold, x = 1 and s = r−1.
Below and at threshold it returns x = r and s = 0. The small-signal damping
is r/(2 atom) in inverse seconds and the angular frequency squared is
(r−1)/(atom light) minus damping squared. A nonoscillating lasing branch
has omega zero. Both diagnostics are null on the dark branch.

In evolve, xⱼ is normalised inversion in equal volume bin j, sᵢ the
normalised photon intensity of mode i. Each nonnegative intensity
profile wᵢ has mean one after normalisation. Write Gᵢ = mean(wᵢ x).
With gain gᵢ and loss lᵢ, both positive and defaulting to one,

$$\tau_a\dot x_j=r-x_j-x_j\sum_i g_i w_{ij}s_i,$$
$$\tau_p\dot s_i=(g_i G_i-l_i)s_i+\beta_i G_i.$$

The first equation gives local saturation. Two uniform modes with equal
gain satisfy d log(s₁/s₂)/dt = (l₂−l₁)/τₚ when beta is zero. Distinct
standing waves can instead draw on different parts of the medium.
The example above leaves both modes bright. The `standing(order,bins)`
helper samples twice the squared sine at cell centres. Use more than
twice the largest order in bins and check spatial refinement.

Supply initial inversion as a scalar or one value per bin, default zero.
Each mode defaults to seed 1e−6, beta zero and uniform intensity. A zero
seed stays dark when beta is zero. Positive beta needs a positive seed.
Injection is deterministic. In each bin the sum of beta times the
normalised profile over modes must be at most one. No stochastic emission, diffusion, coherent beats, frequency
pulling or absolute output calibration is included.

The adaptive third-order method controls absolute local error in inversion
and log intensity, default tolerance 1e−7. It returns points equally spaced
samples including time zero and end. Invalid inputs, nonfinite states or
failure to resolve the requested interval within maxSteps (default 200000
attempts) raise RangeError. Very stiff or exponentially faint modes may
exceed the method's range. Refine tolerance separately from sampling.

## Checks and limits

Run `node --test tests/optical-bench.test.mjs`. In binary64, 1476 cavity
settings gave maximum absolute power residual below 7.8e−16 (limit 2e−13).
A bare index-two slab independently checks the Airy response. A 50000-point
midpoint integration checks the signed heterodyne beat to 3e−9 A.
The two-bin time trace at tolerance 1e−10 agreed with a fixed-step
fourth-order calculation in linear intensities to 5e−10 across 100
nonzero sample times (limit 1e−7). These are sampled differences.

See [QMKit comparisons](provenance.md#optical-bench) and the
[exact algorithm identities](../lean/EMKitChecks/BenchOptics.lean).
The companion physics library treats exact fields and rate equations.

## From fields to solver inputs

The companion Lean proofs and the last three [bench tests](../tests/optical-bench.test.mjs)
use the following conventions. Run `node --test tests/optical-bench.test.mjs`.
Each example checks dimensionless quantities with absolute tolerance 2e−13.

### Slab and mirror phase

For a lossless dielectric slab between equal exterior media the
[Maxwell derivation](https://github.com/TonyXTYan/physlib_Electromagnetism/blob/8e8b0735bd9bb51ed4e658573e1867a66651e8fd/PhyslibElectromagnetism/Optics/MaxwellSlab.lean)
starts with the integrated transverse curl equations. Set both power
reflectances to ((y−Y)/(y+Y))² and p to one. Here y is the external
admittance and Y the internal admittance. The reflected **field** has
an additional minus sign relative to the positive-mirror convention
when y < Y. Set the transmitted reference phase to zero at the order
where the slab has positive transmission amplitude.

For Y = 2y and one-way phase π/2, continuity gives 1−r = 4(1+r).
The signed electric reflection amplitude is −3/5, the transmitted
amplitude is 4i/5 and the reflected power fraction is 9/25. Coating
dispersion and finite mirror apertures require more physics.

### Coherence from two incident fields

For [complex field vectors](https://github.com/TonyXTYan/physlib_Electromagnetism/blob/8e8b0735bd9bb51ed4e658573e1867a66651e8fd/PhyslibElectromagnetism/Optics/Coherence.lean)
u and v, use squared norms as input powers. Take the inner product
conjugate-linear in u. For nonzero inputs the coherence magnitude
is the absolute inner product divided by the product of norms.
Add its argument to the applied phase. For u = (1,i) and v = (2i,1)
the inner product is i. The phase offset is π/2 and the coherence
magnitude is 1/√10. The check adds the components before squaring.
For a dark arm the phase is irrelevant.

### Where the laser rate model applies

The [two-level derivation](https://github.com/TonyXTYan/physlib_Electromagnetism/blob/8e8b0735bd9bb51ed4e658573e1867a66651e8fd/PhyslibElectromagnetism/Optics/Medium.lean)
uses a single real resonant field E, population difference D and
polarisation P. Pump u, decay d and pure dephasing h are rates in s⁻¹.
Use atom = 1/(u+d), light = 1/(2l) for amplitude loss l, and
Γ = (u+d)/2 + h. For coupling rates g and k set B = gk/(Γl) and
J = atom g²/Γ. The uniform mode takes inversion BD, intensity JE²
and pump atom B(u−d). This mapping assumes unit gain and loss and
zero spontaneous injection into the selected mode.

For (u,d,h,g,k,l) = (3,1,0,2,6,1), the physical stationary point
(E,D,P) = (2,1/6,1/3) maps to pump 3, inversion 1 and intensity 2.
The stationary mapping is exact. During turn-on the rate model omits
a term proportional to the derivative of P. The Lean tracking bound
controls that term given a bound on how fast gED changes. It does
not certify the error accumulated by a numerical time trace.

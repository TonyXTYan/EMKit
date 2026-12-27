# From a closed surface to the radiation pattern

[The near-to-far transform](../nearFar.js) computes complex vector far
fields and directivity in vacuum. Give it phasors on a box or sample
a [3D Yee simulation](volume.md) as it evolves. Keep all radiators,
scatterers and material interfaces inside the box, with a source-free
vacuum gap between them and the surface. Keep every interpolation
stencil outside absorbing layers. For scattered fields, subtract a
matched empty run coherently before computing intensity.

## A pulsed current element

Run this ES module from the package root. An electric kick on a single
z edge represents a short current element. The waveform is the
derivative of a Gaussian. The chosen frequency has 16 cells per
vacuum wavelength.

```js
import {createVolume} from "./js/volume.js";
import {monitor,directivity,farField} from "./js/nearFar.js";

const shape = [22,22,23], spacing = .001;
const frequency = 299792458/(16*spacing);
const v = createVolume({shape,spacing,courant:.45,pml:5,
  boundary:["cpml","cpml","cpml"]});
const index = 2*22*22*23 + 11 + 22*(11 + 22*11);
const m = monitor({shape,spacing,dt:v.dt,frequencies:[frequency],
  lower:[7,7,7],upper:[15,15,16]});
for (let i = 0; i < 240; i++) {
  v.step();
  const x = (i-65)/12;
  v.e[index] -= x*Math.exp(-.5*x*x);
  m.sample(v);
}
const surface = m.surface();
const d = directivity(surface,{polar:8,azimuthal:16});
console.log(d.power,d.maximum,d.at([0,0,1]),farField(surface,[1,0,0]));
```

The peak linear directivity is 1.50663, close to the ideal dipole
value of 1.5. The axial null lies below 10⁻¹². The power of this
normalised Fourier component agrees with the continuum prediction
within 1.74%. For a pulse this is a phasor-equivalent power in watts.
It depends on record length and window normalisation. Integrating
pulse energy requires a separate spectral or time-domain calculation.

## Building a surface

- `box({frequency,lower,upper,counts,field})` takes a positive frequency
  in Hz, lower and upper Cartesian triples in metres, and three positive
  integer subdivisions. The routine calls `field(x,y,z)` at rectangular
  tile midpoints on all six faces. Return `{E,H}` with peak exp(+iωt)
  phasors in V/m and A/m. Each vector has x, y, z components in the
  form [real,imaginary].
- `monitor({shape,spacing,lower,upper,dt,frequencies})` takes the grid
  dimensions, spacing in metres, time step in seconds and frequencies
  in Hz strictly between zero and Nyquist. Here the corners are integer
  grid coordinates with 0 < lower < upper < shape on each axis.
  Call `sample({e,h,ei,hi},weight=1)` at every step with a finite
  nonnegative window weight. The arrays follow the volume layout.
  Electric e and normalised magnetic h = Z₀H are in V/m. Supply both
  quadratures ei and hi for complex signals. The first sample fixes
  electric time zero. Obtain a surface with `surface(index=0)` for
  each frequency index.

The monitor centres tangential E by averaging two neighbouring edges.
It averages four staggered magnetic samples per tangential H component.
For snapshot n it multiplies both by wₙ exp(−iω n dt), sums, then
divides by the sum of weights. Real signals get a factor of two to
recover the peak phasor over whole cycles. Complex signals use unit
scale. Magnetic samples lag by half a time step, so their coefficients
also receive exp(+iω dt/2). For continuous excitation start sampling
after transients and record whole cycles to reduce leakage.

Both routes return `{frequency,positions,J,M}`. Positions are flat xyz
triples in metres. Each tile carries two area-weighted equivalent
currents in V m, stored as six interleaved real and imaginary numbers
per vector. With outward normal n and tile area ΔS, these are

> J = n × (Z₀H) ΔS,   M = −n × E ΔS.

The normalisation uses exported `Z0` = 1/(c ε₀) with c = 299792458 m/s
and ε₀ = 8.8541878128 × 10⁻¹² F/m.

## Propagation and angular integration

`farField(surface,direction)` normalises the nonzero Cartesian direction
to u. Write k = 2π f/c. In the far zone the outgoing Green function
has distance |r u − x| ≈ r − u·x in the phase and r in the denominator.
Thus each moment J̃ or M̃ sums the corresponding current times
exp(+ik u·x) over all tile positions x. Projecting the electric current
transversely and adding the magnetic contribution gives

> E∞ = −ik/(4π) [J̃ − u(u·J̃) − u × M̃],   H∞ = u × E∞ / Z₀.
>
> U = |E∞|²/(2 Z₀),   P = ∫ U dΩ,   D(u) = 4π U/P.

The result `{E,H,intensity}` contains E∞ in V, H∞ in A and U in W/sr.
Multiply the vectors by exp(−ikr)/r to estimate physical fields far
from a source of extent L, with r much larger than L, λ and 2L²/λ.
A common displacement a of box and radiator multiplies the coefficients
by exp(+ik u·a).

`directivity(surface,{polar=12,azimuthal=24})` integrates U using
Gauss–Legendre nodes in cos θ and uniform azimuthal samples. It
returns `power` in W, the largest sampled linear D as `maximum`, its
`direction` and an evaluator `at(direction)`. Equator and poles are
also checked for the peak. Increase angular resolution to check narrow
lobes. Refine the surface and grid independently and check convergence
in absolute units near nulls.

A malformed phasor vector raises `TypeError`. Invalid boxes, more than
2²² tiles, inconsistent snapshots, unresolved radiation integrals,
zero integrated power for directivity and out-of-range angular counts
raise `RangeError`. Use 2–512 polar and 4–4096 azimuthal nodes.

## Independent checks

Run `node --test tests/nearFar.test.mjs`. The [tests](../../tests/nearFar.test.mjs)
use a z-directed Hertzian current moment Iℓ = 0.01 A m at λ = 1 m
inside a cube of side 0.5 m. For C = Iℓ exp(−ikr)/(4π) and
B = 1/r² − i/(kr³), the complete exterior solution has components

> Eᵣ = 2 Z₀ C cos θ B,   Eθ = Z₀ C sin θ (B + ik/r),
> Hφ = C sin θ (1/r² + ik/r).

The analytic far coefficient is ik Z₀ Iℓ (u_z u − ẑ)/(4π) and
P = Z₀ (k Iℓ)²/(12π). For the live example, an electric kick gₙ
represents −Jz dt/ε₀. The corresponding moment magnitude is
ε₀ spacing³ |2 Σ gₙ exp(−iω n dt)/N| / dt for N real samples.

The table reports binary64 measurements in Node 24.22.3. Component
errors take the largest absolute discrepancy of E∞ or Z₀H∞ over
four rays, divided by k Z₀ Iℓ/(4π). Limits apply to the finest mesh.

| Check | Measured error | Limit |
|---|---:|---:|
| Dipole components, 6, 12, 24 tiles per side | 0.00569, 0.00142, 0.000355 | 0.002 |
| Translated dipole, 24 per side | 0.000355 | 0.002 |
| Yee samples at 32 steps per period, 6, 12, 24 per side | 0.00497, 0.00122, 0.000305 | 0.004 |
| Dipole power, relative | 0.000851 | 0.004 |
| Dipole peak D, absolute | 0.000321 | 0.002 |
| External 1 V/m plane wave, residual E∞ in V, 8, 16, 32 per side | 0.000648, 0.000160, 0.0000399 | 0.0005 |
| Live grid power, relative | 0.0173 | 0.03 |
| Live grid peak D, absolute | 0.00663 | 0.02 |

[Lean](../../lean/EMKitChecks/NearFar.lean) checks centring, temporal
phase correction and projection identities. The companion
`PhyslibElectromagnetism.NearFar` proves transverse radiation,
radial flux and the signs of equivalent currents for a plane wave.
These identities take the radiation integral as an input.

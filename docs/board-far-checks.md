# Board near-to-far checks

Run `node --test tests/board-far.test.mjs` from the repository root. The
[tests](../tests/board-far.test.mjs) give the surface sampler a known
time-harmonic solution directly. This isolates its spatial sampling,
temporal phases, radiation integral and angular normalisation from the
[field solver](board-checks.md).

## Reference field

Take the real part with time convention exp(+iωt). In vacuum choose the
outgoing scalar Green function g = exp(−ikr)/r. Use cell units throughout,
so k is in radians per cell and r is the distance in cells from the source.
For a real unit electric dipole moment **p**, form the field
**E** = g **p** + ∇(**p**·∇g)/k². Applying Faraday's law gives
Z₀**H** = i ∇×**E** / k. With **s** the radial unit vector, **v** =
**s**(**s**·**p**) and q = 1/(kr), the expressions reduce to

> **E** = g [**p** − **v** + (q² + iq)(3**v** − **p**)]
>
> Z₀**H** = g (1 − iq) **s** × **p**.

This retains the induction and electrostatic terms. A feed phase φ multiplies
both fields by exp(iφ). A common scale cancels from normalised power. All six
components are evaluated at their own staggered positions, away from the
point singularities. Electric samples are centred on edges at time step n
and magnetic samples on faces at n−½. The fields enter the sampler as
binary32 values calculated in binary64.

For a period T in steps, ωΔt = 2π/T and k = 2π/(0.55T). The cell pitch is
2 mm and c = 299792458 m/s. Four samples at steps 1 + jT/4 for j = 0…3
have weights (1, 2, 2, 1). Their alternating sum vanishes, cancelling the
conjugate image of the real sinusoid in the complex coefficient.

## Independent far-field predictions

Azimuth increases clockwise from +y towards +x and elevation increases
towards +z. The observation direction is **u**. The far limit q → 0 gives
normalised power 1 − (**u**·**p**)² for an isolated dipole. Its mean over
the sphere is 2/3, so the linear directivity is 1.5. Translation changes
only the phase, because the path from **r**₀ is shorter by **u**·**r**₀.

- The central source points along +z, at 4.258416 GHz (64 steps).
- A second case shifts the source by (6.25, −5.25, −2.125) cells and uses
  **p** = (0.3, 0.3√3, 0.8) with phase 0.73 radians at 3.097030 GHz
  (88 steps). The horizontal direction at azimuth 120° is an exact maximum.
- The pair uses two vertical dipoles separated by λ/4 along horizontal
  bearing 30°, with unit vector **a** = (½, √3/2, 0). At 4.866761 GHz
  (56 steps), the positive end lags the negative end by π/2. The phase
  difference towards **u** is (π/2)(**a**·**u** − 1). Squaring the coherent
  sum gives (1 − u_z²)[1 + sin((π/2)**a**·**u**)]/2. The sine term is odd
  under direction reversal, so the mean power is 1/3. Linear directivity
  is 3, with a forward maximum at 30° and a rear null at 210°.
- Orthogonal x and y dipoles at the centre, in phase quadrature at
  3.785258 GHz (72 steps), project a rotating unit vector onto the plane
  perpendicular to **u**. Its ellipse has semi-axes 1 and |u_z|. This
  gives (1 + u_z²)/2 for power, directivity 1.5 and |u_z| for reciprocal
  axial ratio. The reciprocal stays finite at linear polarisation.

The zero field has no defined normalised pattern. The test expects rejection
in that case and accepts physical zeros in a radiating pattern.

## Results and limits

Measurements on Node 24.22.3 use 24 azimuths and 13 elevations at 15°
intervals. Each comparison covers all 312 power samples, including the
repeated polar directions. Errors are absolute differences in normalised
power. The root mean square (RMS) weights each grid entry equally. The
directivity comparison uses the analytical solid-angle mean.

| Source | Largest error | Azimuth, elevation | RMS error | Linear directivity |
|---|---:|---|---:|---:|
| Vertical | 0.004219 | 150°, 0° | 0.001660 | 1.50777 |
| Tilted and displaced | 0.000926 | 0°, −30° | 0.000319 | 1.50205 |
| Phased pair | 0.002007 | 0°, 0° | 0.000578 | 3.01130 |
| Crossed pair | 0.002795 | 0°, 0° | 0.001576 | 1.50175 |

The limits are 0.006 maximum error, 0.0025 RMS error and 1% relative
directivity error. The largest reciprocal axial ratio error was 0.001176
at (180°, −30°), below the 0.003 limit. This test covers the ellipse axis
lengths, leaving handedness untested.

The phased pair gave 0.99855 at 30° and 1.03 × 10⁻⁶ at 210°, against limits
of 0.995 minimum and 10⁻⁵ maximum. Its sampled maximum occurred at 15°,
one grid interval from the analytical peak. The ideal power at 15° is
0.999284. Near endfire the loss varies as the fourth power of the bearing
offset, so even a small power error can change which sample wins. The test
allows one interval in azimuth and requires zero peak elevation.

The sampled surface has finite cell spacing. Interpolation, quadrature
and the angular grid affect these values. The checks use steady analytic
fields in homogeneous free space. They do not bound errors from a finite
excitation window, absorbing boundaries or a discretised PCB, and they
give no calibration for gain, efficiency or impedance.

## Coupled solver and surface sampler

[The volume replay](../tests/board-radiation.test.mjs) uses the binary32
Wasm SIMD solver and binary64 transform on Node 24.22.3. It samples a 36 × 19
angular grid at 10° intervals. Set `EMKIT_RADIATION_STUDY=80` when running
`node --test tests/board-radiation.test.mjs` for the optional longer runs.

For a one-cell central gap at 5.8 GHz in air with no metal, compare the
last four cycles of a ten-cycle sine run with the vertical dipole result.
The worst absolute power error was 0.01849 (limit 0.03). Linear directivity
was 1.52114 (expected 1.5 within 0.035). Both axial powers were below 10⁻⁶.
Moving the integration surface one cell in or out changed power by up to
0.00505 (limit 0.01). Covering the top of the gap with a perfect conducting
sheet gave a below-to-above power ratio of 4.44 across paired latitude
bands excluding the equator. The test requires a downward peak and a ratio
above two as a qualitative check on orientation and screening.

### How long to run

The table gives the maximum absolute difference in peak-normalised
power over the sampled directions. Each column compares a Hann window
in drive cycles with a longer window covering cycles 40–80 of the same
run. The three shorter windows are the sandbox settings. The last row
uses the four-patch layout with εᵣ = 6 and an 8 mm substrate.

| Board | 6–10 | 12–20 | 24–40 | 28–60 |
|---|---:|---:|---:|---:|
| Patch pair | 0.2630 | 0.2370 | 0.0347 | 0.0011 |
| Four patches | 0.4482 | 0.2183 | 0.0358 | 0.0109 |
| Four patches, thicker dielectric | 0.2956 | 0.1460 | 0.0529 | 0.0225 |

These are sensitivity measurements without a pass threshold. Ringing
persists especially in the lossless dielectric. The longer record is
itself finite and has the same mesh and boundaries. Agreement does not
establish convergence to the continuum or to measured antenna data.

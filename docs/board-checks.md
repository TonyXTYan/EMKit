# Board solver checks

Run `node --test tests/board-physics.test.mjs` from the project root. These
[tests](../tests/board-physics.test.mjs) also run with `npm test`. The values
below were measured with Node 24.22.3. Fields and material coefficients use
binary32 storage. The independent calculations use binary64 arithmetic.
See [radio verification](radio-verification.md) for the exact sparse-matrix
checks and the lossless bulk mode proof.

## An oblique wave on the Yee grid

For a homogeneous dielectric of relative permittivity εᵣ and unit relative
permeability, let **k** be the phase advance in radians per cell. Define
sᵢ = sin(kᵢ/2), **u** = **s** / |**s**| and S = cΔt/Δx = 0.55. A staggered
first difference of a plane wave multiplies its amplitude by 2i sin(kᵢ/2).
The corresponding temporal difference gives the positive-frequency branch

> Ω = ωΔt = 2 asin(S |**s**| / √εᵣ).

Choose a unit **E** perpendicular to **u** and set Z₀**H** = √εᵣ **u** × **E**.
The test evaluates cos(**k**·**r** − nΩ + 0.31) at the actual edge and face
centres, in cell units. The magnetic field lags the electric sample by half
a time step. Starting from the analytic wave, both JavaScript and WebAssembly
SIMD advance ten steps. Three interior points remain outside the influence
of the truncation. Each backend compares 180 component samples per wave
with a 2 × 10⁻⁶ absolute tolerance in units of peak electric amplitude.

| Mode | **k** | εᵣ | Ω | Worst error on both backends | Component, offset and step |
|---|---|---:|---:|---:|---|
| TMz | (0.90, 0.57, 0) | 1 | 0.57771617 | 1.37 × 10⁻⁷ | Z₀H_y (−2, 1, 0), 9 |
| 3D | (0.84, −0.47, 1.18) | 2.25 | 0.54043886 | 2.17 × 10⁻⁷ | Z₀H_y (1, −2, 2), 7 |

These checks target the discrete dispersion relation. Resolving continuum
wavelengths and thin substrate features still requires mesh refinement.
The tests do not exercise a GPU.

## Reflection and decay

The vacuum TMz test starts with E_z = exp(−r²/18), r in cells from the grid
centre, and zero magnetic field. It records the largest absolute central
electric field over steps 111–300. A second diagnostic sums E_z² + (Z₀H_x)²
+ (Z₀H_y)² over the grid and divides the value at step 300 by its initial
value. The time staggering allows this squared norm to oscillate.

| Boundary | Late peak, initial peak = 1 | Remaining squared norm |
|---|---:|---:|
| Undamped rim | 0.09407 | 1.01252 |
| Ten-cell sponge | 0.003475 | 8.40 × 10⁻⁶ |

The undamped test requires a late peak above 0.05 and a final norm ratio
between 0.9 and 1.1. The sponge must reduce the late peak below one tenth
of the undamped value and the norm ratio below 10⁻⁴. The centre signal includes
the pulse tail and reflections from several sides. This comparison gives no
single-angle reflection coefficient.

## Conductors and excitation

- A normal magnetic impulse on an interior cell and a corner cell tests
  all four bordering tangential electric edges, at the ground and top
  planes. A perfect conductor keeps them exactly zero. Exposed values
  agree exactly after binary32 rounding with ±S/ε_eff. For the εᵣ = 4
  substrate, the dielectric occupies half the edge dual area at a planar
  interface and a quarter on the outer rim.
- A 5.8 GHz drive spans three 2 mm cells between ground and copper. Summing
  E_z Δx along the gap during the first 12 steps of the sinusoidal rise
  gives a maximum error of 1.38 × 10⁻⁹ V against a 10⁻⁸ V tolerance. In
  TMz, a feed inside a fully filled conductor instead moves to the nearest
  free node outside the board. The test checks both the old and new nodes.
- A 6 GHz Gaussian-windowed line source in vacuum and a probe 12 cells
  away straddle the board centre. Adding one column of conducting cells
  across the board reduces the peak through step 175 from 98.47 V/m
  (step 127) to 0.317 V/m (step 162). The bare peak must exceed 50 V/m
  and the screened peak must stay below 2% of it. The centre of the
  conductor stays at zero throughout. The squared norm sampled every
  40 steps remains finite. By step 480 its fraction of the sampled
  maximum is 9.40 × 10⁻⁷ bare and 2.61 × 10⁻⁷ screened, both below 10⁻⁵.

These are finite-duration regression checks for the specified grids, feeds
and observation windows. They do not establish long-time stability for
arbitrary layouts, antenna efficiency, impedance matching or measured
shielding performance.

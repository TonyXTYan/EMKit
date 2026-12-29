# Worked examples

Use Node 22 or later from the repository root. The JavaScript examples
need no installation. Run `npm run examples` for all eight commands below,
or choose one observable and compare it with an independent prediction
before adding geometry or more materials.

| Question | Command | What to check |
| --- | --- | --- |
| How much light passes an analyser? | `npm run example` | [Quarter-wave plate](../examples/beam-stress.mjs), half the incident flux |
| What charge does a box enclose? | `node examples/gauss-box.mjs` | [Six signed face fluxes](../js/README.md#a-six-face-check) |
| Does a pulse agree with a frequency sweep? | `node examples/dispersive-slab.mjs` | [Material and layer conventions](../js/docs/fdtd.md) |
| Which waves exchange energy? | `node examples/nonlinear.mjs` | [Three independent model comparisons](../js/docs/nonlinear.md) |
| Can a slab fit reproduce the data? | `node examples/metamaterials.mjs` | [Material closures and diffraction](../js/docs/metamaterials.md) |
| Can we recover a negative refractive index? | `node examples/volume.mjs` | [Calibrated travelling waves](../js/docs/ports.md) |
| Which dielectric fits two traces? | `node examples/inverse.mjs` | [Constrained inverse design](../js/docs/inverse.md) |
| Can we resolve 10 nm of travel? | `node examples/optical-bench.mjs` | [Laser, filter and Michelson](optical-bench.md) |

## Recover a negative index

Place a 10 mm slab in vacuum. Use the [same damped Drude law](../examples/drude-slab.mjs)
for the relative permittivity and permeability. For the dimensionless
frequency $u=f/(5\,\mathrm{GHz})$, the passive material has

$$
\varepsilon_r=\mu_r=1-\frac{2}{u^2-i\,0.08u}.
$$

With $\exp(+i\omega t)$ and a forward wave proportional to $\exp(-ikz)$,
the matched solution has $Z/Z_0=1$ and $n=\varepsilon_r$. Its negative
imaginary part attenuates the wave, while its negative real part reverses
phase progression. Normal-incidence reflection vanishes in the continuum.
The predicted transmitted power fraction is
$T=\exp(2k_0d\,\operatorname{Im}n)$ for thickness $d$ in metres.

The [3D experiment](../examples/volume.mjs) uses one periodic sample in
each transverse direction because the plane wave and slab are uniform
there. Electric samples at each interface have half the bulk oscillator
strength. The magnetic samples sit half a step into each layer.
Two opposite illuminations and vacuum reference runs yield the four
complex scattering amplitudes. The inverse uses branch zero because the
model phase stays within $(-\pi,\pi)$ at all three frequencies.

| Frequency | Retrieved index at 0.25 mm spacing | Transmitted power fraction |
| --- | --- | ---: |
| 4 GHz | $-2.09423-0.30948i$ | 0.59518 |
| 5 GHz | $-0.98732-0.15899i$ | 0.71661 |
| 6 GHz | $-0.38277-0.09218i$ | 0.79307 |

Halving the grid spacing from 0.5 mm to 0.25 mm reduced the worst
complex index error from 0.000751 to 0.000188 or less. The
[regression](../tests/drude-slab.test.mjs) requires at least a 3.9-fold
improvement. This benchmark checks retrieval for a prescribed constitutive
law. A patterned sample needs separate evidence of homogenisation.

## Replace the slab with metal patterns

Run `node examples/volume.mjs --cells`. This takes longer because the
fields now vary across a 16 × 16 transverse grid. The [geometries](../js/docs/unitCells.md)
repeat every 3.2 mm along x and y. Each calculation takes 4,000 steps,
measures both directions and reports the signed power residual $1-R-T$.
The conducting patterns and dielectric spacer have no material loss.

| Sample at 30 GHz | Incident E | Transmitted fraction | Interpretation |
| --- | --- | ---: | --- |
| Continuous wire along x | x | 0.1081 | The field drives current along the wire. |
| Same wire | y | 0.9810 | Rotating the polarisation changes the permitted current path. |
| Split ring in xz | x | 0.8779 | The gap faces +z. Inspect both reflection amplitudes. |
| Perforated films | x | 0.000132 | A very weak transmitted signal makes phase retrieval sensitive. |

At 20 GHz the ring's power residual is below $6\times10^{-7}$ in
magnitude, yet $|S_{11}-S_{22}|$ is about 1.76. The symmetric inverse
rejects this sample. Reciprocity constrains transmission, while
reflection can differ on the two sides. For the aligned perforated
films the example shifts the reference planes to the sampled tangential
edges. Moving those planes changes the reflection phases.

These are coarse numerical examples. A two-cell gap warrants refinement.
Check geometry, spacing, padding, record length, all propagating orders
and the [index branch](../js/docs/effective.md) before assigning physical
significance to a feature. For an isolated radiator use a
[closed Huygens surface](../js/docs/nearFar.md) instead of periodic ports.

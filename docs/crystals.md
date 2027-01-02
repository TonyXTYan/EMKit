# Classical waves in nonlinear crystals

[`js/crystals.js`](../js/crystals.js) calculates dispersion, the direction of propagation,
three-wave phase matching and second-harmonic generation in four transparent crystals.
It is the classical part of [QMKit's crystal model][source]. The photon-pair spectra,
probabilities and rates stay in QMKit.

## A 1.064 µm beam in periodically poled KTP

Choose the grating period for collinear phase matching at 40 °C and estimate how much
of a 3 W beam emerges at 0.532 µm. Run this as a JavaScript module from the repository root.

```js
import { modelDomain, matchPeriod, cut, turn, doubleBeam } from "./js/crystals.js";

const options = { crystal: "ktp", type: "0", temperature: 40 };
const fundamental = 1.064;
const pump = fundamental / 2;    // The highest frequency has the shortest wavelength.
const domain = modelDomain("ktp", { wavelengths: [fundamental, pump], temperature: 40 });
if (domain.wavelength !== "within") throw new RangeError("Check the wavelength fit");

const period = matchPeriod(options, { pump });   // 8.99655 µm at 25 °C
const sample = cut({ ...options, period });
const deltaK = sample.mismatch(turn(pump), turn(fundamental));
const beam = doubleBeam(sample, { fundamental, length: 8000, waist: 40, power: 3 });
console.log(period, deltaK, beam.share);          // about 8.99655, 0 and 0.01190
```

Here `share` is the fraction of incident power converted. A focused beam may convert
most efficiently at a small nonzero mismatch. The result carries no output phase.

## Material data and conventions

| Key | Principal indices | Wave types | Fit wavelengths in µm | Temperature scan in °C | Source of indices |
| --- | --- | --- | --- | --- | --- |
| `bbo` | o, e | I, II | 0.188–5.2 | none | Tamošauskas et al., *Opt. Mater. Express* 8, 1410 (2018) |
| `kdp` | o, e | I, II | 0.214–1.53 | none | Zernike, *J. Opt. Soc. Am.* 54, 1215 (1964) |
| `ktp` | x, y, z | 0, II | 0.43–3.54 | 20–150 | Kato and Takaoka, *Appl. Opt.* 41, 5040 (2002), with [Emanueli and Arie](https://doi.org/10.1364/AO.42.006661) for temperature |
| `mgln` | o, e | 0 | 0.5–4 | 20–200 | [Gayer et al.](https://doi.org/10.1007/s00340-008-2998-2) including the 2009 erratum, 5% MgO in lithium niobate |

`crystals` holds the records. `index(crystal, polarisation, wavelength, temperature = 25)`
returns a principal index. The BBO, KDP and KTP x fits have no temperature correction.
See [QMKit's material notes][materials] for the expansion and nonlinear coefficients.

**Check every wavelength** with `modelDomain`. Positive wavelengths outside the recorded
interval give `outside`. The formulas still run, so a finite result can be an extrapolation.
At a pole or a negative squared index the result may be non-finite. The interval includes
both endpoints. An empty list gives `unknown` and invalid wavelengths give `unavailable`.
The temperature ranges are teaching lab settings only. `temperatureFit` remains `unknown`
and `uncertainty` is `null`. A temperature scan cannot establish specimen calibration.

- Use vacuum wavelengths and lengths in µm, angular frequencies in rad/fs, wave vectors in
  rad/µm and angles in radians. `turn` converts either way using $2\pi$ times `LIGHT` in µm/fs.
  Use the phase convention $\exp(i(\mathbf{k}\cdot\mathbf{r}-\omega t))$ and propagation along laboratory $+z$.
- `cut(options)` constructs a `Cut`. For a uniaxial material the optic axis is
  $(\sin\theta,0,\cos\theta)$, with `angle` $\theta$ defaulting to $\pi/2$. In KTP the laboratory z direction
  is crystal x, laboratory x is crystal z and y stays y. The model treats the two
  branches near crystal x as y and z. It ignores `angle` for KTP.
- `sample.wave(mode, omega)(kx, ky)` gives forward $k_z$. Use o/e or, for KTP, y/z.
  A negative radicand for a non-propagating wave gives `NaN`. Complex evanescent waves
  are outside the model. `outside(q, omega)` gives the angle in vacuum or `NaN` for
  no real exit angle. `sideways(angle, omega)` maps back to the transverse component.
- `sample.k(mode, omega)` is the axial wave number. `fallBy(sample.fall(mode, omega), x, y)`
  evaluates $k_z(0,0)-k_z(x,y)$ without subtracting nearby roots. `scaled(coefficients, b)`
  changes the arguments from $(x,y)$ to $(bx,by)$ in the original coordinates.
- `sample.index`, `groupIndex`, `dispersion` and `walkOff` take a mode and wavelength.
  They give the axial effective index, $c\,dk/d\omega$, $d^2k/d\omega^2$ in fs²/µm and the signed
  angle with tangent $-\partial k_z/\partial k_x$. The last three use finite differences. Check that the
  neighbouring frequencies used by the differences also lie in the fit.

## Phase matching and power

The names follow [the source][source]. The pump is the highest-frequency wave even
when it is the **output** of doubling. `sample.mismatch(p, s, q, other)` takes angular
frequencies $p>s>0$ and two transverse vectors, defaulting to zero for $q$ and $-q$ for
the other. The idler has frequency $p-s$. The result is the longitudinal difference

$$
\Delta k=k_p-k_s-k_i-mG.
$$

For a finite `period` specified at 25 °C, $G$ is $2\pi$ divided by
the thermally expanded period. The sign $m$ comes from `sample.order(pump, signal)`
at the requested vacuum wavelengths and stays fixed as transverse angles vary.
Without poling, $m$ and $G$ vanish.

`matchAngle`, `matchPeriod` and `matchTemperature` take options and vacuum **wavelengths**
`{ pump, signal = 2 * pump }`. Angle and temperature searches bisect sign changes in
60 intervals over $[0.01,\pi/2]$ and 40 over the scan range respectively. They return
the first root found or `null` and can miss tangencies or close roots. The period uses
the magnitude of the bare mismatch and gives `Infinity` at an exact zero. For a poled
crystal the search solves $|k_p-k_s-k_i|-G=0$, so a switch of preferred order
cannot by itself produce a root. `matching(Δk * length / 2)` gives
the normalised sinc amplitude for an even crystal. The optional profile `"gauss"`
uses a Gaussian with matching second moment.

- `double(sample, { fundamental, length, intensity, d })` returns the plane-wave power
  fraction from fourth-order Runge–Kutta integration of the two coupled amplitudes
  with depletion of the fundamental. Intensity is in W/cm². Only types 0 and I are supported.
  Optional `d` is the effective coefficient in pm/V including poling. Defaults are
  14.6 for KTP and 25 for MgO-doped lithium niobate, multiplied by $2/\pi$ for poling.
  Supply `d` explicitly for BBO and KDP. With $\Delta k = k_2-2k_1-G$ and the
  stated carrier convention, the internal second-harmonic source carries
  $\exp(-i\Delta k z)$. The weak-amplitude test compares it with the integral
  of this phase factor; the public function still returns power only.
- `doubleBeam` uses power in W and the central $1/e^2$ intensity radius in µm. It returns
  the peak intensity `inside` in W/cm² and the undepleted estimate `weak` using
  [Boyd and Kleinman's integral][doubling] `focusing(sharp, miss)`. Here `sharp` equals $L/(2z_R)$
  and `miss` equals $-\Delta k\,z_R$ for the in-crystal Rayleigh length $z_R$. The corrected fraction
  `share = given(weak)` averages the matched plane-wave solution over a Gaussian beam.
  Treat this as an estimate for tight focusing or appreciable mismatch.
- Both models assume monochromatic light without absorption. The centred focus model
  neglects walk-off. [QMKit's comparisons][comparisons] report a KTP optimum at 62 °C
  against 33 °C measured, and in another case 2.1 W against 0.8 W measured.
  These examples show why a specimen needs independent characterisation.

Unsupported modes, nonpositive wavelengths or waists, negative lengths, intensities
or powers and non-finite integration inputs raise `RangeError`. Zero length or zero
incident power gives zero conversion. To bound synchronous work, `double` and `focusing`
reject requests above 1,000,000 integration steps instead of coarsening their grids.

## Reproducing the checks

Run `node --test tests/crystals.test.mjs`. The [37 reference rows](../tests/reference/crystals.json)
come from [QMKit's independent Python calculation][reference]. It evaluates the original
index fits, finds the roots of the wave-equation determinant and uses 200,000 midpoint
steps for the coupled amplitudes. The focusing check integrates the original coordinate
on 40,000 midpoints independently of the transformed Simpson rule.

| Quantity | Tolerance | Largest observed difference, Node 24.22.3 binary64 |
| --- | --- | --- |
| Principal index, relative | 1e−12 | 2.23e−16 |
| $k_z$, relative | 1e−8 | 2.11e−14 |
| Angle, rad | 1e−9 | 1.91e−14 |
| Period, relative | 1e−10 | 2.23e−16 |
| Temperature, °C | 1e−6 | 4.06e−11 |
| Group index, relative | 1e−7 | 4.21e−10 |
| Plane-wave power fraction, absolute | 2e−5 | 7.80e−10 |
| Focusing integral h, relative | 3e−5 | 3.10e−7 |

These differences are rounded upwards for the selected cases. The KTP rows with a
0.405 µm pump deliberately exercise extrapolation. They check formula parity only.

[source]: https://github.com/TonyXTYan/QMKit/blob/f33b0c1b81ca7e1accac5d2112fbfa56886a59ac/js/crystals.js
[materials]: https://github.com/TonyXTYan/QMKit/blob/f33b0c1b81ca7e1accac5d2112fbfa56886a59ac/docs/spdc.md#the-crystals
[doubling]: https://github.com/TonyXTYan/QMKit/blob/f33b0c1b81ca7e1accac5d2112fbfa56886a59ac/docs/laser.md#light-of-half-the-wavelength
[comparisons]: https://github.com/TonyXTYan/QMKit/blob/f33b0c1b81ca7e1accac5d2112fbfa56886a59ac/docs/laser.md#against-real-lasers
[reference]: https://github.com/TonyXTYan/QMKit/blob/f33b0c1b81ca7e1accac5d2112fbfa56886a59ac/tests/symbolic/spdc.py

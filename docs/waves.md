# Complex waves and verification

Start with the [flat lens](slab.md), [programmable reflector](metasurface.md)
or [poled crystal](poling.md). In each lab **Share** saves the physical
settings in the link, including painted phases or domains. Copy the iframe
for a lesson or save a PNG of the main plot. **Reset** clears the scene
and retains display preferences. Scene data stays in the URL fragment.
To host the guides and embeds together, run `npm run pages` and serve
`dist/` over HTTP.

## What travels through a Fourier transform?

A sinusoid can pick up a phase without changing amplitude. A mixture of
sinusoids can change shape dramatically when each rotates by a different
angle. The [wave engine](../js/waves.js) separates periodic samples into
components, multiplies the components by a complex transfer function and
recombines them. A spatial spectrum can describe a beam. A time spectrum
can describe a pulse.

For samples $f_j$ with spacing $h>0$, use

$$F_k=\sum_{j=0}^{N-1} f_j e^{-2\pi i j k/N},
\qquad g_j=\frac{1}{N}\sum_{k=0}^{N-1} H_k F_k e^{2\pi i j k/N}.$$

The signed angular frequency is $2\pi k/(Nh)$ for $k<N/2$ and
$2\pi (k-N)/(Nh)$ otherwise. The Nyquist bin of an even transform is
negative. The units are radians per unit of the sampled coordinate.

| Lab | Phase and coordinates | What to measure |
| --- | --- | --- |
| Slab | exp(+iωt − i**k**·**r**), TE Eᵧ or TM Hᵧ, distances in reference wavelengths | Propagating flux uses the normal admittance. Evanescent terms can restore image detail without carrying normal power individually. |
| Metasurface | exp(+iωt), incident from z > 0, distances in mm, frequency in GHz | Compare angles and normal flux per order. A prescribed mask alone cannot predict dissipation. |
| Crystal | exp(i(kz − ωt)), retarded time in fs, distance in µm | Physical optical detuning has the opposite sign to the engine bin. Integrate both intensity envelopes over time to test energy exchange. |

The engine uses separate real and imaginary arrays for fields. Scalar
complex quantities use pairs in real, imaginary order. The principal
square root of a negative real is positive imaginary. The slab solver
chooses the physical branch separately.

## Try a pure delay

From the repository root, run Node with `--input-type=module` on standard
input. Shift a pulse two samples to the right. The finite window wraps, so
the pulse starts at index 7 and reappears at index 1.

```js
import { frequencyBin, propagate } from "@tonyxtyan/emkit/waves";

const re = new Float64Array(8), im = new Float64Array(8);
re[7] = 1;
const phase = re.map((_, j) => -2 * frequencyBin(j, 8, 1));
propagate(re, im, phase.map(Math.cos), phase.map(Math.sin));
console.log(re.map(x => Math.round(x)));
```

Use finite binary64 inputs and disjoint field buffers of equal length.
The radix-two FFT accepts powers of two from 1 through 2²⁴, subject to
available memory. It updates the fields in place. Transfer buffers use
unshifted bin order and must be separate from the fields. Invalid sizes,
bad bin indices, nonpositive spacing and division by zero raise a
`RangeError`. A zero field is valid. Its phase has no physical meaning.
Zero padding enlarges the periodic window without adding measured detail.
Check window and bandwidth separately when modelling isolated signals.

## What Lean verifies

The companion [spectrum proofs][spectrum] work for every positive N and
prove $\sum_k |F_k|^2 = N \sum_j |f_j|^2$. It follows that propagation
preserves the sum of squares for $|H_k|=1$ and cannot increase it if all
$|H_k|\leq 1$. With a power-normalised temporal envelope in √W and a step
in seconds, multiplying by the step gives sampled energy in joules.
A spatial electric field needs a separate flux calculation.

| Companion physics result | Exact EMKit step |
| --- | --- |
| [DFT, adjoint and norm][spectrum] | [Fourier butterfly](../lean/EMKitChecks/Waves.lean) with a unit twiddle, its reversal and spectral gain |
| [Negative branch and image positions][slab] | [Slab scattering](../lean/EMKitChecks/Slab.lean) with both interfaces and complementary cases |
| [Real-mask symmetry and TE work][sheet] | [Tile sums and load](../lean/EMKitChecks/Metasurface.lean) for binary masks, phase ramps and uniform admittance |
| [Local exchange and depleted phase-matched solution][poling] | [Nonlinear midpoint](../lean/EMKitChecks/Poling.lean) at an exact fixed point and unit linear transfer |

The exact models assume the equations and normalisations in the individual
guides. These proofs do not cover JavaScript execution, FFT index
permutations, rounding, convergence of a particular grating or the accuracy
of a material fit. See also the [other physics checks](physics-checks.md).

## Reproduce the comparisons

```sh
node --test tests/waves.test.mjs tests/slab.test.mjs tests/metasurface.test.mjs tests/poling.test.mjs
(cd lean && lake build && lake env lean CheckAxioms.lean)
```

The [engine tests](../tests/waves.test.mjs) use deterministic complex
signals of lengths 1, 2, 4, 8, 32, 64, 256, 1024, 2048 and 4096.
These are observed maxima rounded upwards on Node 24.22.3 using binary64.
They are sample checks, with the individual guides covering the model errors.

| Comparison | Largest difference | Threshold |
| --- | --- | --- |
| Direct complex sum for the tested lengths through 64, absolute | 7.11 × 10⁻¹⁵ | 10⁻¹³ |
| Parseval balance, relative | 6.11 × 10⁻¹⁵ | 2 × 10⁻¹⁴ |
| Forward then inverse, absolute | 1.42 × 10⁻¹⁵ | 5 × 10⁻¹⁵ |
| Seven-sample circular shift with gain 0.4 on 256 samples, absolute | 1.56 × 10⁻¹⁶ | 2 × 10⁻¹⁵ |

[spectrum]: https://github.com/TonyXTYan/physlib_Electromagnetism/blob/7113b99588ccee6337ffa91c61a780b44ac82032/docs/PhyslibElectromagnetism/Waves/Spectrum.md
[slab]: https://github.com/TonyXTYan/physlib_Electromagnetism/blob/7113b99588ccee6337ffa91c61a780b44ac82032/docs/PhyslibElectromagnetism/Waves/Slab.md
[sheet]: https://github.com/TonyXTYan/physlib_Electromagnetism/blob/7113b99588ccee6337ffa91c61a780b44ac82032/docs/PhyslibElectromagnetism/Waves/Metasurface.md
[poling]: https://github.com/TonyXTYan/physlib_Electromagnetism/blob/7113b99588ccee6337ffa91c61a780b44ac82032/docs/PhyslibElectromagnetism/Waves/Poling.md

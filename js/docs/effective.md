# From a loaded ring to a slab measurement

[effective.js](../effective.js) provides two quasistatic mixture laws, an
aligned magnetic resonator model and a slab inverse. Use SI and the
phasor exp(+iωt) in the sample frame. Relative material parameters have
the form [real, imaginary], with nonpositive imaginary part for loss.

## Tune a magnetic response

Run this ES module from the repository root. A 4 pF load gives a
resonance near 1.388 GHz. At 5% above resonance the permeability along
the ring normal is about −1.527 − 0.453i. The example uses that component
for a normally incident plane wave with H parallel to the ring axis.

```js
import {splitRing, retrieve} from '@tonyxtyan/emkit/effective'
import {multilayer} from '@tonyxtyan/emkit/multilayer'

const ring = splitRing({
  radius: 1e-3, wireRadius: 8e-5, gap: 1e-5,
  pitch: 2.5e-3, capacitance: 4e-12, resistance: 0.5
})
const frequency = 1.05 * ring.resonance
const thickness = 0.01
const mu = ring.mu(frequency)
const slab = multilayer({frequency, layers: [{eps: 2, mu, thickness}]})
const fit = retrieve({...slab, frequency, thickness})
console.log({frequency, mu, recovered: fit.mu, index: fit.index, spacing: fit.spacing})
```

### Circuit and geometry

`splitRing` models a single circular turn with mean radius a, round wire
radius r, cut width g and cubic cell pitch p, all in m. Supply total
series `resistance` R in Ω, optional relative gap `epsilon` (default 1)
and an optional parallel lumped `capacitance` in F (default zero).
The returned quantities follow from the thin-wire external inductance
and a parallel-plate approximation for the gap.

```text
inductance L = μ₀ a [ln(8a/r) − 2]
gapCapacitance = ε₀ ε π r² / g
capacitance C = gapCapacitance + load
resonance f₀ = 1/(2π √(LC))      damping Γ = R/(2πL)     Q = f₀/Γ
filling F = μ₀ (π a²)²/(L p³)
```

For applied field H along the ring axis, the driving emf is
−iω μ₀ π a² H. Divide by R + i(ωL − 1/(ωC)) to obtain current I.
The magnetic moment I π a² per cell volume then gives

```text
μr = 1 + F f²/(f₀² − f² + iΓ f).
```

`mu(frequency)` returns this complex pair. `sweep(frequencies, backend)`
accepts a nonempty Float64Array of positive frequencies in Hz and
returns interleaved pairs. The default `ringBatch(frequencies, resonance,
damping, filling)` normalises each row by its largest frequency before
forming squares. An optional backend can be `createKernels(bytes).ringBatch`
from [kernels.js](../kernels.js). Zero R gives infinite Q. Evaluating
the lossless pole throws.

The geometry guard requires r ≤ a/5, g ≤ r and p > 2(a+r). Accuracy
requires much smaller ratios r/a and g/r, and p well below the wavelength.
`electricalPitch` reports p f₀/c, about 0.0116 here. Check the actual
in-medium wavelength throughout a sweep. The approximation omits
fringing, mutual inductance, electric and magnetoelectric response,
spatial dispersion and frequency dependence of losses. It predicts
only the magnetic component normal to the loop. A negative component
alone cannot establish negative refraction. The high-frequency limit
of this lumped response lies outside its intended band.

## Spherical mixtures

`maxwellGarnett({host, inclusion, fraction})` and `bruggeman` accept
finite, passive, nonzero relative parameters h and i as real numbers
or complex pairs. Use the inclusion volume fraction f in [0,1].
Both return a complex pair x. With D(a,b) = (a−b)/(a+2b),

- Maxwell–Garnett sets D(x,h) = f D(i,h). Solving gives
  x = h [i+2h+2f(i−h)] / [i+2h−f(i−h)]. Collective poles throw.
- Bruggeman sets (1−f) D(h,x) + f D(i,x) = 0, treating both species
  symmetrically. Write B = (2−3f)h + (3f−1)i. The two roots are
  [B ± √(B²+8hi)]/4. Their product −hi/2 avoids subtractive cancellation.
  Select the root with lower imaginary part. For two real roots add
  the same infinitesimal loss to each constituent. The first-order
  shifts are proportional to 1 ± [B+4(h+i)]/√(B²+8hi), fixing the sign.

The endpoints return the pure constituent. Both laws neglect retardation
and resolved microstructure. The first treats isolated dipolar spheres
in a host. The second approximates a self-consistent local environment.
Opposite-sign constituents can yield a complex Bruggeman root even when
both inputs are real. This limiting-absorption result does not quantify
microscopic heat dissipation.

## Which index did the slab measure?

`retrieve({reflection, transmission, frequency, thickness, branch, indexHint})`
assumes a homogeneous symmetric reciprocal slab with **vacuum on both
sides**, normal incidence and reference planes at its faces. Use complex
electric amplitudes r and t, frequency in Hz and positive thickness d
in m. Port delays, unequal external media and bianisotropy invalidate
this inverse. The algebra follows by summing internal reflections.

```text
Z² = [(1+r)²−t²] / [(1−r)²−t²]
p = t / [1−r(Z−1)/(Z+1)] = exp(−i n 2π f d/c)
n = [branch − arg(p)/(2π) + i ln|p|/(2π)] c/(f d)
εr = n/Z                         μr = n Z
```

Select nonnegative real impedance and, for reactive roots, the decaying
wave. The result includes `impedance` relative to vacuum, `propagation`
p, `index`, `eps`, `mu`, integer `branch` and real branch `spacing`
c/(f d). Branch zero is the default. Alternatively, supply a real
`indexHint` to pick the nearest real index, for instance from a previous
well-resolved frequency. A coarse scan can jump branches. Even if the
returned `passive` flag holds for both parameters, several branches can
remain plausible. At d = 0.75 c/f, matched indices 1.5 and −2.5 produce
the same r and t.

Zero transmission, unresolved impedance near a half-wave degeneracy,
active symmetric port data or invalid inputs throw. Very small nonzero
transmission may have an algebraic inverse while remaining unusable
under measurement noise.

## Numerical checks

Run `node --test tests/effective.test.mjs`. [The tests](../../tests/effective.test.mjs)
use Node 24.22.3 binary64 arithmetic. Maxima below are absolute.

| Check | Observed below | Test limit |
| --- | ---: | ---: |
| Maxwell–Garnett dipole residual over 101 fractions | 8.19 × 10⁻¹⁵ | 2 × 10⁻¹³ |
| Bruggeman mean polarisation over the same fractions | 2.16 × 10⁻¹⁶ | 2 × 10⁻¹³ |
| Relative parameter recovery from five independent multilayer cases | 8.10 × 10⁻¹⁶ | 3 × 10⁻¹³ |
| Direct RLC current versus ring sweep from 0.5 f₀ to 1.5 f₀ | 1.97 × 10⁻¹³ | 2 × 10⁻¹² |

The suite also checks evanescent transmission after 100 decay lengths.
[Lean checks](../../lean/EMKitChecks/Effective.lean) cover the exact
retrieval algebra, root product and ring scaling. PhyslibElectromagnetism's
`Metamaterials.Effective` proves the spherical balances, passive ring sign
and phase periodicity. Neither the algebra nor these fixtures establish
the homogenisation accuracy of a specific fabricated device.

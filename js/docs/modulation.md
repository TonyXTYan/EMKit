# Directional frequency conversion and tunable resonators

[modulation.js](../modulation.js) models matched travelling-mode resonators
coupled to a guide. A prescribed travelling bias converts a carrier to
sidebands and can change transmission when the incident port is reversed.
A separate stationary Kerr calculation finds resonance shifts produced by
stored energy. Both use exp(+iωt) in the device frame.

## Reverse the signal with the bias held fixed

Run this ES module from the repository root. Two sites have the same
1 GHz resonance. Their 2 MHz tuning signals differ by a quarter cycle.
The forward carrier carries about 72.06% of incident power and the reverse
carrier about 21.16%. The other power appears in sidebands in this lossless,
symmetrically detuned example.

```js
import {modulatedChain, kerrResonator} from '@tonyxtyan/emkit/modulation'

const chain = {
  frequency: 1e9, resonance: 1e9, external: 1e6,
  modulation: 2e6, depth: 1e6, phases: [0, Math.PI/2],
  delay: 125e-9, orders: 12
}
for (const reverse of [false, true]) {
  const r = modulatedChain({...chain, reverse})
  console.log({reverse, carrier: r.carrier, converted: r.converted, edge: r.edge})
}
const driven = kerrResonator({
  frequency: 1.003e9, resonance: 1e9, external: 5e5, loss: 5e5,
  inputPower: 2*Math.PI, shift: 3e12
})
console.log(driven.states.map(s => [s.energy, s.stable]))
```

## Floquet scattering

`modulatedChain` launches a unit photon-flux carrier at `frequency` f.
The `phases` array specifies the bias of each physical site in radians,
ordered left to right. Set `reverse: true` to illuminate from the right
without changing the applied modulation. Site j has resonance

```text
fⱼ(t) = resonance + depth cos(2π modulation t − phases[j]).
```

All frequencies are in Hz. The peak shift `depth` is nonnegative.
The positive `external` and nonnegative `loss` (default 0) are amplitude
decay rates divided by 2π. Their sum κ is the amplitude linewidth in Hz,
equal to half the power linewidth. Let η = external/κ. The guide delay
between consecutive sites is `delay` seconds, default zero, and acts as
exp(−i 2π fₙ delay) at fₙ = f + n modulation.

For incident envelope x and scaled internal field z, temporal coupled-mode
theory gives dz/dt = 2π κ [x − z] − i 2π [f−fⱼ(t)] z and output y = x − 2ηz.
Expand in exp(i 2π n modulation t). With β = depth/(2κ) and φ the site
phase, the frequency-domain system is

```text
[1 + i(fₙ−resonance)/κ] zₙ − iβ [exp(−iφ) zₙ₋₁ + exp(iφ) zₙ₊₁] = xₙ .
```

Multiplying order n by exp(i n φ) makes both off-diagonals −iβ.
The default tridiagonal elimination takes linear work in the number of
orders. To compare a dense solve, supply `solve: solveComplex` from
[scattering.js](../scattering.js) or `solve: createKernels(bytes).solveComplex`
from [kernels.js](../kernels.js). For accelerated tridiagonal solves
pass `floquet: fast.floquet` or spread the kernel instance. This takes
precedence over `solve`. The SIMD lanes eliminate opposite ends of the
harmonic ladder towards the carrier. The same pivots serve all sites.
The dense and SIMD options check a 64 MiB exchange budget.

The input `orders` N retains −N through
+N inclusive, with N = 8 by default. All retained fₙ must be positive.

The output `orders` array lists `order`, `frequency`, complex `amplitude`,
`photonFraction` and `powerFraction` for each outgoing harmonic.
Normalisation is relative to the incident carrier.

- `photonThroughput` sums |yₙ|² at the exit. `photonLoss` sums
  4η(1−η)|zₙ|² over sites and orders. Their sum is one in the exact
  finite system, since the detuning and modulation matrix is Hermitian.
  `residual` is one minus that sum.
- Weight each photon fraction by fₙ/f for power. `carrier` and
  `converted` are the zero order and all other output orders.
  `throughput` is their sum. `absorbed` includes intrinsic dissipation
  in all sites. `work` = throughput + absorbed − 1 measures the power
  supplied by the modulation. A negative result returns energy to the bias.
- `edge` is the largest β|z±N| at any site. It measures forcing of
  the first omitted channel. Increase N and compare complex amplitudes.
  Photon balance can hold even on a badly truncated mesh.

The directional effect comes from interference between direct and
frequency-converted return paths. Swapping the bias progression swaps
the measured carrier powers in the example. Removing the drive or
setting equal site phases restores equal carrier transmission. This
device redistributes frequency. To reject reverse power at a signal
port, the receiver must also reject sidebands.

The model assumes no reflections, independent counterpropagating modes,
a frequency-independent coupler and a prescribed real bias. Keep linewidth,
tuning excursion, modulation and occupied bandwidth small relative to
the carrier and far from other resonances. There is no bias depletion,
parametric pair production or coupling to negative frequencies.

## Static Kerr shift and bistability

`kerrResonator({frequency, resonance, external, loss, shift, inputPower})`
uses the same linewidths, a signed shift in Hz/J, and incident power in W.
The resonance changes by shift times stored energy U. Stationarity gives

```text
Umax = η inputPower / (π κ)      d = (frequency − resonance)/κ
s = shift Umax / κ               x = U/Umax
x [1 + (d − s x)²] = 1          t = 1 − 2η/[1 + i(d − s x)] .
```

For s ≠ 0 the [driven-ring solver](resonator.md) uses intensity |s|x,
detuning sign(s)d and squared drive |s|. It rejects two distinct folds
that fall within the same rounding tolerance near the cusp. In terms of
the original variable this partitions [0,1] at the real stationary points
(2d ± √(d²−3))/(3s) when present, then bisects the monotone intervals.
`states` lists the roots in order of increasing `energy` in J with
`effectiveResonance` in Hz, complex `transmission` t, `outputPower` and
`absorbedPower` in W. Zero drive gives zero energy and the linear response.
Invalid inputs and nonpositive shifted resonances throw.

The linearised dynamics have a negative trace and determinant proportional
to 1 + (d−sx)(d−3sx). Its sign determines `stable`, with null marking
a marginal slope within 10⁻¹⁰. At d = s = 3 in the example the two
stable energies are 0.127322 and 1 µJ with an unstable root at 0.872678 µJ.
Drive history determines the realised branch. This instantaneous single-mode
model omits thermal drift and simultaneous periodic tuning. Static Kerr
bistability alone does not demonstrate nonreciprocity.

## Convergence

Run `node --test tests/modulation.test.mjs`. The [independent calculation](../../tests/modulation.test.mjs)
substitutes z(t) = v(t) exp(i depth/modulation sin(2π modulation t − φ))
in the time equation. The derivative cancels the modulation and leaves a
stationary Lorentzian filter. A 128-sample periodic grid supplies reference
amplitudes. The case uses a 1.0007 GHz input, three sites, 200 kHz
intrinsic linewidth contribution and 2.7 MHz tuning. With Node 24.22.3
binary64 arithmetic the net bias work converged to −0.00022011721 of
incident power.

| Retained orders | Maximum amplitude error below | Edge below |
| --- | ---: | ---: |
| ±2 | 0.0626 | 0.203 |
| ±4 | 4.50 × 10⁻⁴ | 0.0153 |
| ±8 | 4.35 × 10⁻⁸ | 3.38 × 10⁻⁶ |
| ±16 | 3.95 × 10⁻¹⁶ | 4.63 × 10⁻¹⁶ |

Both dense and tridiagonal errors must be below 4 × 10⁻¹³ at ±16.
The three analytic Kerr roots agreed within 3.34 × 10⁻¹⁶ µJ against
a limit of 10⁻¹³ µJ. [Lean checks](../../lean/EMKitChecks/Modulation.lean)
cover the phase gauge, elimination and cubic cuts. PhyslibElectromagnetism's
`Metamaterials.Modulation` proves photon balance, two-path interference
and the three-branch factorisation. The numerical checks measure errors
separately from these exact identities.

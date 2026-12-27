# Coherent multilayer scattering

Use [multilayer.js](../multilayer.js) for a planar isotropic stack illuminated
from the left. This example builds six high-index and low-index quarter-wave
pairs in vacuum at 10 GHz. Probe the centre of the first layer.

```js
import { multilayer } from "@tonyxtyan/emkit/multilayer";

const frequency = 10e9;
const wavelength = 299792458 / frequency;
const layers = Array.from({length: 6}, () => [
  {eps: 4, thickness: wavelength / 8},
  {eps: 1, thickness: wavelength / 4}
]).flat();
const stack = multilayer({frequency, layers, angle: 0, polarisation: "TE"});
console.log(stack.R, stack.T, stack.A, stack.residual);
console.log(stack.field(0, wavelength / 16));
```

## Conventions and inputs

Use the right-handed laboratory frame with layer normal +z and plane of
incidence xz. The forward convention is exp(+iωt − ik·r). Frequency is
in Hz, angle in radians from the incident normal towards +x, and positive
thickness in metres. Incidence must be strictly within ±π/2. The default
angle is zero. TE uses Eᵧ and H = −Z₀ Hₓ. TM uses Eₓ and H = Z₀ Hᵧ.
The same tangential electric basis applies to the reflected field. In
particular, both polarisations have r = −1/5 at normal incidence from air
to glass with index 1.5. Here Z₀ is the vacuum impedance. Both state
components are in V/m with unit peak incident tangential E.

The optional `incident` and `substrate` are semi-infinite media. Each
medium and layer may set `eps` and `mu`, the dimensionless relative
permittivity and permeability. Both default to 1. Each accepts a number,
a complex pair [real, imaginary], or a [material record](../materials.js)
evaluated at 2π times the frequency. Use the same oscillator parameterisation
for a magnetic response. Call the solver at each frequency in a sweep.
Choose a positive lossless incident medium, nonzero parameters and passive
layers with nonpositive imaginary parts. Negative real parts are supported.
Treat constant negative values as single-frequency data. A causal broadband
response requires dispersion.

## Solving a stack

Set k₀ = ω/c, u = kₓ/k₀ = n₀ sin θ in the incident medium and
q² = ε μ − u² in each material. Select Im q < 0 for decay into +z or
the sign of q giving positive power for a real propagating root.
The dimensionless admittance is Y = q/μ for TE and Y = ε/q for TM.
In the layer state (E,H), the characteristic matrix from right to left is

$$
M=\begin{pmatrix}
\cos\delta & i\sin\delta/Y \\
iY\sin\delta & \cos\delta
\end{pmatrix},\qquad \delta=k_0 q d.
$$

The engine works with p M, where p = exp(−iδ). Its diagonal is
(1 + p²)/2. For the off-diagonal entries form h = (1 − p²)/(2q).
Multiply h by μ and q²/μ for TE, or q²/ε and ε for TM.
For |δ| below 0.01 use h = i k₀ d p sinc(δ) through sixth order,
including the limit at q = 0. This avoids the growing exponential and
the individual infinite admittance at cutoff.

`scattering` is the flat row-major list [S₁₁,S₁₂,S₂₁,S₂₂] of complex
pairs. It maps incoming tangential E amplitudes at the left and right
planes to outgoing amplitudes there. `reflection` and `transmission`
are S₁₁ and S₂₁. `blocks` includes the transparent input plane, one
scattering block per layer in the incident admittance reference and
the final interface. `cascade(a,b)` connects the right port of a to the
left port of b. The feedback denominator is D = 1 − a₂₂ b₁₁. The solver
rejects |D| ≤ 10⁻¹³ (1 + |a₂₂ b₁₁|) as unresolved. This is a numerical
guard. Narrow resonances still need frequency refinement. Deep attenuation
can round the transmitted amplitude or power to zero.

`transfer` is the product of unscaled characteristic matrices in the same
row order. It excludes both half-spaces. It becomes null if a propagation
factor has magnitude below 10⁻⁷, an entry reaches 10⁷ or the determinant
departs from unity by 10⁻⁸ or more. `layerTransfer` accepts one layer
with `frequency`, `polarisation` and dimensionless transverse index `u`
instead of an angle, and throws on these limits. The determinant check
cannot certify accuracy of a poorly conditioned product.

## Flux and field samples

With unit incidence, R = |r|² and T = Re(Yₛ)|t|²/Y₀. T is flux entering
the substrate, including a lossy substrate. A purely evanescent or grazing
output has zero normal power. At exact grazing, the outgoing amplitude
is interpreted by continuity and a backward excitation there is degenerate.
`faces` gives E, H and Re(E H*)/Y₀ at the successive interfaces.
`field(index,z)` splits the zero-based layer at a local distance z from
its left face and solves for both waves there. In SI, the time-averaged
normal power density is Re(E H*)/(2Z₀).

`absorption` gives each layer's decrease of normal flux. A sums these
fractions. `residual` is 1 − R − T − A. The small signed differences are
left visible, including negative round-off near zero absorption. The model
assumes coherent plane waves, infinite lateral extent and continuous
tangential fields without sheet sources.

## Verification

Run `node --test tests/multilayer.test.mjs`. Node 24.22.3 binary64 results
are compared with [independent reference cases](../../tests/multilayer.test.mjs).

- At λ₀ = 1 m and u = 0.75 the test combines loss, an evanescent gap, a
  negative-index layer and a lossy substrate. Direct characteristic products
  at 80 decimal digits with mpmath 1.3.0 give the reference. The largest
  absolute error over the four complex amplitude components, R and T in
  both polarisations was 3.34 × 10⁻¹⁶, below 2 × 10⁻¹³. Splitting at
  each endpoint reproduced the corresponding face components exactly.
- For 1, 4, 12 and 64 quarter-wave pairs the exact transmittance is
  4s/(1+s)² with s = 4 raised to the pair count. The largest relative
  error was 4.45 × 10⁻¹⁵, below 2 × 10⁻¹². The 64-pair raw transfer
  is withheld while the scattering calculation remains usable.
- Tests also check the Brewster zero, total reflection, critical incidence,
  matched near-grazing incidence, an opaque barrier, a matched Drude
  layer and exponential absorption. The [Lean checks](../../lean/EMKitChecks/Multilayer.lean)
  verify the denominator-cleared cascade and scaled block identities
  in exact arithmetic. They give no floating-point guarantee.

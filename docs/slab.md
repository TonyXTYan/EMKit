# Can a flat slab make an image?

Open the [negative-index lab](https://tonyxtyan.github.io/EMKit/lab/slab/) and choose
**Negative beam shift**. Watch a bright crest advance in vacuum and travel
backwards inside the slab. Energy still passes to the right. The arrows
show the central forward mode's phase vector **k** and energy flow **S**.
The dashed rays are guides. The colours come from a separate wave calculation.

## Try three experiments

1. Set **Beam angle** to 45°. Within the ideal slab the energy ray shifts
   sideways by minus one slab thickness. Select **Compare with vacuum** to
   reverse that shift. A reflected ray would stay on the incident side.
   Negative refraction here has positive normal energy flow and reversed
   transverse energy flow in the layer.
2. Choose **Image through a flat lens**. Drag the orange source vertically.
   Sweep the gold screen through both foci. Drag the triangles at the top to
   move the front face or change the thickness. With source at z = 0,
   front face at a and thickness d > a, an incident ray of slope m = dx/dz
   has x displacement ma at entry. Its slope becomes −m inside and m
   beyond. Its two crossings of the source axis are at z = 2a and z = 2d.
   Check what happens to the second crossing when a exceeds d.
3. Choose **Two emitters · ideal**. These in-phase sources are separated by
   0.34 λ₀. At z = 1 λ₀, the midpoint intensity is about 26.5% of the peak.
   Set **Loss at 10 GHz** to 0.010. The midpoint becomes the peak even though
   about 93.0% of the incident propagating power gets through. Set loss
   to zero and switch off evanescent modes to see why. Vary relative phase
   before drawing any conclusion about resolving two coherent sources.

Use the arrow keys to move the probe by one sample, or Shift and an arrow for
eight. The profile is a linear slice scaled to its own peak. Compare absolute
values with **Probe |U|²**. Wave shows the real part with a compressed colour
scale and slowed animation. Intensity shows 10 log₁₀ |U|² clipped to −40…0 dB.
Phase shows the fixed phasor argument, dark below amplitude 10⁻⁴. Probe phase
is withheld below 10⁻⁸. Both axes are in reference wavelengths λ₀ = c/(10 GHz)
≈ 29.98 mm. Pixel scales can differ between axes.

## Source and material

The model is two-dimensional and invariant along y. Use a right-handed frame
with z to the right, x upwards and y out of the page. The field is the real
part of a phasor times exp(+iωt). Positive kₓ contributes exp(−ikₓx).
U denotes TE electric Eᵧ or TM magnetic Hᵧ in units of one incident emitter's
peak field. Squared scalar amplitude is distinct from normal energy flux.

The incident field at z = 0 is prescribed independently of the reflected
field. A beam centred at x₀ with angle θ and field radius w uses spectral
weights exp[−w²(kₓ − k sin θ)²/4] exp(ikₓx₀), normalised by the sum of the
real envelope weights. An emitter uses θ = 0 and w = 0.14 λ₀ (0.075 λ₀ in
the thin window). The second emitter at larger x receives the selected
additional phasor angle. Each emitter is normalised separately after
truncation. Changing the bandwidth also changes the launch profile.

Both half-spaces are vacuum. The slab is infinite laterally, homogeneous,
isotropic and local. With the constant setting, loss ℓ subtracts iℓ from
both relative material constants. The **Matched Drude model** instead uses

> εᵣ = μᵣ = 1 − 2(1 + g²) / [f(f − ig)], with g = ℓ/2 and f = ν/(10 GHz).

At f = 1 this is −1 − iℓ. The negative imaginary part describes absorption.
Vary frequency to see why the ideal lens condition is narrowband.
A frequency-independent negative constant is a monochromatic comparison.
The experiment makes no prediction about pulses or signal speed.

## Plane-wave solution

Write k = ω/c, u = kₓ/k, p² = 1 − u² in vacuum and q² = εᵣμᵣ − u² in the layer.
The forward factor over distance z is exp(−ikqz). Choose a decaying root
(Im q < 0), or for a real root choose positive normal power Re(q/b) with
b = μᵣ for TE and εᵣ for TM. In vacuum use positive real p or negative
imaginary p. The forward energy direction is proportional to
(Re(u/b), Re(q/b)) in (x,z). The beam arrow omits backward waves and
interference. No transmitted ray angle is given for zero normal power.

With Y = q/b, A = p + Y, B = p − Y and P = exp(−ikqd), both tangential
interface conditions give the multiple-reflection solution

> D = A² − B²P²
>
> r = AB(1 − P²)/D, t = 4pYP/D
>
> U(s) = 2p [A exp(−iqs) − BP exp(−iq(kd−s))] / D.

Here the input is one at the front face, t is referenced to the back face
and s = k(z−a) within the layer. Near cutoff the two travelling terms nearly
cancel. For |qkd| < 0.01 the code divides the determinant by 2qP, then uses
sixth-order series for cosine and sinc, including sinc(0) = 1. At q = 0
this gives the linear field U(s) = t [1 + ipb(kd − s)].
With εᵣ = μᵣ = −1 the exact matched solution gives r = 0 and t = exp(+ikpd).
For propagating modes q = −p. For evanescent modes the growing internal
solution cancels the two exterior decays at z = 2d. This algebraic
steady-state result assumes an ideal surface response.

The displayed reflected and transmitted fractions average |r|² and |t|²
with weights Re(p) times incident spectral power. This compares propagating
flux across one transverse period. Evanescent coupling and source loading
are outside that power budget. Large surface fields can saturate the plot.

## Resolution and checks

The [solver](../js/slab.js) uses a periodic transverse FFT. The standard
window has 1,024 bins spaced in x by λ₀/24 and 289 depth samples over 12 λ₀.
The thin window has 2,048 bins spaced by λ₀/96 and 257 depth samples over
2 λ₀. Only |u| < 1 is used unless the thin window includes evanescent modes
up to |u| = 2.5. Vacuum grazing bins with |1 − u²| < 10⁻¹² are omitted.
The solver rejects vanishing material constants and unresolved surface
poles. The finite band, periodic replicas and sampled surface resonances
can affect profiles. This is no claim of unlimited resolution.

Run `node --test tests/slab.test.mjs`. The [tests](../tests/slab.test.mjs)
use binary64 on Node 24.22.3. Absolute errors use complex magnitude for
amplitudes and radians for angles. The following maxima are rounded upwards.

| Reference | Maximum observed | Tolerance |
|---|---:|---:|
| Matched angles and phase, both polarisations | 4.48 × 10⁻¹⁶ | 2 × 10⁻¹⁴ |
| Quarter-wave glass, Brewster zero and linear cutoff | 1.61 × 10⁻¹⁶ | 2 × 10⁻¹⁴ |
| Near-cutoff continuity, linear limit and power | 4.45 × 10⁻¹⁶ | 2 × 10⁻¹⁴ |
| Continuity and power checks, 720 passive modes | 9.62 × 10⁻¹⁶ | 2 × 10⁻¹³ |
| Matched Drude attenuation at normal incidence | 5.86 × 10⁻¹⁶ | 2 × 10⁻¹⁴ |
| Two image planes, propagating spectrum | 2.84 × 10⁻¹⁶ | 2 × 10⁻¹³ |
| Two-source ideal image, finite evanescent band | 2.23 × 10⁻¹⁶ | 2 × 10⁻¹³ |

These are sample comparisons. [Lean checks](../lean/EMKitChecks/Slab.lean)
verify the four boundary equations after clearing D, plus the matched and
opposite-admittance reductions. They assume a nonzero denominator when
interpreted as ratios and provide no floating-point error bound.

See the [shared Fourier conventions and Lean proofs](waves.md) for the other wave experiments.

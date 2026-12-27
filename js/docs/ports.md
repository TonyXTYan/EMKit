# Scattering from a periodic 3D cell

[The port runner](../ports.js) launches a broadband plane wave into a
[3D Yee grid](volume.md), repeats the experiment in vacuum and moves
the measured scattering parameters to the sample faces. It separates
both tangential polarisations and can measure individual diffraction
orders. Use a second launch from the opposite side to check symmetry
before interpreting a cell as a homogeneous slab.

## Measure a dielectric index

Run this ES module from the package root. The slab is 10 mm thick,
with relative permittivity 2.25 and relative permeability one. It is
uniform across x and y, so one periodic cell in each direction suffices.
The tangential electric samples occupy indices 40 through 49. Place the
two slab faces half a cell beyond the first and last samples.

```js
import {runCell,retrieve} from "./js/ports.js";

const nz = 90, eps = new Float64Array(3*nz).fill(1);
for (let a = 0; a < 3; a++) eps.fill(2.25,a*nz+40,a*nz+50);
const volume = {shape:[1,1,nz],spacing:.001,courant:.5,pml:12,eps};
const run = runCell({volume,faces:[39.5,49.5],frequencies:[4e9,6e9,8e9],
  steps:5000,both:true});
console.table(run.samples.map(({frequency,R,T,A,referenceError,asymmetry})=>
  ({frequency,R,T,A,referenceError,asymmetry})));
console.table(retrieve(run,{indexHint:1.5}).map(s=>
  ({frequency:s.frequency,index:s.index,error:s.error})));
```

The recovered real indices are 1.500880, 1.501985 and 1.503539.
Halving the cell spacing reduces the worst error to 0.000881 or
less. A small power residual alone cannot detect phase dispersion.

## Launch settings

`runCell({volume,frequencies,faces,planes,steps,polarisation,both,orders,pulse,taper,create})`
takes a volume configuration including `shape=[nx,ny,nz]` and cubic
`spacing` in metres. Use the same materials as `createVolume`, at rest.
The runner sets periodic x and y boundaries and convolutional perfectly
matched layers (CPML) in z. The reference uses vacuum with the same
spacing, Courant number and boundary settings. The optional `create`
factory has the same interface as `createVolume`.

- `frequencies` is a nonempty array of positive frequencies in Hz.
  The vacuum waves must be resolved in space and time.
- `faces=[z₀,z₁]` defaults to `volume.faces`. Face, source and port
  positions are in **cells**, increasing along +z. Leave at least six
  vacuum cells on each side between the faces and the CPML. The two
  candidate source planes are at pml+2 and nz−pml−2. The default CPML
  thickness is eight cells.
- `planes=[front,back]` gives integer port indices. They default to
  the midpoints between sources and faces rounded towards the sources.
  Keep the ports, their neighbouring magnetic samples and both outer
  regions in vacuum. Mask dispersive materials to the sample.
- `polarisation` is `"TE"` or `"TM"`. At normal incidence TM means
  x and TE means y. The aliases `"x"` (default) and `"y"` apply there.
  The tangential basis stays fixed on reflection. Use
  `volume.bloch=[px,py,0]` in radians with translations exp(−i p).
  An oblique pulse holds transverse wavevector fixed across the band,
  so its incidence angle varies with frequency.
- `orders` defaults to `[[0,0]]`. Supply distinct integer pairs
  including the fundamental and keep them below spatial Nyquist.
  Example orders for a one-dimensional grating are
  `[[-1,0],[0,0],[1,0]]`. Both polarisations of each open order are
  measured. A closed or grazing fundamental cannot serve as a port.
- `both=true` uses four simulations, sample and reference with each
  launch direction. The default uses just the two +z launches.
- `pulse={frequency,width,centre}` uses Hz and seconds. With
  s = t − centre, add the time derivative of
  exp(−s²/(2 width²)) sin(2π frequency s)/(2π frequency)
  as a soft electric kick with the incident transverse phase. The
  derivative suppresses DC. The frequency defaults to the band midpoint,
  width to the smaller of 0.6 carrier periods and 0.45 divided by the
  frequency span, and centre to eight widths. The kick stops beyond
  nine widths.
- `steps` is a positive integer. The default records to seven widths
  after the peak plus four vacuum grid traversals before the end taper.
  The final `taper` fraction (default 0.2) uses a half cosine w from
  one to zero, weighted by w³(10−15w+6w²). Set zero for a rectangular
  window. The untapered interval must extend at least three widths past
  the pulse centre. Increase the record length for high-Q resonances,
  slow media or near-grazing orders. Repeat with a thicker CPML.

## From the Yee grid to travelling waves

Use peak exp(+iωt) phasors and forward exp(−ik·r). For spacing Δ,
the x component for order m is kₓ = (px+2πm)/(nx Δ) and similarly
for y. The solver uses the symbols of the actual difference equations

> Kⱼ = 2 sin(kⱼ Δ/2)/Δ,   K₀ = 2 sin(ω dt/2)/(c dt)
>
> Kz² = K₀² − Kₓ² − Kᵧ²,   kz = 2 asin(Kz Δ/2)/Δ.

The tangential TM axis is along (Kₓ,Kᵧ) and TE is its positive
90° rotation. At zero transverse wavevector use x and y. The
dimensionless admittance Y is Kz/K₀ for TE and K₀/Kz for TM.
`channel({shape,spacing,bloch,order,dt,frequency})` reports these
axes, wave numbers in rad/m, `open`, `cutoff`, `cosine` = cos(kz Δ/2)
and `admittance`. The longitudinal wavenumber and admittance are null
for closed or cutoff channels.

For independent acquisition use
`monitor({shape,spacing,dt,bloch,planes,frequencies,orders})`.
Call `sample(volume,weight=1)` after every step, then `result()`.
It returns an array of frequency bins with a `channels` array.
Each open channel contains `order`, `polarisation`, `kz`, `flux` and
`front` and `back` pairs of `forward` and `backward` complex amplitudes.
The first snapshot defines electric time zero. Fourier sums use the
positive transverse phase at each actual Yee position and the negative
time phase, divided by the number of transverse samples and sum of
window weights. A stationary real sinusoid over complete cycles has
half its peak phasor in the positive frequency coefficient. This common
factor cancels in scattering ratios.

At a plane take e along the tangential axis and h along the same
axis in −ẑ × (Z₀H), in V/m. Multiply h by exp(+iω dt/2) to undo the
half-step lag. Average the two neighbouring magnetic planes and divide
by cos(kz Δ/2) to centre them. The forward and backward electric
amplitudes are (e ± h/Y)/2. Discrete normal power includes the spatial
cosine from pairing tangential E with the neighbouring H. Thus the
weight `flux` = Y cos(kz Δ/2) enters order-to-order power ratios.
The time-centering factor is common at fixed frequency.

## Calibration, results and retrieval

The result contains `dt`, `steps`, `planes`, `source`, `faces`,
`thickness` in metres, `pulse`, `taper`, `bloch`, `polarisation` and
`samples`. For each frequency the one-sided estimate divides the
outgoing waves by the incident fundamental on the front plane.
With two launches the two measured co-polar incoming vectors form a
2×2 matrix. Right multiplication by its inverse separates illumination
from either side, including residual counterillumination in this pair.
The operation is repeated for the empty reference.

Subtract the empty result for reflection and mode conversion.
Move these amplitudes to the faces with exp(+i(k_in d_in + k_out d_out))
using the corresponding longitudinal wavenumbers and positive vacuum
distances. For co-polar transmission divide by the empty through
coefficient and multiply by exp(−ikz thickness). This retains the
phase through the slab. Power-wave amplitudes include the square
root of the output to input flux-weight ratio.

- `s11`, `s21` are complex [real,imaginary] fundamental reflection
  and transmission. Two launches also return `s22` and `s12`.
  The per-channel entries in `channels` give `r`, `t`, `R`, `T` and,
  when measured, `rBack` and `tBack`.
- `R` and `T` sum forward-experiment powers over the requested open
  channels. `converted` sums power outside the incident channel.
  `A` = 1−R−T is the unaccounted fraction. Inspect `missingOpen`
  against `openOrders`. Missing orders, transient leakage, numerical
  error or other incident channels can all affect A. No clipping is
  applied.
- `reference` is the incident empty-run Fourier magnitude and
  `relativeReference` its ratio to the strongest requested bin.
  `counter` measures the opposite incoming amplitude relative to the
  intended one. `referenceReflection` and `referenceError` are the
  absolute empty reflection and discrepancy from ideal empty through.
  Small incident signals amplify errors. With both launches,
  `asymmetry` = |s11−s22|, `reciprocity` = |s21−s12| and
  `reverseConverted` check the reverse experiment. At nonzero Bloch
  phase, reciprocity in general pairs opposite transverse wavevectors.
- `retrieve(run,{indexHint,branch,tolerance=1e-3})` applies the
  [symmetric vacuum slab inverse](effective.md) per bin. Choose
  a branch integer or an approximate real index. Only normal incidence
  with one open spatial order is supported. Conversion amplitude,
  measured asymmetry and measured transmission difference must stay
  within tolerance. One-sided data leave symmetry and reciprocity as
  assumptions. The inverse additionally checks coherent passivity,
  transmission and impedance degeneracies. Success returns
  `{frequency,ok:true,index,impedance,eps,mu,branch,spacing,propagation,passive}`.
  A rejected bin returns `{frequency,ok:false,error}`. Here `spacing`
  is the index branch interval. A fitted slab does not establish a
  unique bulk medium or a unique logarithm branch.

Invalid geometry, unresolved source bands, singular incident bases or
non-finite fields raise `RangeError`. These vacuum ports exclude guided
and evanescent near-field amplitudes. The pulse formulation assumes a
linear time-invariant sample.

## Checks

Run `node --test tests/ports.test.mjs`. The [tests](../../tests/ports.test.mjs)
use binary64 in Node 24.22.3. Maxima below are rounded upwards.

| Check | Absolute error | Limit |
|---|---:|---:|
| Synthetic counterpropagating complex fields | 9.02 × 10⁻¹⁶ | 10⁻¹³ |
| Dielectric S, 1 mm then 0.5 mm | 0.005091, 0.001267 | 0.0052, 0.0013 |
| Dielectric index, same spacings | 0.003539, 0.000881 | 0.0036, 0.0009 |
| Largest slab flux, symmetry or reference residual | 2.15 × 10⁻¹² | 10⁻¹⁰ |
| Oblique PEC reflection or transmission, TE and TM | 4.48 × 10⁻⁶ | 10⁻⁵ |
| Per-order grating power versus RCWA | 0.00648 | 0.007 |
| Grating flux closure | 7.35 × 10⁻⁸ | 10⁻⁵ |

For the dielectric the continuum reference sums multiple reflections
with r = (1−n)/(1+n) and p = exp(−2πi f n thickness/c).
It gives r(1−p²)/(1−r²p²) and (1−r²)p/(1−r²p²). The grating test
compares the three open TE orders of a half-filled 24 mm period,
4 mm thick εᵣ = 2.25 ridge in air at 16 GHz with the independent
[Fourier modal solver](rcwa.md) at order 15.

[Lean](../../lean/EMKitChecks/Ports.lean) checks the stagger correction,
wave separation and incident-matrix inversion. The companion
`PhyslibElectromagnetism.Ports` proves modal flux balance, reference
power invariance and the coherent passivity criterion. These exact
identities do not bound discretisation or window errors.

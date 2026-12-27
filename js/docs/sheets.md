# Vector metasurfaces

[The sheet solver](../sheets.js) applies generalised sheet transition
conditions (GSTCs) to a uniform sheet between two lossless media. Its
four ports cover both tangential polarisations and illumination from
either side. Design a Huygens retarder, supply a measured response at
one frequency or check whether an apparent gain comes from the choice
of field units.

## Convert linear polarisation without reflection

Run these examples from the package root as ES modules. The first
retarder has eigenphases +π/2 and −π/2 and axes at 45° to x and y.
For unit x-polarised incidence it transmits i along y, with zero
reflection up to round-off.

```js
import {huygens,scatter} from "./js/sheets.js";

const response = huygens({phaseX:Math.PI/2,phaseY:-Math.PI/2,angle:Math.PI/4});
const s = scatter({response});
console.log(s.transmitted,s.R,s.T,s.A);
console.log(s.passive,s.maximumGain,s.balance);
```

`huygens({phaseX,phaseY,angle,amplitudeX,amplitudeY})` uses radians
and amplitude magnitudes in [0,1]. The angle defaults to zero and
rotates the first eigenaxis from x towards y. The first amplitude
defaults to one. Unspecified second-axis settings copy the first.
For normal incidence in vacuum, set both projected loads on each
eigenaxis to Y = 2(1−t)/(1+t), where t is the desired complex
transmission. At unit amplitude Y = −2i tan(phase/2). Substituting
zero reflection gives the same equation 1−t = Y(1+t)/2 in both
transitions. Transmission −1 is a pole in this parametrisation.
The match generally changes with incidence angle or exterior media.

## Double the field while conserving flux

A reciprocal magnetoelectric sheet can match unequal wave impedances.
Use real indices 4 and 1. The following jumps imply eᵣ = 2eₗ and
hᵣ = hₗ/2 at the interface. The transmitted field amplitude doubles
but the normal power transmission remains one.

```js
import {tensor,scatter} from "./js/sheets.js";

const response = tensor({em:[2/3,0],me:[-2/3,0]});
for (const side of ["left","right"]) {
  const {transmitted,T,maximumGain} = scatter({response,left:4,right:1,side});
  console.log(side,transmitted,T,maximumGain);
}
```

## Geometry and transition law

Use peak exp(+iωt) phasors in a right-handed frame. The sheet is at
z = 0 with the left medium at z < 0. Use fixed tangential x,y axes even
on reflection. Each complex number is a `[real,imaginary]` pair.

- e = Eₜ is the tangential electric field in V/m.
- h = −Z₀ ẑ × Hₜ has the same units. The exported free-space impedance
  `Z0` is 1/(ε₀c), with ε₀ = 8.8541878128 × 10⁻¹² F/m and c = 299792458 m/s.
- The plane of incidence is xz. With u = kₓ/k₀, q = √(n²−u²), and unit
  relative permeability, the two dimensionless admittances are
  Yₓ = n²/q for TM and Yᵧ = q for TE. A +z travelling wave has
  h = Y e and a −z travelling wave has h = −Y e.

`tensor({electric,magnetic,em,me})` builds a dimensionless 4×4
matrix C. Each block can be a complex scalar times the identity or a
2×2 matrix of complex pairs in row order. Missing blocks vanish. The
averages eₐ and hₐ are arithmetic means of the left and right fields.

```text
[ hₗ − hᵣ ]   [ electric   em       ] [ eₐ ]
[ eₗ − eᵣ ] = [ me         magnetic ] [ hₐ ]
```

Here hₗ−hᵣ is Z₀ times the electric surface current in A/m. The
magnetic surface current in V/m is ẑ × (eₗ−eᵣ). For scalar electric
sheet admittance in siemens multiply by Z₀ to get `electric`. For
scalar magnetic sheet impedance in ohms divide by Z₀ to get
`magnetic`. Project anisotropic tensors into these axes first.

## Scattering and passivity

`scatter({response,incident,side,left,right,u,solve,eigen})` accepts
C directly as four rows of four complex pairs. Defaults are a bare
interface, unit x incidence `[[1,0],[0,0]]` in V/m, `side="left"`,
`left=right=1` and `u=0`. Use `"right"` to reverse the illumination.
Both refractive indices must exceed |u|. The optional `solve` and
`eigen` hooks replace the complex solve and real symmetric
eigensolver, respectively.

The output includes complex `reflected` and `transmitted` electric
vectors at the sheet. `incidentFlux` is the magnitude of the mean
normal flux in W/m². For any single travelling wave it is
Σ Yⱼ |eⱼ|²/(2 Z₀). The fractions `R` and `T` use these fluxes.
The solver also returns the four-component `average` v = (eₐ,hₐ)
and `jumps` C v. The fraction `A` uses the work Re(v† C v)/(2 Z₀)
divided by incident flux. Expanding the jumps and averages cancels
the interference terms and gives incoming minus outgoing power.
`balance` is |1−R−T−A|, computed without clipping.

Solving four simultaneous boundary problems gives `scattering` S.
Both input and output order are left x, left y, right x, right y.
`powerScattering` is S with each entry multiplied by √(Yout/Yin).
Apply either matrix to coherent inputs in its own normalisation.
`residual` is the maximum boundary residual across all columns,
relative to the sum of absolute left and right equation contributions.

- `minimumLoss` is the smallest eigenvalue of (C+C†)/2. A positive
  semidefinite Hermitian part guarantees nonnegative work for every
  possible average. The flag `passive` tolerates negative round-off of
  256 machine epsilons times the spectral radius of this Hermitian part.
- `maximumGain` is the largest eigenvalue of the power-normalised
  scattering matrix's conjugate transpose times itself. It measures
  the largest possible total outgoing to incoming power ratio across
  coherent excitations. One positive absorption reading cannot certify
  the entire sheet. Active tensors are allowed and can give negative A.

For identical media, one-sided illumination and continuous tangential
E, transmission equals incidence plus reflection. Completing the
square in their outgoing powers gives an absorption limit of one half.
In vacuum at normal incidence `tensor({electric:[2,0]})` reaches it.
Adding `magnetic:[2,0]` absorbs all the incident power.

A malformed tensor raises `TypeError`. Singular or unresolved systems,
zero incident flux, grazing or evanescent channels and invalid indices
raise `RangeError`. A tiny residual can still accompany an ill-conditioned
system. This local, tangential, single-frequency model omits finite
apertures, diffraction orders, longitudinal surface moments and spatial
dispersion. Passivity at one frequency cannot establish broadband
causality. For a periodic reflecting mask see [metasurface.js](../metasurface.js).

## Checks

Run `node --test tests/sheets.test.mjs`. The [tests](../../tests/sheets.test.mjs)
use binary64 in Node 24.22.3. These are maximum absolute errors,
rounded upwards, for the indicated unit-amplitude or normalised cases.

| Check | Error | Tolerance |
|---|---:|---:|
| Two-sided TE and TM Fresnel fields and power | 5.56 × 10⁻¹⁶ | 2 × 10⁻¹⁴ |
| Scalar electric absorption and power balance | 4.17 × 10⁻¹⁶ | 2 × 10⁻¹⁴ |
| Matched retarder amplitudes and powers | 2.23 × 10⁻¹⁶ | 2 × 10⁻¹⁴ |
| Coupled reciprocal tensor, work, boundary and reciprocity residuals | 4.45 × 10⁻¹⁶ | 10⁻¹³ |

For a scalar electric load g+ib the analytic vacuum absorption at normal
incidence is 4g/[(2+g)²+b²]. The reciprocal tensor check compares
opposite entries of the power-normalised scattering matrix for several
oblique incidences. The [algorithm proofs](../../lean/EMKitChecks/Sheets.lean)
check matching, rotations and the real loss form. The companion
`PhyslibElectromagnetism.Sheets` module proves the work balance,
passive bound and electric-only limit in exact arithmetic.

For the general transition conditions see [Kuester et al., IEEE
Transactions on Antennas and Propagation 51, 2641–2651
(2003)](https://doi.org/10.1109/TAP.2003.817560).

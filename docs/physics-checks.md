# Physics proofs and numerical checks

A proof can explain why the dipole peak should be 1.5 while a grid run
might give 1.51. First check the assumptions behind the exact result. Then
compare the individual steps of the simulation against independent examples.

The [companion library][physics] proves results over mathematical fields.
[EMKit's Lean checks](../lean/EMKitChecks.lean) model particular formulas
using exact arithmetic. The tests below exercise floating-point code. Lean
does not execute the JavaScript, Rust or GPU kernels, or bound their errors.
The [wave experiments](waves.md) apply these checks to the flat lens,
programmable reflector and poled crystal.

## PCB port and energy

For a real reference resistance z > 0 and passive finite Z = r + ix, the
[one-port result][port] gives the accepted fraction

$$1 - |\Gamma|^2 = \frac{4rz}{(r+z)^2+x^2}.$$

[Port.lean](../lean/EMKitChecks/Port.lean) checks the quadratures, the
power identity and the cross-multiplied VSWR formula in the [port sweep](board-port.md).
A match requires r = z and x = 0. At zero total resistance all power reflects,
VSWR is infinite and radiation efficiency is undefined. The sweep separately
rejects unresolved current and negative bare resistance.

For real fields in linear media with constant scalar ε and μ, the
[local Poynting theorem][energy] gives ∂ₜu + div(E × H) = −E · J.
The proof assumes the two curl equations, differentiable spatial slices
and time derivatives at the event. In EMKit, `midpoint_power` checks the
split between gap work and series heating at the feed. For exp(+iωt)
phasors, `outgoing` checks the signed tangential products on one face.
Add the two quadratures to obtain the real part with conjugated H.
The separate [flux test](../tests/board-port.test.mjs) compares a closed air
surface with accepted power. It cannot establish conservation for every
boundary, dielectric or record length.

## Radiation and charge

- The [Hertzian dipole][dipole] assumes the transverse far-field projection
  of a unit dipole in uniform lossless space. The sin²θ pattern has spherical
  mean 2/3 and linear peak directivity 3/2. [FarField.lean](../lean/EMKitChecks/FarField.lean)
  checks the signed projection, phase recurrence and circularity bound.
  The [sampling study](board-far-checks.md) includes a separate dipole test.
- For [commuting spatial differences][gauss], an integrated Ampère update
  preserves the Gauss residual exactly when the current satisfies discrete
  continuity. [Grid.lean](../lean/EMKitChecks/Grid.lean) specialises the
  differences to flattened Yee indices. It checks curl grad = 0, div curl = 0
  and divergence preservation in the undamped, unclamped, source-free interior.
  In dielectric material, the electric invariant uses displacement D. The
  step coefficient times edge permittivity must be constant. See the
  [solver checks](board-checks.md) for dispersion and stability assumptions.

## Interfaces and particle motion

[Benchmarks.lean](../lean/EMKitChecks/Benchmarks.lean) checks the algebra
of two [small reference calculations](../tests/benchmarks.test.mjs).

- The [two-sided Fresnel solution][fresnel] assumes propagating modes,
  positive real admittances and no sheet sources. At normal incidence in
  nonmagnetic media the admittance ratio is the index ratio. From air to
  glass of index 1.5, reflected tangential E is −1/5 of the incident E.
  The [survey comparison](scout/checks.py) reverses the reflected p basis.
  The sign changes and the reflected power remains 1/25.
- The [Lorentz orbit][orbit] takes uniform prescribed E along y and nonzero
  B along z in a right-handed frame. The nonrelativistic drift u = E/B
  points along signed x. A Boris velocity step preserves speed relative to
  this drift. Its signed clockwise turn is 2 atan(ωΔt/2) for ω = qB/m.
  For one second at ω = ±2 rad/s, u = 3 m/s and initial relative velocity
  (4, −3) m/s, doubling 16 steps through 128 cuts the velocity error by
  about four each time. The bound follows from
  |atan(t) − t| ≤ |t|³/3 by integrating s²/(1 + s²) from 0 to t.
  The chord between velocities cannot exceed the arc length.

## Spin echo

The [Bloch solution][bloch] assumes unit equilibrium along +z, static
detuning and free evolution between instantaneous pulses. Positive detuning
turns +x towards −y. At twice the pulse delay τ the transverse phase refocuses,
with attenuation exp(−2τ/T₂). [Echo.lean](../lean/EMKitChecks/Echo.lean)
checks the signed clock, both transverse quadratures and longitudinal
recovery using expm1. The [NMR model](nmr.md) uses milliseconds and hertz.
Convert detuning to radians per millisecond before accumulating phase.

## Three-dimensional fields

Follow one row from an exact physical assumption to its implementation
and a numerical experiment. Each companion link targets the checked
Lean revision. A proof about an algebraic update leaves the software
implementation, resolution and rounding to separate tests.

| Assumptions and exact results | EMKit algorithm | Numerical evidence |
| --- | --- | --- |
| [Adjoint curl pair, work and positivity](https://github.com/TonyXTYan/physlib_Electromagnetism/blob/2a79b3c0ca24af8a6de03fc6211605b7d412b8c6/docs/PhyslibElectromagnetism/Volume/Yee.md) | [Yee](../lean/EMKitChecks/Volume.lean) | [Cavity, absorbing boundaries and double-negative dispersion](../js/docs/volume.md) |
| [Affine edge voltage and bilinear face flux](https://github.com/TonyXTYan/physlib_Electromagnetism/blob/2a79b3c0ca24af8a6de03fc6211605b7d412b8c6/docs/PhyslibElectromagnetism/Volume/Geometry.md) | [Geometry](../lean/EMKitChecks/Geometry.lean) | [Analytic shapes, STL and board coefficients](../js/docs/geometry.md) |
| [Ideal current loop and continuum fill](https://github.com/TonyXTYan/physlib_Electromagnetism/blob/2a79b3c0ca24af8a6de03fc6211605b7d412b8c6/docs/PhyslibElectromagnetism/Volume/UnitCells.md) | [UnitCells](../lean/EMKitChecks/UnitCells.lean) | [Feature counts and wire-area refinement](../js/docs/unitCells.md) |
| [Travelling power and coherent passivity](https://github.com/TonyXTYan/physlib_Electromagnetism/blob/2a79b3c0ca24af8a6de03fc6211605b7d412b8c6/docs/PhyslibElectromagnetism/Volume/Ports.md) | [Ports](../lean/EMKitChecks/Ports.lean) | [Two-sided dielectric and grating comparisons](../js/docs/ports.md) |
| [Unit ray and equivalent-current radiation](https://github.com/TonyXTYan/physlib_Electromagnetism/blob/2a79b3c0ca24af8a6de03fc6211605b7d412b8c6/docs/PhyslibElectromagnetism/Volume/NearFar.md) | [NearFar](../lean/EMKitChecks/NearFar.lean) | [Dipole and plane-wave cancellation](../js/docs/nearFar.md) |
| [Finite linearised trajectory and its transpose](https://github.com/TonyXTYan/physlib_Electromagnetism/blob/2a79b3c0ca24af8a6de03fc6211605b7d412b8c6/docs/PhyslibElectromagnetism/Volume/Adjoint.md) | [Adjoint](../lean/EMKitChecks/Adjoint.lean) | [Centred differences at every design site](../js/docs/inverse.md) |

For example, a passive, symmetric, reciprocal two-port must contract
both even and odd incident waves. One-sided power balance alone cannot
establish this. The [split-ring example](worked-examples.md#replace-the-slab-with-metal-patterns)
also shows why scattering from both faces matters before fitting an index.
The [batch comparisons](../js/docs/volumeKernels.md) separately exercise
binary64 and binary32 kernels.

## Reproduce the checks

Use Lean 4.36.0 and Node 22 or later. The EMKit checks need only the Lean
standard library and run without a sibling checkout. The [Yee convergence
proof](../lean/convergence/EMKitConvergence.lean) uses sines and square roots of
real numbers, so it is a project of its own that downloads Mathlib.

```sh
(cd lean && lake build && lake env lean CheckAxioms.lean)
(cd lean/convergence && lake exe cache get && lake build && lake env lean CheckAxioms.lean)
npm run check
```

The [audit](../lean/CheckAxioms.lean) checks that the
[root module](../lean/EMKitChecks.lean) imports every source file under
`EMKitChecks/` directly. It permits only `propext`, `Classical.choice`
and `Quot.sound`. The
[radio references](radio-verification.md) include the separate symbolic
checks. These observed absolute errors are rounded up from Node 24.22.3.
The grid stores binary32 fields and coefficients. Other arithmetic here is
binary64. Tolerances apply to these samples only.

| Test | Largest observed difference | Acceptance criterion |
| --- | --- | --- |
| [1,620 passive loads](../tests/board-port.test.mjs) | 6.62 × 10⁻¹⁶ at bare 50 − j10⁶ Ω, reference 50 Ω and loss 50 Ω | Below 2 × 10⁻¹⁴ in power fraction |
| [Synthetic radiating row](../tests/far-projection.test.mjs) | 1.23 × 10⁻¹⁵ over 312 normalised powers and 7.78 × 10⁻¹⁵ over 288 axial ratios outside the null | Below 2 × 10⁻¹⁴ and 2 × 10⁻¹³ respectively |
| [Interior flux](../tests/grid-identities.test.mjs) | 5.67 × 10⁻⁷ V/m in D/ε₀ at offset (0,−2,2), step 7, in both JavaScript and Wasm SIMD | Below 4 × 10⁻⁶ V/m across 2,000 unscaled face sums per backend |
| [Eight interface cases](../tests/benchmarks.test.mjs) | 6.67 × 10⁻¹⁶ across amplitudes, power fractions and index-weighted continuity | Below 2 × 10⁻¹⁵ |
| [Signed Boris rotations](../tests/benchmarks.test.mjs) | 2.67 × 10⁻¹⁵ m/s speed change and 0.0130 m/s velocity error | Speed within 10⁻¹² m/s, velocity within the arc bound plus 10⁻¹² m/s |
| [4,800 echo components](../tests/echo-identities.test.mjs) | 1.13 × 10⁻¹⁶ in ensemble x at 180°, τ = 25 ms, T₁ = 300 ms, T₂ = 600 ms | Within 2 × 10⁻¹⁴ of equilibrium units |

[physics]: https://github.com/TonyXTYan/physlib_Electromagnetism/blob/2a79b3c0ca24af8a6de03fc6211605b7d412b8c6/docs/README.md
[port]: https://github.com/TonyXTYan/physlib_Electromagnetism/blob/6dcca98fa71c4ea526e685e41fdc56b57eb7dde2/docs/PhyslibElectromagnetism/Transmission/Reflection.md
[energy]: https://github.com/TonyXTYan/physlib_Electromagnetism/blob/6dcca98fa71c4ea526e685e41fdc56b57eb7dde2/docs/PhyslibElectromagnetism/Fields/Poynting.md
[dipole]: https://github.com/TonyXTYan/physlib_Electromagnetism/blob/6dcca98fa71c4ea526e685e41fdc56b57eb7dde2/docs/PhyslibElectromagnetism/Radiation/Dipole.md
[gauss]: https://github.com/TonyXTYan/physlib_Electromagnetism/blob/6dcca98fa71c4ea526e685e41fdc56b57eb7dde2/docs/PhyslibElectromagnetism/Discrete/Gauss.md
[fresnel]: https://github.com/TonyXTYan/physlib_Electromagnetism/blob/6dcca98fa71c4ea526e685e41fdc56b57eb7dde2/docs/PhyslibElectromagnetism/Optics/Fresnel.md
[orbit]: https://github.com/TonyXTYan/physlib_Electromagnetism/blob/6dcca98fa71c4ea526e685e41fdc56b57eb7dde2/docs/PhyslibElectromagnetism/Motion/Lorentz.md
[bloch]: https://github.com/TonyXTYan/physlib_Electromagnetism/blob/6dcca98fa71c4ea526e685e41fdc56b57eb7dde2/docs/PhyslibElectromagnetism/Resonance/Bloch.md

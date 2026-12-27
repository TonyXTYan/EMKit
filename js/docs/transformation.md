# Transformation optics

[transformation.js](../transformation.js) maps virtual vacuum rays and
material tensors into a stationary physical device. Coordinates are
right-handed Cartesian triples in metres, with peak phasors exp(+iωt − ik·r).
A map x = F(X) takes virtual X to physical x. J = ∂x/∂X is dimensionless.
Use a regular, orientation-preserving map at each evaluation point.

## Bend a ray and compress its cross-section

```js
import { radialDevice } from "./js/transformation.js";
const cloak = radialDevice({ inner: 0.5, outer: 1 });
const ray = cloak.ray({
  origin: [-0.8, 0.6, 0], direction: [1, 0, 0], length: 1.6
});
console.log(ray[128].point, ray.at(-1).opticalLength);
console.log(cloak.material(ray[128].point).eps);
const lens = radialDevice({
  geometry: "spherical", inner: 0.5, outer: 2, virtual: 1
});
console.log(lens.ray({
  origin: [-3, 0, 0], direction: [1, 0, 0], length: 6
})[128].flux);
```

The first ray bends around the core and reaches y = 0.8 m at x = 0.
Its optical length is 1.6 m. In the second device the central flux
density is four times the incident density over a quarter of the
original beam cross-section.

## General tensor map

`pushForward(J,T)` takes two nonempty Float64Arrays of equal length.
Each nine consecutive entries hold one real 3 × 3 matrix in row-major
order. The inputs are read-only. The returned Float64Array contains
the transformed relative tensors, one per input pair.

> T′ = J T Jᵀ / det J.

This applies to relative permittivity and permeability separately.
The physical electric field is E′ = J⁻ᵀ E and the electric displacement
is D′ = J D/det J. Combining these gives the tensor formula. The same
pairing holds for H and B. The fields' cross product therefore maps
the Poynting vector by J/det J. These are local laws, including at each
smooth point of a spatially varying map.

The implementation divides J by its largest absolute entry s before
forming products. It divides the resulting numerator by det(J/s) and
then by s. Zero scale, reversed orientation, det(J/s) ≤ 64 machine
epsilons and non-finite results raise errors. The determinant threshold
guards numerical resolution and supplies no condition-number bound.
For the Wasm version use `kernels.pushForward` from
[createKernels](../kernels.js) or pass it to `radialDevice` as
`pushForward: kernels.pushForward`.

## Radial device

`radialDevice({inner, outer, virtual, geometry})` maps the virtual radius
v = `virtual` (default zero) to a = `inner`, fixing b = `outer`.
Require 0 < a < b and 0 ≤ v < b. The default `"cylindrical"` geometry
uses distance from the z axis and preserves z. Use `"spherical"` for
distance from the origin. Write R for virtual and r for physical radius.

| Region | Physical radius | Radial stretch |
| --- | --- | --- |
| R ≥ b | R | 1 |
| v ≤ R < b | a + m(R−v) | m = (b−a)/(b−v) |
| R < v | aR/v | a/v |

For v = 0 the ideal cloak omits the virtual centre and physical r ≤ a.
For 0 < v < a the device expands a finite virtual core and regularises
the cloak. For a < v < b it concentrates rays into the smaller physical
core. With v = a the map is the identity. At a seam the code uses the
derivative on the larger-radius side.

`map(X)` and `inverse(x)` operate on Cartesian points. `material(x)`
takes a physical point and returns its `virtual` preimage, `region`,
`radial` and `tangential` stretches, `J`, `det` and the transformed
vacuum tensors `eps` and `mu`. The circumferential stretch is r/R.
The third stretch is 1 in a cylinder and r/R in a sphere. In principal
axes each response is the squared stretch divided by the product of
all three stretches. For example, the cylindrical ideal cloak in the
shell has radial, azimuthal and axial responses

> (r−a)/r, r/(r−a), (r−a)/(m² r).

## Ray propagation

`ray({origin, direction, length, samples})` takes a straight virtual
segment. Its direction is normalised to a unit vector d. The sample
count includes both ends and defaults to 257. Each record gives
`virtual`, `point` and `region`, plus

- `opticalLength` in metres from the start, equal to the virtual distance ℓ
- `tangent` = J d, the derivative of the physical position with respect to ℓ
- `k` = J⁻ᵀ d, the physical wavevector divided by the vacuum wave number k₀
- `flux` = J d/det J, the Poynting vector for unit incident W/m².

The local pairing k · tangent = 1 fixes the phase factor exp(−ik₀ℓ).
The energy direction generally differs from the phase normal. A ray
crossing the excluded centre or axis of an ideal cloak is rejected even
between samples. Near the ideal boundary the material becomes singular.
Resolve each bend and interface before integrating sampled paths.

These rays assume the exact transformed medium, including the specified
core when v > 0. They do not compute diffraction, scattering by an object
inserted into the core, dispersion, bandwidth or fabrication tolerances.

## Numerical checks

Run [the tests](../../tests/transformation.test.mjs) with
`node --test tests/transformation.test.mjs`. On Node 24.22.3 binary64,
the cylindrical and spherical closed forms at five radii each differed
from the Cartesian calculation by at most 7.82 × 10⁻¹⁴ (limit 10⁻¹¹).
Central differences at 10⁻⁵ m verified the Jacobian within 2.57 × 10⁻¹¹
(limit 10⁻⁹). The maximum errors in transformed flux and the coordinate
round trip were below 1.78 × 10⁻¹⁵ and 3.34 × 10⁻¹⁶ m respectively
(limits 10⁻¹³). The tests also check a shear with off-diagonal material
terms and isotropic scale factors 10⁻¹⁸⁰ and 10¹⁸⁰.

For the first example, integrate the sampled midpoint wavevector against
physical chord increments and compare with 1.6 m. At 32, 64, 128 and
256 segments the absolute errors are below 1.63 × 10⁻⁴, 4.08 × 10⁻⁵,
1.02 × 10⁻⁵ and 2.55 × 10⁻⁶ m. Each doubling must improve the error by
a factor above 3.9 and the last error must be below 2 × 10⁻⁵ m.
[Lean checks](../../lean/EMKitChecks/Transformation.lean) cover the
outer seam, radial projector, squared Jacobian and determinant scaling
in exact arithmetic.

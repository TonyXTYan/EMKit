# Magnetic fields and coupled loops

Use [magnetostatics.js](../magnetostatics.js) for steady filament currents
in vacuum. All three-component vectors use the same right-handed Cartesian
frame. Positions and lengths are in metres, current in amperes, B in tesla
and mutual inductance in henries. The constant `mu0` is 1/(ε₀c²) in H/m,
with ε₀ = 8.8541878128 × 10⁻¹² F/m and c = 299792458 m/s.

## Move two coils apart

Run this module from the package root. Change the gap, tilt the receiver's
normal, then reverse its vertex order to see the sign of the coupling flip.

```js
import {circularField, circularLoop, loopField, mutualInductance}
  from "./js/magnetostatics.js";

const coil = {centre:[0,0,0], normal:[0,0,1], radius:.05, current:2};
const source = circularLoop(coil, 64);
const pickup = circularLoop({...coil, centre:[0,0,.03]}, 64);
console.log(circularField(coil, [.02,0,.03]));
console.log(loopField(source, coil.current, [.02,0,.03]));
console.log(mutualInductance(source, pickup));
```

`circularLoop(loop, count=64)` returns the vertices of an inscribed regular
polygon. Positive current follows the right-hand rule about the supplied
nonzero normal, which is normalised internally. A positive radius is required.
Use 3 to 65,536 edges. For the circle itself use `circularField`. Refining
the quadrature for a polygon leaves the geometric error unchanged.

## Straight edges and arbitrary polygons

`segmentField(a,b,current,point)` evaluates one straight edge from a to b.
`loopField(vertices,current,point)` sums the edge fields with compensated
addition. The last vertex joins the first automatically. A repeated closing
vertex is allowed. Supply at least three distinct points with no zero-length
edges. Nonplanar loops and current reversal are supported. A segment is one
contribution to a closed circuit. A steady current cannot terminate at its ends.

Let r = point − a, s = point − b, m = |r||s|, t = r·s and w = (b−a) × r.
Direct integration of the Biot–Savart kernel gives

> B = μ₀ I w (|r| + |s|) / [4π m (m + t)].

For perpendicular offset h > 0 the scalar kernel in the positive field
direction is h/(h²+u²)³ᐟ² with signed longitudinal coordinate u along
the wire from the perpendicular foot. Its primitive is u/[h√(h²+u²)].
Taking the endpoint difference gives the vector formula. For t < 0 the
code replaces m+t by |w|²/(m−t) to avoid losing the small difference
between nearly opposite directions. A collinear probe beyond a segment
gives a true zero.

## Circular field and mutual inductance

`circularField(loop,point,{panels:2})` uses axial distance z and cylindrical
radius r relative to the oriented loop of radius R. On the axis B points
along the supplied normal with signed magnitude μ₀ I R²/[2(R²+z²)³ᐟ²].
Off-axis, choose the observer's meridian as azimuth zero. The radial and
axial Biot–Savart numerators are R z cos φ and R(R − r cos φ), respectively.
Divide by [z²+(R−r)²+4Rr sin²(φ/2)]³ᐟ² and integrate around the circle
with prefactor μ₀ I/(4π). Reflection cancels the azimuthal field. Pairing
opposite cosines keeps the small radial difference resolved at long range.

`mutualInductance(verticesA,verticesB,{panels:2})` uses the Neumann integral
μ₀/(4π) ∮∮ dℓ₁·dℓ₂ / |x₁−x₂|. The linked flux in loop B for current I in
A is M I. For each pair of edges, the integral along the second edge is
analytic. For length L, projection u from its first endpoint and offset h,
it is asinh(u/h) + asinh((L−u)/h). Outside the edge a log ratio also
handles h = 0. The remaining integral uses quadrature in the first edge
parameter. The two integration orders are averaged for reciprocity.
Work grows with the product of the edge counts.

Both routines place eight-point Gauss–Legendre panels on intervals that
double away from close approaches. Mutual inductance also resolves projected
endpoints. The `panels` option sets equal subdivisions per interval from
1 to 1,024. Start at 2 and double to check convergence, especially for
close wires. Refine inscribed polygons independently.

## Limits and checks

A malformed vector raises `TypeError`. Invalid geometry, singular probes,
unresolved wire separations and non-finite computed results raise
`RangeError`. The exclusion scale is 64 times binary64 machine epsilon
relative to the local wire length scale. It applies even at zero current.
The two loops must be disjoint. Self-inductance needs a finite conductor
model. Large coordinate offsets, cancellation in a distant loop and
almost coincident wires can limit accuracy. No permeability contrast, skin
effect, retardation or induced circuit dynamics is included.

Run `node --test tests/magnetostatics.test.mjs`. The [tests](../../tests/magnetostatics.test.mjs)
use binary64 in Node 24.22.3. Errors use Euclidean vector norms relative
to nonzero references, or relative scalar error for M. The maxima below
are rounded upwards for these samples.

| Independent reference | Largest error | Tolerance |
|---|---:|---:|
| Finite segment and axial square fields | 3.90 × 10⁻¹⁶ | 2 × 10⁻¹⁴ |
| Direct 4,096-panel Simpson integration of a skew loop | 8.20 × 10⁻¹⁵ | 2 × 10⁻¹² |
| Circular off-axis field, one panel per interval | 1.26 × 10⁻¹⁰ | 2 × 10⁻⁹ |
| Circular off-axis field, two panels per interval | 9.72 × 10⁻¹⁵ | 2 × 10⁻¹² |
| Parallel square loops, one panel per interval | 1.20 × 10⁻¹⁴ | 2 × 10⁻¹⁰ |
| Parallel square loops, two panels per interval | 2.23 × 10⁻¹⁶ | 2 × 10⁻¹³ |

For the six circular references the test uses R = 1 m and values from
mpmath at 70 decimal digits. Set A = (1+r)²+z², D = (1−r)²+z² and
use complete elliptic integrals K = ellipk(4r/A), E = ellipe(4r/A).
In units of μ₀ I/(4π) the references are

> Bᵣ = 2z[−K + (1+r²+z²)E/D]/(r√A)
>
> B_z = 2[K + (1−r²−z²)E/D]/√A.

The largest default discrepancy occurred at (r,z) = (2,0.1) m.
The tilted-circle polygon error decreased from 0.00479 at 32 edges to
0.0000748 at 256, rounded upwards. For the 2 m squares at gaps h = 0.001,
0.2 and 1.4 m, a parallel pair contributes the geometric factor
G(h) = 2[2 asinh(2/h) − √(4+h²) + h]. Thus M = μ₀ [G(h) − G(√(4+h²))]/π.

[Lean](../../lean/EMKitChecks/Magnetostatics.lean) checks the rationalised
segment denominator, endpoint identity and paired inverse cubes in exact
arithmetic. The numerical comparisons do not establish a general error bound.

# Fields and moving observers

Use [relativity.js](../relativity.js) for inertial observers and point
charges in vacuum. All vectors have three components in right-handed
Cartesian coordinates. Use SI units throughout, with c = 299792458 m/s
and ε₀ = 8.8541878128 × 10⁻¹² F/m. In particular, supply velocities in
m/s, charge in coulombs, E in V/m and B in tesla.

## Follow a moving charge

Run this example from the package root. The observer tracks a charge
travelling along x at 0.6c. At the observation event the laboratory sees
an enhanced transverse electric field of about 11.23 V/m. In the charge's
rest frame the observer recovers about 8.99 V/m along y and zero B up to
rounding. Compare the field from the retarded event with the laboratory
measurement.

```js
import {c, boostFields, movingChargeField, lienardWiechert,
  lienardWiechertPotentials} from "./js/relativity.js";

const source = {charge:1e-9, position:[0,0,0], velocity:[.6*c,0,0]};
const point = [0,1,0];
const {E,B,event} = movingChargeField(source,point,0);
console.log(E,B,boostFields(E,B,source.velocity));
const emission = {...event, charge:source.charge, acceleration:[0,0,0]};
console.log(lienardWiechert(emission,point));
console.log(lienardWiechertPotentials(emission,point));
```

## Change observer

The primed observer travels at +v in the original frame. The two origins
coincide at time zero, and the axes have no additional rotation. Set
β = v/c, Q = 1 − |β|², γ = 1/√Q, α = γ/(γ+1) and F = cB.
`boostFields(E,B,velocity)` returns the transformed pair `{E,B}` at the
same event. The passive boost is

> E′ = γ(E + β × F − αβ(β·E))
>
> F′ = γ(F − β × E − αβ(β·F)).

The code uses nested cross products to leave parallel components alone.
Pass −v for the inverse. To transform the event itself, call
`boostEvent({position,time},velocity)`. It returns the same keys with

> t′ = γ(t − β·x/c)
>
> x′ = x + γβ(α β·x − ct).

`fieldInvariants(E,B)` gives `electricMinusMagnetic` = |E|² − c²|B|²
in (V/m)² and `dot` = E·B in V T/m. Both remain unchanged under boosts.

## Find an emission event

`retardedEvent({position,velocity,epoch=0},point,time)` assumes uniform
motion for all time, with the supplied position at the reference epoch.
Let r point from the source's **current** position to the observation
point, z = β·r̂ and w = √(Q+z²). Light travelled a distance L satisfying
Q L² − 2(r·β)L − |r|² = 0. The positive root is L = |r|(w+z)/Q.
For z < 0 evaluate |r|/(w−z) to avoid cancellation.

The result includes the retarded `position`, `velocity`, emission `time`,
`distance` L, `delay` L/c and unit `direction` from emission to observation.
`movingChargeField(source,point,time)` expects the same source plus
`charge` q. It returns `{E,B,event}`, using the equivalent instantaneous
separation formula for uniform motion

> E = q Q r̂ / (4π ε₀ |r|² w³)
>
> B = β × E / c.

## Supply a retarded event

For general motion, supply the source's `{charge,position,velocity,time}`
at emission. The point is the observer's position at arrival. Both
functions below include `delay` = R/c and `arrivalTime` = time + R/c.
Here R is the range from emission to observation, n the corresponding
unit direction, κ = 1 − n·β = (Q + |n−β|²)/2 and k = 1/(4π ε₀).

- `lienardWiechertPotentials(event,point)` gives Lorenz-gauge potentials
  `phi` = kq/(κ R) in volts and `A` = βφ/c in T m.
- `lienardWiechert(event,point)` also requires `event.acceleration`, the
  source's coordinate acceleration a in m/s² in the same frame. It
  returns `velocityField` and `radiationField`, their sum `E` and
  `B` = n × E / c. The two electric contributions are

> Eᵥ = k q Q (n−β) / (κ³ R²)
>
> Eᵣ = k q n × ((n−β) × a) / (κ³ c² R).

For an accelerated trajectory at a prescribed observation time, finding
the corresponding emission event requires a separate trajectory solver.
The model omits recoil, self-force and material response.

## Limits and checks

Malformed vectors raise `TypeError`. Coincident source and observer
positions are singular even for zero charge. These, non-finite scalar
inputs, overflow in returned quantities and Q ≤ 8 × `Number.EPSILON`
raise `RangeError`. Large absolute timestamps can hide small differences
in time, so use the returned delay. Near light speed the field boost and
nearly null invariants can lose significant digits.

Run `node --test tests/relativity.test.mjs`. The [tests](../../tests/relativity.test.mjs)
compare 16 field boosts with a direct transformation of both field tensor
indices and 20 uniform-motion cases at speeds up to 0.99c. The measured
binary64 maxima in Node 24.22.3 are rounded upwards.

| Check | Largest error | Tolerance |
|---|---:|---:|
| Direct tensor boost | 4.51 × 10⁻¹⁵ | 2 × 10⁻¹³ |
| Inverse boost | 3.42 × 10⁻¹⁴ | 2 × 10⁻¹³ |
| Scaled invariant change | 4.27 × 10⁻¹⁴ | 2 × 10⁻¹³ |
| Light cone, trajectory and direction | 3.35 × 10⁻¹⁶ | 2 × 10⁻¹² |
| Supplied event versus uniform field | 1.47 × 10⁻¹⁴ | 2 × 10⁻¹² |
| Uniform field versus boosted Coulomb field | 2.17 × 10⁻¹⁵ | 2 × 10⁻¹² |
| Static, approaching, receding and transverse potentials | 1.92 × 10⁻¹⁶ | 2 × 10⁻¹⁵ |

Fields and potentials use relative Euclidean errors on (E,cB) and (φ,cA).
The invariant differences use the original |E|²+c²|B|² as denominator,
with the mixed invariant multiplied by c. Light-cone and position errors
are relative to L, direction errors absolute. Separate cases check
recession at 0.999999999c, the signs and distance dependence of radiation
and the redshift of a co-propagating wave.

[Lean](../../lean/EMKitChecks/Relativity.lean) verifies the boost component
identity, receding root, null cone equation and positive expression for κ
in exact arithmetic. These checks give no general floating-point bound.

# Electrostatics, induction and cavity convergence

## Planar dielectrics

Use SI units and order the layers along +z from the left electrode to the
right. The following equal-thickness stack has a positive free interface
sheet. Omit `sheets` for zero free charge at every internal interface.

```js
import {electrostatics, induction} from "@tonyxtyan/emkit";
const eps = 8.8541878128e-12;
const s = electrostatics.stack({
  left: 5, right: 0, sheets: [1e-9],
  layers: [{width: .001, epsilon: eps}, {width: .001, epsilon: 3*eps}]
});
console.log(s.potential, s.capacitance);
```

Supply width in m, absolute permittivity in F/m and one sheet density
in C/m² per interface. Each sheet increases the signed displacement D
by its density. With cumulative preceding density q and weight w = width/ε,
the voltage drop in a layer is w(D₀ + q). Sum the drops and solve for D₀.
The returned arrays give interface and electrode potentials in V, layer
displacement in C/m² and field in V/m. The differential capacitance per
area is 1/Σw in F/m² at fixed sheet charges. Energy is ΣwD²/2 in J/m².
The model assumes infinite plates, linear dielectrics and no volume charge.

## Rectangular Poisson problem

```js
const nx=21, ny=11;
const fixed = Array.from({length:nx*ny}, (_,i) => {
  const x=i%nx, y=Math.floor(i/nx);
  if (x===0 || y===0 || x===nx-1 || y===ny-1) return 0;
  return x===10 && y>=3 && y<=7 ? 1 : null;
});
const r = electrostatics.poisson({nx,ny,h:.001,epsilon:eps,fixed});
if (!r.converged) throw new Error("Increase maxSweeps or review the mesh");
console.log(r.potential[5*nx+9], r.residual);
```

Use a uniform square pitch h in m and a single positive ε in F/m. Supply
ordinary arrays in row-major order with x fastest. Prescribe every outer
node and any internal electrode in volts. Only null entries are unknowns.
Optional rho gives volume charge density in C/m³, zero on prescribed
nodes. Omit it for Laplace's equation. Induced surface charges are implicit.

Gauss–Seidel sweeps start from zero at free nodes. After each full sweep
the maximum absolute defect δ is recomputed from the four neighbours
plus h²ρ/ε minus four times the centre potential. Defaults are tolerance
1e−10 V and maxSweeps 10000. On exhaustion inspect the returned residual,
sweeps and converged flag before using the potential.

In exact arithmetic the voltage error against the discrete solution at
column x is at most δ(1 + x(N−x)/2), N = nx−1. This follows by maximising
absolute error divided by that positive comparison function, whose
stencil equals one. The analogous row bound also holds. At fixed tolerance
the bound grows with mesh size. Tighten the tolerance when refining.
This estimate excludes roundoff and continuum discretisation error.

## Two coupled coils

```js
const next = induction.coupledStep({
  L1:.01, L2:.02, M:.005, R1:1, R2:10,
  i1:0, i2:0, dt:1e-4, v1:2
});
console.log(next.i2, next.emf2, next.energy);
```

For fixed, linear, reciprocal coils use H, Ω, A and seconds. Both currents
enter their marked terminals. Reverse the winding by changing the sign
of M. Require positive self-inductances, M² < L1 L2 and passive resistances.
Optional v1 and v2 are step-average applied voltages. dFlux1 and dFlux2
are changes in external flux linkage in Wb turns. All four default to zero.

The midpoint solve uses L Δi + Δt R (i + i′)/2 = Δt v − ΔΦ, with M off
diagonal in L. Returned currents are end values. Each emf in volts is
−(ΔΦ + M Δi_other)/Δt, excluding self-induction. Energy is final magnetic
storage in J. Work includes external flux forcing and equals the storage
change plus heat in J. Resolve the fastest circuit time scale even though
the midpoint rule preserves the work balance. Near perfect coupling the
solve can lose precision. Radiation, saturation and moving coils are excluded.

The test with L1 = L2 = 2 H, M = 1 H and both loads 1 Ω starts at
(1,0) A. The sum and difference of the currents decay with time constants
3 s and 1 s. At 1 s the maximum absolute error is below 0.032/n² A for
n = 8, 16, 32 and 64 equal steps.

## Vacuum cavity

Run `node --test tests/fields.test.mjs`. For a one-metre PEC cavity the
[existing Yee solver](../js/docs/fdtd.md) advances the fundamental with
Eₓ = sin(πz) cos(πct) and Z₀Hᵧ = −cos(πz) sin(πct) in V/m. Start H at
−Δt/2 on edges. For S = cΔt/Δz = 1/2, through cT = 1.5 m, the largest
binary64 error over both fields, all nodes or edges and all steps fell
from 0.005740 to 0.001427, 0.000356 and 0.0000889 V/m (rounded up)
on 16, 32, 64 and 128 intervals. Each refinement must improve by a factor
between 3.9 and 4.1. The quadratic Poisson check on 17 by 11 nodes gave
less than 4.83e−12 V error against 2 + xy − x² − 2y² (limit 2e−11 V).

For u = kΔz/2 ≤ 1/2, the exact-arithmetic modal error bound after n steps
is 4nu³ for the sum of the two absolute amplitude errors. At fixed positive
S and fixed time, nu stays bounded. The [algorithm checks](../lean/EMKitChecks/Fields.lean)
track signs and arithmetic. The [convergence proof](../lean/convergence/EMKitConvergence.lean)
derives the energy and consistency estimates and this bound. These conclusions concern one resolved vacuum mode.
They exclude general initial data, material interfaces, absorbing layers
and floating-point error.

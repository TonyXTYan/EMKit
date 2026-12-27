# Fit a dielectric to field traces

Use [the discrete adjoint](../inverse.js) when many material variables
influence a few time traces. A single forward run and a single reverse
run give the gradient of a scalar loss with respect to every design site.
The [worked example](../../examples/inverse.mjs) matches two synthetic
electric traces in a perfectly conducting cavity.

## Run the example

```sh
node examples/inverse.mjs
```

The 9 × 8 × 14 lattice has 1 mm cells. A prescribed electric impulse at
(4,4,2) drives the cavity. Two probes record the x component of E in V/m.
The first 20 samples have zero weight. The three design layers have
75 sites in total, with relative permittivity between 1 and 4.

The script creates targets with an off-centre dielectric and starts
the fit from a spatially uniform density of 0.32. After 12 accepted
updates the weighted half-squared error falls from 0.008868 to 0.001373
in squared V/m. The final mean density is 0.2621. Several distributions
can fit the same data. The printed middle layer shows a continuous
permittivity distribution. Binarising it would require a new simulation.

## Specify a design

```js
import {design} from "@tonyxtyan/emkit/inverse";

const steps = 60;
const time = Array.from({length:steps},(_,t)=>t);
const problem = design({
  volume:{shape:[6,5,8],spacing:1e-3,courant:.45},
  cells:[104,105,106,134,135,136], range:[1,4], filter:.3, steps,
  sources:[{edge:74,values:time.map(t=>Math.sin(.6*t)*Math.exp(-t*t/100))}],
  receivers:[{edge:164,target:time.map(()=>0),weights:time.map(t=>t<15?0:1)}]
});
const x = Array(6).fill(.5);
console.log(problem.dt,problem.evaluate(x).gradient);
console.table(problem.optimise(x,{fill:.5,move:.1,iterations:6}).history);
```

- `volume` uses [createVolume](volume.md) options and an explicit
  fixed `courant`. Choose a step stable at the lowest permitted
  permittivity. Fields are real. Each axis has a PEC or zero-phase
  periodic seam. Absorbers, complex phases and material poles are
  excluded because their extra state would need a separate transpose.
- `cells` lists distinct x-fast indices. A site owns the three
  electric samples with the same integer coordinates. These edges
  have different midpoints. Every design edge must be free.
  Unlisted permittivity and all permeability entries remain fixed.
- `edge` uses the component-major electric index, including its
  component offset. Arrays contain exactly `steps` finite real samples.
  Sources add prescribed V/m after each full step, before measurement.
  Weights are nonnegative and default to one. Field increments are
  independent of the changing dielectric. A fixed physical current
  would introduce an extra material derivative.
- `material(x)` returns a full relative permittivity array.
  `evaluate(x)` returns loss, traces and gradient in the original
  design order. Use `{gradient:false}` as the second argument to
  skip the reverse pass. An invalid domain or unrepresentable result
  raises an error. A dark, uncoupled probe can give an exact zero gradient.

## Differentiate the step

For filtered density $q_i$ the relative permittivity is
$\varepsilon_i=\varepsilon_{\min}+q_i(\varepsilon_{\max}-\varepsilon_{\min})$.
The optional filter adds a fraction `filter/6` of each face-neighbour
difference on the design graph. Missing neighbours contribute zero.
This symmetric filter preserves the sum and is its own transpose.

With receiver residuals $r_{pt}=E_{pt}-E_{pt}^{\mathrm{target}}$ the loss is

$$
L=\frac12\sum_{p,t} w_{pt}r_{pt}^2.
$$

Inject $w_{pt}r_{pt}$ at each receiver in reverse order. On the free
edges the reverse sweep first transposes the electric kick and then
the magnetic kick. The transpose of a periodic forward curl uses the
backward differences. For each controlled edge the local contribution is

$$
\frac{\partial L}{\partial \varepsilon_i}
  =-\sum_t\lambda_{i,t}\frac{\Delta E_{i,t}}{\varepsilon_i}.
$$

Here $\lambda$ includes the receiver injection and $\Delta E$ excludes
the prescribed drive. Sum the three edge contributions, multiply by the
permittivity span and apply the filter transpose. Only the three electric
increments per site per step are saved for the reverse sweep, costing
$24 M T$ bytes for $M$ sites and $T$ steps, plus field and trace storage.

`optimise` projects the initial densities onto the unit box with a
maximum mean `fill`. Each accepted change is bounded by `move` per
site. A common shift found by bisection enforces the mean after clipping.
Backtracking accepts only a decrease satisfying the Armijo condition.
The returned `history` includes the feasible start. A flat gradient
or exhausted search leaves the last accepted design in place.

## Check the gradient

[Regression tests](../../tests/inverse.test.mjs) include a source on
a design edge, a fixed conductor, a periodic seam and variable permeability.
For three filter strengths the worst absolute error against centred
differences of step $10^{-5}$ was below $2.6\times 10^{-10}$ in Node 24
binary64, with tolerance $10^{-8}$. The [local algebra](../../lean/EMKitChecks/Adjoint.lean)
and the [finite adjoint theorem](https://github.com/TonyXTYan/physlib_Electromagnetism/blob/2a79b3c0ca24af8a6de03fc6211605b7d412b8c6/docs/PhyslibElectromagnetism/Volume/Adjoint.md)
use exact arithmetic and specified linearised recurrences. Mesh error,
unique reconstruction and global optimality are outside these checks.

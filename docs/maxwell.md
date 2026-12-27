# Maxwell stress and the Kerr–Newman field

[The module](../js/maxwell.js) evaluates a field and its stress–energy at one event.
It uses GRKit's geometrised units, with $G=c=1$ and metric signature $-+++$.
Each matrix is an ordinary array of four rows of four numbers. Indices start at zero.

```js
import { kerrNewman } from "./js/maxwell.js";

const result = kerrNewman({ mass: 1, spin: 0, charge: 0.5, r: 5, theta: Math.PI / 2 });
console.log(result.field[1][0]); // F_rt = Q/r² = 0.02
console.log(result.invariant);   // −2 Q²/r⁴ = −0.0008
```

## Using a field in another coordinate system

Supply all inputs at the same event in the same coordinate basis.

- `fieldTensor(derivatives)` takes `derivatives[μ][ν] = ∂μ Aν` for a covariant potential.
  It returns `F[μ][ν] = ∂μ Aν − ∂ν Aμ`. The caller supplies the derivatives.
  This coordinate formula assumes commuting basis vectors.
- `maxwellStress(field, metric, inverse)` takes $F$ with both indices down, $g$ with both
  indices down and its inverse with both indices up. It returns `{ stress, invariant }`.
  Let $P_{\mu\nu} = F_{\mu\alpha} F_{\nu}{}^\alpha$. The invariant is
  $I = g^{\mu\nu} P_{\mu\nu} = F_{\alpha\beta} F^{\alpha\beta}$.
  The `stress` matrix contains $T_{\mu\nu} = (P_{\mu\nu} - g_{\mu\nu} I/4)/(4\pi)$.
  In the electrovacuum comparison the Ricci tensor is **$8\pi$ times** that matrix.

In a right-handed inertial Cartesian frame $(t,x,y,z)$, use $F_{i0} = E_i$ and
$(F_{23}, F_{31}, F_{12}) = (B_x, B_y, B_z)$. Then $I=2(\lVert\mathbf B\rVert^2-\lVert\mathbf E\rVert^2)$ and
$T_{00}=(\lVert\mathbf E\rVert^2+\lVert\mathbf B\rVert^2)/(8\pi)$. The covariant entry $T_{0i}$ has the **opposite sign**
to the energy flux along $i$. For example, a wave with $\mathbf E$ along $+y$ and $\mathbf B$ along $+z$
has $I=0$, $T_{00}>0$ and $T_{01}=-T_{00}$. A vanishing invariant alone cannot establish
that the field vanishes or that it is a plane wave.

The matrices must contain finite numbers. The field must be exactly antisymmetric and
both metric matrices exactly symmetric. The absolute tolerance on each entry of $gg^{-1}-1$
is $10^{-10}$. Off the diagonal, where cancelling terms can carry units of length or inverse
length, the check adds 16 machine epsilons times the largest absolute term in that dot
product. The tests rescale all lengths by factors from $10^{-9}$ to $10^9$ and check that $I$ and
$T_{tt}$ scale as inverse length squared. The caller is responsible
for the signature and units. In particular SRKit uses the opposite metric signature.

## Kerr–Newman coordinates and domain

`kerrNewman({ mass, spin, charge, r, theta })` uses Boyer–Lindquist coordinates in the
order $(t,r,\theta,\phi)$. The stationary, axisymmetric solution is independent of $t$ and $\phi$.
The result adds `potential` ($A_\mu$), `field` ($F_{\mu\nu}$), `metric` and `inverse` to the two stress
outputs above. These are coordinate components. Extracting a locally measured energy
density requires a unit timelike observer $u$ and the contraction $T_{\mu\nu} u^\mu u^\nu$.

| Argument | Meaning and accepted values |
| --- | --- |
| `mass` | $M\geq0$, in length units |
| `spin` | Signed length $a$, equal to $J/M$ for positive mass. Positive spin is towards increasing $\phi$. |
| `charge` | Signed geometrised charge $Q$ in the same length units. $Q=0$ gives zero field and stress. |
| `r` | Positive coordinate radius $r$ in the same length units |
| `theta` | Polar angle in radians, strictly between $0$ and $\pi$. `Math.PI / 2` denotes the equator. |

Let $\Sigma=r^2+a^2\cos^2\theta$ and $\Delta=r^2-2Mr+a^2+Q^2$. The potential is

$$
A=-\frac{Qr}{\Sigma}(dt-a\sin^2\theta\,d\phi).
$$

The code differentiates this expression analytically.
Inverting the $(t,\phi)$ block uses its determinant $-\Delta\sin^2\theta$, so the stationary limit
$g_{tt}=0$ is allowed wherever the chart is regular.

The axis and $\Delta=0$ are coordinate singularities. When $M^2\geq a^2+Q^2$, horizons occur at
$r=M\pm\sqrt{M^2-a^2-Q^2}$. The code rejects $|\Delta|\leq64\varepsilon(r^2+2Mr+a^2+Q^2)$,
where $\varepsilon$ is `Number.EPSILON`, to catch rounded horizon radii. Regular points between
horizons and parameters without horizons are supported. Restrict the radius to
above the outer horizon when modelling a black hole exterior. The restriction $r>0$
also excludes the ring singularity $\Sigma=0$.

Malformed arrays and non-finite inputs raise `TypeError`. Invalid symmetries, failed
inverse checks, excluded coordinates and overflow raise `RangeError`. All arithmetic
uses binary64. Avoid scales that square to subnormal numbers and points close to the
axis or horizons. The guards cannot detect every loss of precision or underflow.

## Reference checks

The conventions follow [GRKit's metric](https://github.com/TonyXTYan/GRKit/blob/0a15a86d0ecf77301ef9a296c563d43b3a299236/crates/grkit-metric/src/kerr_newman.rs)
and [electrovacuum test](https://github.com/TonyXTYan/GRKit/blob/0a15a86d0ecf77301ef9a296c563d43b3a299236/crates/grkit-metric/tests/metric_algebra.rs#L164-L254).
Run `node --test tests/maxwell.test.mjs tests/grkit.test.mjs` from the repository root.
The [eight GRKit samples](../oracle/grkit/README.md) use dual derivatives for the field
and an independent curvature calculation. The largest observed absolute difference
between $8\pi T$ and the reference Ricci components was $1.10\times10^{-15}$, with tolerance $10^{-13}$.

The [independent checks](../tests/maxwell.test.mjs) include the flat fields above, gauge
cancellation, charge reversal and the spherical limit. At $a=0$ the mixed tensor
$8\pi T^\mu{}_{\nu}$ is diagonal with entries $(-1,-1,1,1)Q^2/r^4$. For rotation, let $b=a\cos\theta$
and $S=2Q^2/\Sigma^2$. The analytic check is $I/S=-(r^4-6r^2b^2+b^4)/\Sigma^2$. This follows by
expanding $-2Q^2\operatorname{Re}[(r+ib)^{-4}]$ and avoids dividing by a nearly vanishing invariant.

The following maxima were measured with Node 24.22.3. They describe the tested points only.

| Check | Largest absolute error | Tolerance |
| --- | ---: | ---: |
| Metric inverse, five regular points | $8.89\times10^{-16}$ | $2\times10^{-13}$ |
| Scaled invariant $I/S$, same points | $3.34\times10^{-16}$ | $2\times10^{-13}$ |
| Scaled stress trace $8\pi\operatorname{tr}(g^{-1}T)/S$, same points | $3.83\times10^{-16}$ | $2\times10^{-13}$ |
| Field against fourth-order central differences of $A$, both spin signs, step $0.001$ | $4.44\times10^{-14}$ | $2\times10^{-12}$ |

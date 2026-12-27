# Polarisation through an optical train

Use [the polarisation module](../js/polarisation.js) for a monochromatic beam travelling
along $+z$. The transverse axes are $x$ (horizontal) and $y$ (vertical). Angles increase
anticlockwise for someone facing the incoming light. All angles and phase delays in
this module use **degrees**. Crystal cut angles use radians.

```js
import * as P from "./js/polarisation.js";

const input = P.light("plain");
const pieces = [{ angle: 0 }, { angle: 45 }, { angle: 90 }];
const powers = P.stages(input, pieces).map(s => s[0]);
console.log(powers); // [1, 0.5, 0.25, 0.125]
```

Removing the middle filter leaves crossed axes and a dark output. Inserting it
transmits half the power reaching it, then allows half of that through the final filter.

## State and operations

A Stokes vector is `[S0, S1, S2, S3]`. $S_0$ is total power in a common normalisation.
The other three entries are power differences for horizontal vs vertical, 45° vs 135°,
and left vs right circular analysers. Let $P$ be the length of that three-vector.
Physical beams have $0\le P\le S_0$. Incoherent mixtures add as Stokes vectors.

- `light(kind, angle = 0)` gives a unit-power source. Choose `"plain"` for unpolarised,
  `"linear"` for an angle, `"left"` for positive $S_3$ or `"right"` for negative $S_3$.
- `filter(s, { angle, passes = 1, leaks = 0 })` uses **power** transmissions in $[0,1]$
  for the indicated and perpendicular axes, with no relative phase shift.
  `split(s, angle)` returns both ideal output Stokes vectors in the incident basis.
- `plate(s, { angle, delay })` sets the fast axis at the indicated angle. The slow
  component gains phase `delay`. A quarter-wave plate has delay 90°.
- `stages(s, pieces)` returns the initial state and each successive state. A piece
  with `delay` is a plate, otherwise it is a filter. `share(s, pieces)` divides
  final by initial power and throws for a dark input. `degree(s)` gives $P/S_0$,
  with the value zero assigned to darkness.

A coherent Jones field uses `[[Re x, Im x], [Re y, Im y]]` and real electric field
$\operatorname{Re}(J\exp(i(kz-\omega t)))$. `stokes(j)` gives

$$
S_0=|x|^2+|y|^2,\quad S_1=|x|^2-|y|^2,
$$

$$
S_2=2\operatorname{Re}(\bar{x}y),\quad S_3=2\operatorname{Im}(\bar{x}y).
$$

Thus $(1,i)/\sqrt{2}$ is left circular.

`field(s)` reconstructs **only the polarised part**, of power $P$, with an arbitrary
common phase. It returns a zero field for unpolarised light. To keep phase between
elements use `through(j, piece)` on the original Jones vector. Supply any common
propagation phase separately. The [beam example](../examples/beam-stress.mjs)
uses the two quadratures of $J$ to evaluate the time-averaged vacuum flux. In Gaussian
units with $c=1$, $B=\hat{z}\times E$ for this wave, so

$$
-\langle T_{03}\rangle=\frac{\langle |E|^2\rangle}{4\pi}=\frac{S_0}{8\pi}.
$$

This equality applies to the chosen vacuum amplitude normalisation.

## Accuracy near extinction

Use finite components and moderate powers. The code allows relative round-off of
$10^{-12}$ in $P\le S_0$ and rejects negative $S_0$. For a filter, let $A$ be $S_1$ after rotating
into its axes and $B$ the rotated $S_2$. The smaller polarised channel power is
$(P-|A|)/2$. Near crossed axes that difference can round to zero. The implementation
uses $(B^2+S_3^2)/(2(P+|A|))$ when $P>0$ and adds half the unpolarised power to each
channel. It treats $S_0-P$ below four machine epsilons times $S_0$ as round-off.
A beam with an unpolarised fraction that small cannot be reliably resolved this way.

[The tests](../tests/polarisation.test.mjs) project independent complex fields onto
six analysers, averaging powers for incoherent mixtures. Across 200 seeded beams and
1,000 optical elements, the largest absolute component differences on Node 24.22.3
were 9.44 × 10⁻¹⁶ for Stokes and 8.33 × 10⁻¹⁶ for Jones, rounded up. Both tolerances
are 10⁻¹³. A separate case checks an axis 10⁻⁶ degrees past extinction with leakage
10⁻¹⁵ to absolute tolerance 10⁻²⁹. These are binary64 checks at the sampled inputs.

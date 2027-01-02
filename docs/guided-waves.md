# Guided waves

A metal pipe carries microwaves and a thread of glass carries light. Both let
through only certain patterns of the field, called modes, and each mode has
a speed of its own. This guide belongs to the labs on guided waves.

| Lab | The question | Try this |
| --- | --- | --- |
| [Microwave waveguide](https://tonyxtyan.github.io/EMKit/lab/waveguide/) | What gets through a metal pipe? | Drag the frequency down on the plot until the wave stops. Then send a burst and watch its crests overtake it. |

## The metal guide

Take a pipe of inside width $a$ and height $b$, filled with a lossless
material in which light travels at $v = c/\sqrt{\varepsilon_r}$. Its walls are
perfect conductors, at $x = 0, a$ and $y = 0, b$. A mode has $m$ half waves
across the width and $n$ across the height. With
$\kappa^2 = (m\pi/a)^2 + (n\pi/b)^2$ every component of its field goes as
$\exp(i\omega t - i\beta z)$, where

$$\omega^2 = v^2(\beta^2 + \kappa^2).$$

So the mode travels only above its **cutoff** $f_c = v\kappa/2\pi$. With
$s = \sqrt{1 - (f_c/f)^2}$ the crests run at the phase velocity $v/s$, the energy
at the group velocity $v s$, and the distance from crest to crest is
$v/(f s)$. The two velocities multiply to $v^2$. Below cutoff $\beta$ is
imaginary and the field falls off as $\exp(-|\beta| z)$.

TE modes have no electric field along the guide, and TM modes no magnetic
field along it. TE₁₀ starts first when $a > b$. For the common X-band guide
of 22.86 mm by 10.16 mm that is at 6.557 GHz, and the next mode starts at
twice that, so in between there is exactly one way through.

### What the picture shows

- **The sheet** in the guide is the part of the electric field that points from
  floor to ceiling, at the level where it is strongest. For TE₀₁, which has
  none, it is the part from side to side, and the sheet stands upright.
  Yellow and blue are its two directions.
- **The cross-section** shows all of the electric field across the guide as
  arrows, at the dashed frame. Its colour is the same part as the sheet's.
  Drag the right wall or the top wall to move it.
- **The race** under the guide starts when the energy of the last one has
  crossed. Blue is a crest, orange is light in the filling with no walls about it,
  and green is the energy.
- **Frequency and β** is the curve above, for the mode that is picked in a
  strong line and for the others in a faint one. The dotted curve is the decay
  $|\beta|$ below cutoff. Drag in it to set the frequency.
- **At the far end** is the field that arrives against time, with what was sent
  in dashes. The dashed lines stand where a crest, light and the energy of the
  middle of the burst are due.

The guide is drawn shorter or longer than it is, to fill the picture, and holds 24
wavelengths of the carrier at most.

### The burst

The burst is $\exp(-(t-t_0)^2/2\sigma^2)\cos 2\pi f(t-t_0)$ at the start of the
guide. [`burst.js`](../js/burst.js) takes its exact spectrum and gives
each frequency its own $\beta$, real or imaginary. The field anywhere is then
the integral over the frequencies, and the group velocity comes out of it.

Near a cutoff $\beta$ goes as the square root of the distance from it, and the
field rings on for long. A sum over evenly spaced frequencies is wrong in
its third digit there. So the nodes stand at $f_c \pm u^2$, where the root is
smooth, with Gauss and Legendre's rule of 16 points in each part.

### Checks

Run `node --test tests/guided.test.mjs`. The reference values come from
[SymPy and mpmath](../oracle/guided/generate.py), which also verify that the
modes solve the wave equation and meet the walls.

| Check | Largest difference | Limit |
| --- | ---: | ---: |
| Cutoff, $\beta$, wavelength and both velocities of ten guides, relative | below 10⁻¹⁴ | 2 × 10⁻¹⁴ |
| The same in [Rust](../rust/fields/src/guided.rs), from the angle at which plane waves bounce | below 10⁻¹³ | 2 × 10⁻¹³ |
| A burst against the integral, five cases from no walls to 10% below cutoff | 3 × 10⁻¹² | 10⁻¹¹ |
| Arrival of a burst of 40 periods against the group velocity | 2 × 10⁻³ | the band of the burst |
| Cutoffs in makers' tables for WR-90, WR-430, WR-284, WR-28 and WR-62 | as rounded there | 6 × 10⁻⁴ GHz |

[Lean](../lean/EMKitChecks/Guided.lean) proves four things about the formulas:
the two velocities multiply to $v^2$; the chord between two points of the
curve obeys the same rule, so its slope is the group velocity; below cutoff
no real $\beta$ solves the equation; and the root at cutoff is smooth in $u$.
The fields themselves are checked against Maxwell's curl equations in the
[mode module](../js/docs/modes.md). There is no kernel for a graphics card or for
SIMD here: a mode is a few dozen operations, and the whole burst takes some
milliseconds in JavaScript.

### What is left out

The walls are perfect conductors, so nothing is lost in them. In copper, TE₁₀ in
the X-band guide loses about 0.1 dB in a metre. How the wave is launched is
left out as well. One mode alone is sent in, all of it forwards. The burst
has a smooth shape and no sharp front, so it says nothing of the first sign of
a signal, which never comes before light would. Round guides and lossy
walls are planned in [issue 32](https://github.com/TonyXTYan/EMKit/issues/32).

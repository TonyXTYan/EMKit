# Guided waves

A metal pipe carries microwaves and a thread of glass carries light. Both let
through only certain patterns of the field, called modes, and each mode has
a speed of its own. This guide belongs to the labs on guided waves.

| Lab | The question | Try this |
| --- | --- | --- |
| [Microwave waveguide](https://tonyxtyan.github.io/EMKit/lab/waveguide/) | What gets through a metal pipe? | Drag the frequency down on the plot until the wave stops. Then send a burst and watch its crests overtake it. |
| [Optical fibre](https://tonyxtyan.github.io/EMKit/lab/fibre/) | How many patterns fit into a thread of glass? | Drag the orange dot off the middle and watch the light swing. Then tilt the beam, try a graded core, or press a fingerprint on its end. |
| [Pulse in a fibre](https://tonyxtyan.github.io/EMKit/lab/pulse/) | Why does a flash of light spread, and what holds it together? | Press N = 1 for a soliton and N = 2 for one that breathes. Then leave out the Kerr effect or the dispersion and see what each does alone. |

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

## The glass fibre

A core of radius $a$ and index $n_1$ lies in a cladding of index $n_2 < n_1$. The
numerical aperture is $\mathrm{NA} = \sqrt{n_1^2 - n_2^2}$. In a pattern whose
index is $n = \beta/k$ the field goes as $J_l(u r/a)$ in the core and as
$K_l(w r/a)$ outside, with

$$u^2 + w^2 = V^2, \qquad V = \frac{2\pi a\,\mathrm{NA}}{\lambda}.$$

Where the two glasses are nearly alike, the field and its slope join at the edge.
That gives one equation for each number $l$ of dark lines through the middle,

$$\frac{u J_{l+1}(u)}{J_l(u)} = \frac{w K_{l+1}(w)}{K_l(w)},$$

and its solutions are the patterns LP$_{lm}$. A pattern starts where $w = 0$, at the
$m$th zero of $J_{l-1}$. LP₀₁ starts at $V = 0$ and LP₁₁ at 2.405, so below
that only one pattern is left. The number $b = (w/V)^2$ tells where its index lies:
$n^2 = n_2^2 + b(n_1^2 - n_2^2)$.

### A graded core

In a graded core $n^2$ falls from the middle to the edge as $n_2^2 + \mathrm{NA}^2(1 - R^2)$,
with $R = r/a$. Inside, the field is then

$$\psi = R^l e^{-VR^2/2} M\!\left(\tfrac{l+1}{2} - \tfrac{u^2}{4V},\, l+1,\, VR^2\right)$$

with Kummer's function $M$, and it joins $K_l$ at the edge as before. About half as many
patterns fit as in a plain core of the same $V$, and LP₁₁ starts at 3.518.

A pulse in a pattern has the group index

$$N = \frac{n_2 N_2 + \mathrm{NA}^2\,\Gamma}{n}, \qquad \Gamma = \frac{\int g\psi^2 dA}{\int\psi^2 dA},$$

where $N_2$ is that of the cladding glass and $g$ is the profile, 1 in the middle and 0
outside. It follows from the wave equation with no derivative of $\beta$. In a plain core of 50 μm
with NA = 0.2 the patterns arrive within 42 ps after a metre, and in a graded one within
5 ps, nearly all of it from the few that hardly hold to the core.

### What goes in

The beam is a Gaussian, two lobes (HG₁₀), a ring whose phase turns once (LG₀₁) or a flat top
$\exp(-(r/w)^{10})$. It can be off the middle, oval, tilted in air, and have its focus before or behind
the end. [`beam.js`](../js/beam.js) lays it on a square grid, multiplies it by what the
dirt does, and takes the overlap with each pattern in both of its directions. The
squares of the amplitudes add up to the share that the fibre catches. Each
pattern then runs at its own index, and the picture is their sum at each distance.

A speck of dust stops what falls on it. Grease only delays: a smear of up to 1.5 μm
with an index of 1.47 and an uneven height.

### Polarisation

The fibre with rods has a birefringence of $3.9\times10^{-4}$, a beat of 4 mm at 1550 nm, with its
slow axis through both rods. Pressed between two plates with a force $f$ on each
metre, a fibre of radius $r$ gets $4Cf/(\pi r)$ more, with $C = 3.36\times10^{-12}$ Pa⁻¹ for silica
([Xu and others, 2020](https://wrap.warwick.ac.uk/146842/1/WRAP-analytical-estimation-stress-induced-birefringence-panda-type-polarization-maintaining-fibers-Xu-2020.pdf)).
That is $6.8\times10^{-5}$ for 1 N/mm. The lab lets the force and its direction change over
centimetres, and sends the light through some hundred thin plates.

### Dispersion and the Kerr effect

The cladding is fused silica by
[Malitson's fit](https://doi.org/10.1364/JOSA.55.001205), and the core has the same NA
on top at all wavelengths. [`fibre.js`](../js/fibre.js) finds $\beta$ of LP₀₁ at seven
frequencies 0.8% apart and takes its derivatives $\beta_1$, $\beta_2$ and $\beta_3$ from
them. $D = -2\pi c\beta_2/\lambda^2$ is the delay for a longer wavelength, in
picoseconds for each nanometre and kilometre. The width of LP₀₁ is Petermann's
second definition, and its area $A = (\int\psi^2\,dA)^2/\int\psi^4\,dA$ gives
$\gamma = 2\pi n_2/(\lambda A)$ with $n_2 = 2.6\times10^{-20}$ m²/W.

### Checks of the fibre

| Check | Largest difference | Limit |
| --- | ---: | ---: |
| $u$ and $b$ of 15 patterns in five fibres against [mpmath](../oracle/guided/generate.py), relative | 6 × 10⁻¹⁵ | 2 × 10⁻¹⁴ |
| The same in [Rust](../rust/fields/src/guided.rs), with the Bessel functions as integrals | below 10⁻¹¹ | 2 × 10⁻¹¹ |
| Exact HE₁₁, power in the core and width of LP₀₁ | 5 × 10⁻¹⁶ | 10⁻¹⁴ |
| Area of LP₀₁ | 6 × 10⁻¹² | 10⁻¹⁰ |
| $\beta_2$ and $\beta_3$ | 2 × 10⁻⁸ and 4 × 10⁻⁷ | 10⁻⁷ and 10⁻⁶ |
| Share of a spot in each pattern, three spots, by rings | 4 × 10⁻¹⁶ | 10⁻¹³ |
| The same spots on the grid of the lab, amplitudes | 10⁻⁴ | 2 × 10⁻⁴ |
| Share of a tilted beam out of focus, four beams and 13 patterns, as the lab has it | 1.1 × 10⁻⁴ | |
| A Gaussian pattern with a beam off, tilted, oval and out of focus, against its closed form | 10⁻⁵ | 2 × 10⁻⁵ |
| $u$ of 11 graded patterns in three fibres against mpmath, relative | | 10⁻¹⁰ |
| The same in Rust, by steps through the wave equation, for $V$ below 20 | | 10⁻⁸ |
| Group index of graded patterns against the slope of $\beta$ | | 10⁻⁹ |

With $a$ = 4.1 μm and NA = 0.12 the widths are 8.97 μm at 1310 nm and 10.20 μm at 1550 nm,
$D$ is 17.1 ps/(nm km) at 1550 nm, and the group index is 1.4672 and 1.4679. The data sheet of a standard single-mode
fibre ([Corning SMF-28 Ultra](https://csmedia.corning.com/media/worldwide/coc/documents/Fiber/product-information-sheets/PI-1424-AEN.pdf))
has 9.2 ± 0.4 μm, 10.4 ± 0.5 μm, at most 18, and 1.4676 and 1.4682.

The lab's fibre for red light and the one that keeps polarisation have the cutoff, the width and the
beat length that [Corning's data sheet](https://www.corning.com/microsites/coc/oem/documents/specialty-fiber/PANDA-PM.pdf)
gives for PM 630 and PM 1550.

[Lean](../lean/EMKitChecks/Guided.lean) proves that $u^2 + w^2$ is $V^2$ whatever $\beta$
is, that $b$ gives the index as above, that the index then lies between those of the
two glasses, that two patterns together come back whenever their phases do, and that
light between two axes comes back after each beat.
A new setting takes some ten milliseconds, so the sums have no kernel for
a graphics card or for SIMD. The picture in 3D is drawn on a graphics card
where there is one, and by the same sum in JavaScript where there is none.

### What is left out of the fibre

Weak guidance shifts the index of LP₀₁ by 5 × 10⁻⁶ in the fibre above, and by less than
10⁻⁴ anywhere in the lab. Loss, bends and the end of the cladding are left out. So is the
light that isn't caught, which really leaves over the first millimetres, and so are the 4% or so that a bare end reflects.
The rods are drawn at a typical size and change nothing but the two indices. Real graded fibres bring their patterns in even closer
together, since their profile is trimmed for that. The
glass that raises the index of a real core also shifts its dispersion: this
model has its zero at 1298 nm, and the data sheet says 1304 to 1324 nm. Fibres
with holes along them, or with many cores, are not here.

## A pulse in the fibre

The envelope $A(z, t)$ has $|A|^2$ in watts, and $t$ runs along with the pulse. It obeys

$$\partial_z A = -\frac{\alpha}{2} A - \frac{i\beta_2}{2}\,\partial_t^2 A + \frac{\beta_3}{6}\,\partial_t^3 A + i\gamma |A|^2 A,$$

with $\beta_2$, $\beta_3$ and $\gamma$ from LP₀₁ of the [glass fibre](#the-glass-fibre) at
the same wavelength. The Raman effect and self-steepening change the last term as in
the [pulse solver](../js/docs/nlse.md), which the lab runs. Only dispersion and the
Kerr effect are on at first.

Two lengths decide what happens: $L_D = T_0^2/|\beta_2|$ for dispersion and
$L_N = 1/(\gamma P)$ for the Kerr effect. The soliton order is $N = \sqrt{L_D/L_N}$. For
$\beta_2 < 0$ and $N = 1$ the pulse $\sqrt P\,\mathrm{sech}(t/T_0)$ keeps its shape. For a whole $N$
it comes back after $\pi L_D/2$. The full width at half the power is $1.763\,T_0$ for that
shape and $1.665\,T_0$ for a Gaussian.

The lab keeps the pulse at 240 places along the fibre and blends the two nearest. It
picks the grid and the steps from the lengths above. Where a fibre is too
long to follow finely it shows the first part and says so.

### Checks of the pulse

Run `node --test tests/guided-pulse.test.mjs`.

| Check | Limit |
| --- | ---: |
| Dispersion alone: root mean square length of a Gaussian, with chirp 0, 2 and −2, at 1550 and 1064 nm | 10⁻⁶ |
| Kerr effect alone: root mean square width of the spectrum, $\sqrt{1/2 + 2\varphi^2/3\sqrt3}/T_0$ | 10⁻⁵ |
| Kerr effect alone: largest shift of the frequency, $\sqrt2\,e^{-1/2}\varphi/T_0$ | 2% |
| Soliton after 150 m, about ten dispersion lengths | 0.2% of its peak |
| $N = 2$ after $\pi L_D/2$, and four times the peak halfway | 0.6% and 0.5% |
| Raman shift of a soliton of 300 fs over 60 m, against Gordon's formula | 6% |
| Energy with a loss of 10 dB | 10⁻⁹ |
| Every example against a grid twice as fine with shorter steps | 1% |

Gordon's formula takes the response of the glass as a straight line near zero, so some
per cent are expected there. The solver has [tests of its own](../js/docs/nlse.md),
and its steps in Rust with SIMD are held against those in JavaScript. [Lean](../lean/EMKitChecks/Guided.lean) proves the
balance of the soliton: dispersion and the Kerr effect add up to the same turn of the
phase all over the pulse. On a page the steps run in Rust with SIMD, about three
times as fast. They are short transforms one after another, and a graphics card
would spend most of its time on handing them over.

### What is left out of the pulse

Polarisation, noise, other patterns than LP₀₁ and what changes across the band beyond
$\beta_3$. So the spectrum of a pulse that breaks up is a sketch of a real one.
The envelope holds while the spectrum is narrow against the carrier's frequency.

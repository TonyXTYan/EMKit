# Pulse propagation in a poled crystal

[Open the sandbox](https://tonyxtyan.github.io/EMKit/lab/poling/).
A crystal can double the frequency of a laser pulse even when the two
colours travel at different speeds. How much light survives the conversion,
and can the second harmonic give energy back?

## Experiments

1. **Separate two colours.** Start with KTP at 40 °C and 1064 nm. The upper
   map shows the fundamental in cyan and the 532 nm harmonic in green.
   Distance increases to the right. Time increases upwards in the frame
   of the fundamental pulse. Drag the white probe or press **Scan**.
   A matched grating keeps the carrier waves in step, yet their group
   delays differ by about 360 fs over 576 µm. Switch off **Group delay
   mismatch** and compare the output of the 100 fs pulse.
2. **Draw the crystal.** Press **Remove reversals** and watch conversion
   collapse. Press **Alternate polarity**, then paint over the purple bar
   to give adjacent domains the same sign. Light purple is positive and
   dark purple negative. The arrow keys move a focused probe. Space
   flips the next domain, or the last one at the exit. **Reverse midway**
   inserts a phase defect. Follow the energy returning to the fundamental.
3. **Shape the spectrum.** Try the chirped lithium niobate preset. Compare
   zero, positive and negative pitch chirp. The first and last periods
   are the mean pitch times 1 − c and 1 + c, with c entered as a percentage.
   Intermediate pitches vary linearly with pair number. Each pair contains
   two equal lengths. One pair uses the mean. Temperature and wavelength
   changes hold the fabricated pitch fixed. **Match pitch to wavelength**
   retunes its mean. Changing the material also retunes the mean.

The map uses nonlinear brightness to reveal weak pulses. **Pulse** gives
the intensities relative to the input peak. **Energy** gives the time
integrals relative to the incident integral. **Spectrum** compares spectral
intensities on one common peak scale, each against frequency offset from
its own carrier. **Phase** wraps the corresponding phases into ±π radians,
referenced to zero retarded time, hiding bins below 10⁻⁴ of that peak.
Probe values apply at the selected domain boundary. The four summary
readings describe the whole crystal. Group delay integrates the group velocity
mismatch. The measured pulse centroids can be closer together.

## Envelope equations

The [solver](../js/poling.js) uses the [crystal data and fit limits](crystals.md)
for collinear type-0 KTP and 5% MgO-doped lithium niobate. Both waves
use the same polarisation, crystal z for propagation along KTP x and the
extraordinary branch perpendicular to the optic axis in lithium niobate.
Forward carriers use exp(i(kz − ωt)). Put Δk = k₂ − 2k₁ in rad/µm, using
the bare material wave numbers. Let A and B be complex envelopes of
the fundamental and second harmonic, scaled so squared magnitudes are
intensities relative to the incident peak. An unchirped Gaussian enters
with A = exp(−2 ln(2) (t/τ)²), B = 0. Here τ is the **intensity** full
width at half maximum in fs.

In a domain of sign σ = ±1, the local lossless interaction is

> C = σ g exp(−i Δk z), ∂A/∂z = i conj(C A) B, ∂B/∂z = i C A².

In SI units g² = 8π² d² I / (ε₀ c n₁² n₂ λ²), with vacuum fundamental
wavelength λ, peak intensity I and bulk d of 14.6 or 25 pm/V respectively.
The engine converts to inverse µm. There is no 2/π reduction or grating
subtraction because every domain is resolved. Reversing d every π/Δk
gives first-order quasi-phase matching. The dimensions entered at 25 °C
expand using the material model.

The linear transfer at physical angular detuning Ω (rad/fs) over h µm
is exp(i h [s Ω + β₂ Ω²/2]). The fundamental uses s = 0, the harmonic
uses s = (n_g₂ − n_g₁)/c in fs/µm. Each β₂ is the corresponding second
frequency derivative of k in fs²/µm. Positive s shifts the harmonic to
later time. The two switches independently suppress these terms.

## Integration and limits

Each domain is subdivided so Δk h ≤ 1.65 and g h ≤ 0.009. The solver
alternates symmetric half linear steps via FFT with a nonlinear implicit
midpoint step. For midpoint zₘ the integrated coupling is

> p + i q = σ g h exp(−i Δk zₘ) sinc(Δk h/2), sinc(x) = sin(x)/x.

The imaginary part of the ordered double integral of exp(i Δk (z − z′))
over 0 ≤ z′ ≤ z ≤ h, multiplied by g², is
γ = (g/Δk)² (Δk h − sin(Δk h)). It accounts for phase accumulated
within a step. Substituting the first-order field changes back into the
source gives additional increments iγ (|B|² − |A|²) A and 2iγ |A|² B.
The midpoint iteration takes at most eight passes and stops below
2 × 10⁻¹⁵ total absolute quadrature change. The 256-point periodic window
covers ten pulse widths, differential delay and additional dispersion
padding. Energy drift is the maximum absolute departure from unit total
energy at recorded boundaries.

The [Lean checks](../lean/EMKitChecks/Poling.lean) prove power balance at
an exact midpoint fixed point including these phase terms, and preservation
of squared magnitude by a unit spectral multiplier. Finite iteration,
time-window wraparound, aliasing, spatial resolution and floating-point
error still require convergence tests. A small energy drift alone cannot
establish an accurate conversion fraction.

The UI covers 1050–1600 nm, 60–1000 fs, 0.05–3 GW/cm², 20–150 °C,
1–128 pairs, 5–30 µm pitch and ±20% chirp. The engine also accepts
zero intensity as the limiting normalised profile with coupling off.
Malformed inputs raise `RangeError`. This is a one-dimensional, slowly
varying envelope approximation without diffraction, transverse walk-off,
higher dispersion, absorption, damage, thermal feedback or reflections.
It treats each polarisation as a scalar and assumes sharp domains. Do
not infer a specimen calibration or safe experimental intensity.

## Numerical checks

Run `node --test tests/poling.test.mjs`. These are absolute differences
unless indicated, rounded upwards on Node 24.22.3 with binary64 arithmetic.

| Check | Largest observed | Tolerance |
| --- | ---: | ---: |
| Matched depleted plane wave, 1000 steps, tanh²(gL) at gL = 0, 0.5, 1.5, 3 | 7.46 × 10⁻⁸ | 10⁻⁶ |
| Weak harmonic phasor against signed-domain endpoint integration, four gratings | 1.54 × 10⁻¹⁶ | 10⁻¹³ |
| Relative Gaussian variance change against τ²/(8 ln 2) + 2 ln(2) (β₂L/τ)² | 1.18 × 10⁻¹⁴ | 2 × 10⁻¹⁰ |
| Harmonic energy fraction at default KTP and chirped MgO:LiNbO₃ settings vs 512 samples and fourfold step refinement | 2.69 × 10⁻⁵ | 0.002 |
| Energy drift across those four runs | 5.25 × 10⁻¹⁴ | 5 × 10⁻¹² |

Run `EMKIT_POLING_STUDY=1 node --test tests/poling.test.mjs` for 16
endpoint comparisons at 3 GW/cm², 150 °C and 128 alternating pairs.
The study combines both materials, 1050 and 1600 nm, 60 and 1000 fs,
and matched pitch or 30 µm with 20% chirp. The largest change in harmonic
energy fraction on refinement was 4.43 × 10⁻⁴ at matched 1600 nm in
MgO:LiNbO₃ with a 1000 fs pulse, within the 0.001 test tolerance.
These comparisons do not bound all user-drawn gratings.

See the [shared Fourier conventions and Lean proofs](waves.md) for the other wave experiments.

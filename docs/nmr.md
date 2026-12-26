# Proton NMR and the spin echo

Why can a signal come back after it seems to have vanished? Protons in slightly
different static fields precess at different rates. Their transverse magnetisations
can cancel even when each is still large. A half-turn about **x** reverses their
phase differences. The faster packets catch the slower ones at twice the pulse
delay. Decay due to T₂ continues throughout.

## Model and conventions

[The module](../js/nmr.js) uses the [Bloch equations](https://doi.org/10.1103/PhysRev.70.460)
with ideal instantaneous pulses and an optional [spin echo](https://doi.org/10.1103/PhysRev.80.580).
Each frequency packet represents many protons. All start with equilibrium
magnetisation of one along +z, parallel to the static field B₀. In right-handed
axes, precession obeys d**M**/dt = γ **M** × **B** with γ positive. The rotating
frame follows the radiofrequency reference. Positive offset means a higher
proton frequency, so +x turns towards −y.

`larmorMHz(fieldTesla)` gives the free proton frequency in MHz for 0–100 T.
It multiplies B₀ by γ/(2π) = 42.577478461 MHz/T
([CODATA 2022](https://physics.nist.gov/cuu/Constants/Table/allascii.txt)).
Zero field gives zero frequency. The pulse experiment assumes a nonzero B₀.
Changing B₀ while keeping the same offsets relative to the reference leaves
this normalised rotating-frame signal unchanged.

`sample(settings, timeMs)` returns the ensemble mean `{ x, y, z, transverse }`,
where `transverse` is the magnitude of x + i y. Time runs from 0 to 1000 ms.
At either pulse the state is taken immediately afterwards. All settings are required.

| Setting | Inclusive range | Meaning |
| --- | --- | --- |
| `flip` | 0–180° | Excitation angle α about the radiofrequency field along −y |
| `echo` | true or false | Apply a 180° pulse about x at τ |
| `tau` | 25–250 ms | Delay τ from excitation, unused during free induction decay |
| `offset` | −50 to 50 Hz | Mean frequency offset δ |
| `spread` | 0–30 Hz | Standard deviation σ of static Gaussian offsets |
| `t1` | 300–2000 ms | Longitudinal recovery time T₁ |
| `t2` | 50–600 ms | Transverse decay time T₂ |

The first pulse gives (sin α, 0, cos α). Over a free interval Δt, z returns
towards one as 1 + (z₀ − 1) exp(−Δt/T₁). The half-turn reverses y and z.
It conjugates x + i y, so the accumulated phase uses signed time u = t − 2τ
after the half-turn and u = t otherwise. With times in ms, set k = −2πu/1000.
Averaging exp(i k f) over Gaussian offsets f gives

> x + i y = sin α exp(−t/T₂) exp(−σ²k²/2) exp(i k δ).

At 2τ every packet has the same phase. The echo magnitude is sin α exp(−2τ/T₂).
Decay can put the local maximum slightly before that instant.

`spins(settings, timeMs, count = 41)` returns 1–1024 illustrative packet
vectors in ascending frequency order. Their offsets lie at the probability
midpoints of equal-weight Gaussian bins. A finite drawing can show accidental
alignments. The signal uses the continuous average above.

Zero offset and zero spread are regular. A 0° or 180° excitation produces
exactly zero transverse signal. Very small nonzero values can round to zero
in binary64. The lab excludes singular zero relaxation times. Unsupported
numbers raise `RangeError` and a non-boolean echo switch raises `TypeError`.
This model omits finite pulse bandwidth, diffusion, coupling, time-varying
offsets and receiver noise. The relaxation settings are illustrative.

## Numerical checks

Run `node --test tests/nmr.test.mjs` from the repository root. The tests
rotate and relax Cartesian packets separately across each pulse, then sum
4,096 midpoint samples from −9σ to +9σ in standard normal coordinates.
These are measured maximum absolute differences on Node 24.22.3 using
binary64 arithmetic. They describe the tested cases only.

| Comparison | Largest difference | Tolerance |
| --- | --- | --- |
| Four components at 36 settings and times against direct integration | 2.56 × 10⁻¹⁵ in z at 42°, 37.5 ms | 5 × 10⁻¹⁴ |
| Converted γ against CODATA 267522187.08 rad s⁻¹ T⁻¹ | 0.00292 rad s⁻¹ T⁻¹ at 100 T | 0.01 rad s⁻¹ T⁻¹ |
| Outermost packet positions against Python `statistics.NormalDist().inv_cdf` | 1.03 × 10⁻¹⁴ standard deviations at 1,024 packets | 10⁻¹² |

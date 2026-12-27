# Separating walk-off from domain reversal

This is a headless calibration case for [poling.js](../poling.js). Use the
same pulse, temperature and physical length in all four runs. Changing
the grating or forcing zero differential delay then changes only one
part of the simulation.

Use a type-0 KTP fundamental at 1064 nm, polarised along crystal z
and propagating along crystal x. Both carriers use exp(i(kz − ωt)),
where z in the exponential denotes distance along the beam. With
Δk = k₂ − 2k₁ in rad/µm, the local coupling in a domain is
C = σg exp(−iΔkz), σ = ±1. The bare material mismatch advances the
relative phase by π every π/Δk. Reversing σ at that spacing restores
constructive growth for the carriers. The implementation resolves the
domains explicitly, so applying a second grating correction would count
their effect twice.

The fundamental Gaussian has intensity FWHM 100 fs and peak intensity
1.1 GW/cm². There is no incident harmonic. At 40 °C the matched 64 pairs
have a pitch referenced to 25 °C of about 8.99655 µm and a total expanded
length of 575.838 µm. The group delay mismatch over the crystal is
360.35 fs. This exceeds the incident pulse duration, reducing overlap.
The zero-delay calculation isolates that mechanism.

Run `node --test tests/poling-calibration.test.mjs` from the repository
root. Both resolutions use the same [material fits](../../docs/crystals.md).
Refinement doubles the 256 temporal samples and quarters the maximum
step within each domain. Values below are harmonic energy fractions of
the input pulse from Node 24.22.3 with binary64 arithmetic.

| Case | Default | Refined | Absolute change below |
| --- | ---: | ---: | ---: |
| Matched alternating signs | 0.25480906 | 0.25481118 | 2.13 × 10⁻⁶ |
| Suppress differential group delay | 0.52769352 | 0.52768976 | 3.77 × 10⁻⁶ |
| Positive sign throughout | 0.0000282505 | 0.0000282530 | 2.48 × 10⁻⁹ |
| Reverse the second half of the grating | 0.18969367 | 0.18970435 | 1.07 × 10⁻⁵ |

The test requires a change below 2 × 10⁻⁵ in every case. The separate
[analytic checks](../../tests/poling.test.mjs) cover depleted phase-matched
waves, a weak signed grating and Gaussian dispersion. The
[Lean midpoint result](../../lean/EMKitChecks/Poling.lean) assumes exact
convergence. The calibration measures sensitivity to discretisation
within a lossless one-dimensional envelope model. It excludes diffraction,
absorption, temperature gradients, fabrication error and damage.

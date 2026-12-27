# Radio lab verification

The [Node tests](../tests/radio-oracle.test.mjs) compare the lab kernels with
[checked-in decimal references](../oracle/radio/reference.json). They run in
`npm test` with Node 22 or later and need no physics packages.

```sh
node --test tests/radio-oracle.test.mjs
```

## Reproduce the references and proofs

Run each command from the project root with the indicated optional tool installed.

```sh
# Python with SymPy 1.14.0
python oracle/radio/generate.py --check
# Lean 4.36.0, standard library only
(cd lean && lake build && lake env lean CheckAxioms.lean)
# Optional Wolfram Language cross-check
wolframscript -file oracle/radio/check.wls
```

[SymPy](../oracle/radio/generate.py) uses exact rational inputs and writes 50
significant decimal digits for nonzero values. It evaluates the complex feed
sums at 80 digits before forming power or quadratures. Omit `--check` to
regenerate, then inspect the changes. The [Wolfram script](../oracle/radio/check.wls)
checks 34 array, facet and radar values at 70-digit working precision with
absolute tolerance 10⁻⁴⁵, plus four algebraic identities or bounds. A Wolfram
kernel was unavailable during development, so that script remains unverified.

## What the checks mean

Azimuth runs clockwise from +y towards +x and elevation from the horizontal
towards +z, both in degrees. The unit vector **u** points towards the observer.

- **Arrays.** For N uniform feeds and adjacent residual phase δ, count the
  N−k feed pairs at separation k. The normalised power factor is
  (N + 2 Σₖ (N−k) cos(kδ)) / N² for k = 1…N−1. This stays finite at
  grating lobes and independently checks the lab’s sine quotient. The
  vertical short-dipole factor is 1−u_z². A backed array suppresses the
  rear half-plane. Cases include a true null and a nearby nonzero sample.
- **Planar feeds.** Positions and distances are in wavelengths. With time
  dependence exp(iωt), the far-field phase is φ + 2π **r**·**u** and the
  probe phase is φ − 2πd. Both phasor sums divide by total feed amplitude.
  All-muted feeds return zero by convention. The probe scales each term by
  1/max(d, 0.15) and reports the real and negative imaginary parts. This
  capped radiation term omits reactive near fields. The test uses the
  continuous probe, outside the quantised display path.
- **Radar.** For positive closing speed v and range R, the round-trip delay
  is 2R/c and Doppler is 2v/λ. Rectangular bandwidth B and dwell T give
  first zeros at c/(2B) and λ/(2T), respectively. The reference multiplies
  squared sinc functions of delay and Doppler offsets. Inputs use GHz, MHz,
  ms, m and m/s. Output delay is in µs and Doppler in Hz.
- **Facets.** Cross products supply area and unit normal **n** for nondegenerate
  triangles in metres. The two-sided illustrative return is
  (3μ² + 17μ³²)/20 with μ = **n**·**u**. Compare each weight, its area-weighted
  mean and the extrema of −**r**·**u**. This excludes shadowing and coherent
  scattering. It gives relative power, without a calibration in square metres.
- **Yee lattice.** Construct the sparse oriented face–edge incidence matrix D.
  In electric units H denotes Z₀H. Apply H ← H − S D E and then
  E ← E + (S/εᵣ) Dᵀ H twice to exact rational impulses. Compact support keeps
  the probes independent of the boundaries. The tests use undamped TMz
  vacuum and a homogeneous 3D dielectric with εᵣ = 2.25. No feed, absorber
  or interface enters this comparison.

[Lean](../lean/EMKitChecks/Radio.lean) proves the squared length of any finite sum
of unit phasors with nonnegative amplitudes is bounded by the squared total
amplitude. Conjugate steering attains that bound before phase rounding.
It also proves facet reversal symmetry and 0 ≤ return ≤ μ² ≤ 1.

For a homogeneous, lossless, transverse Fourier mode let
q = S² Σᵢ sin²(kᵢ Δx/2) / εᵣ. Lean checks the double-curl reduction to
E′ = 2(1−2q)E − E₋ and the bound 0 ≤ q ≤ 363/400 for S = 11/20,
εᵣ ≥ 1 and up to three axes. The conserved quadratic form
(1−q)(E−E₋)² + q(E+E₋)² is positive definite for 0 < q < 1.
The zero mode is excluded from that positivity claim. The proofs use exact
ordered-ring algebra. They give no rounding-error bound or stability guarantee
for driven, lossy or heterogeneous grids.

## Observed errors

The following are absolute differences against the nearest binary64 values
of the references on Node 24.22.3. The 172 comparisons include the JavaScript and WebAssembly SIMD grid
updates and the accelerated angular sweep. Each run reports the worst samples. Tolerances cover rounding in these samples only. The grid stores binary32
values and coefficients. Other calculations use binary64.

| Sample set | Values | Tolerance | Largest observed | Where |
|---|---:|---:|---:|---|
| Uniform array | 6 | 2 × 10⁻¹⁴ | 6.66 × 10⁻¹⁶ | 13 feeds, −22.7° |
| Planar feeds | 12 | 2 × 10⁻¹⁴ | 6.66 × 10⁻¹⁶ | Real part at (1.4, −0.9) |
| Radar | 10 | 5 × 10⁻¹³ | 1.55 × 10⁻¹⁵ | Map power at 9.6 GHz |
| Facets | 21 | 2 × 10⁻¹⁴ | 1.78 × 10⁻¹⁵ | Third face at 37° |
| SIMD angular sweep | 3 | 2 × 10⁻¹⁴ | 5.55 × 10⁻¹⁶ | 37° |
| TMz grid, both backends | 48 | 2 × 10⁻⁷ | 3.77 × 10⁻⁸ | E_z at the impulse |
| 3D grid, both backends | 72 | 2 × 10⁻⁷ | 1.71 × 10⁻⁸ | Z₀H_z at the impulse |

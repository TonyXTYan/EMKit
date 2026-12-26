# First-order proton spectra

[The model](../js/spectrum.js) takes assigned proton environments. It assumes
weak coupling, equivalent spin-½ neighbours and equal response per proton.
Chemical shifts are in ppm relative to a common zero. Higher shifts mean
higher resonance frequencies and appear on the left of a conventional plot.

Each group has a centre `ppm` from −1 to 15, a positive integer proton count
`h`, an integer neighbour count `n` from 0 to 6 and a coupling magnitude `j`
in Hz. Set `j` to zero for a singlet and to a positive value otherwise.
The optional `label` has no effect on the calculation.

- `multiplet(n)` names the pattern from singlet to septet.
- `lines(groups, mhz = 400)` returns components from highest to lowest ppm,
  each with its `ppm`, `area` in proton units (H) and zero-based `group` index.
  The proton reference frequency `mhz` ranges from 60 to 800 MHz.
- `spectrum(groups, mhz = 400, widthHz = 1.2)` returns those `lines`,
  `intensity(ppm)` in H/ppm and `integral(ppm)` in H. The full width at half
  maximum ranges from 0.2 to 8 Hz. The integral runs from +∞ down to the
  query shift. At −∞ it counts all protons. No display window clips a line.

Each neighbour shifts a transition by +J/2 or −J/2 Hz with equal probability.
For k negative shifts among n neighbours the offset is (n/2 − k)J Hz, and
the area is h times the binomial coefficient C(n,k) divided by 2ⁿ. One ppm
corresponds to `mhz` Hz, so increasing the field narrows a multiplet in ppm.

For a line of area A and half-width a in ppm, let x be the query shift minus
the line centre. Its Lorentzian intensity is Aa/[π(x² + a²)]. Its contribution
to the integral is A atan2(a, x)/π. Coincident lines add. An empty group
list gives zero. Invalid numerical parameters, including the singular zero
linewidth, raise `RangeError`.

This approximation breaks down when coupled groups differ in frequency by
an amount comparable to J. The model omits strong coupling, unequal coupling
networks, exchange dynamics, impurities and solvent effects. Supplied shifts
and assignments determine the answer within the game. A real spectrum may
fit several structures.

## Independent checks

Run `node --test tests/spectrum.test.mjs`. The tests enumerate all neighbour
orientations, then independently transform a time signal. With u = πwt for
width w in Hz and time t in seconds, the normalised decay in the group's
rotating frame is S(u) = exp(−u) cosⁿ(Ju/w). For a query offset Δ in Hz,
set b = 2Δ/w. Integrating S(u) cos(bu) from zero to infinity gives intensity
relative to the unsplit peak. The cumulative fraction is ½ minus the integral
of S(u) sin(bu)/(πu) over the same interval.

Four-point Gauss–Legendre integration on 4,096 panels up to u = 40 gave a
largest absolute difference of 5.70 × 10⁻¹⁴ in 21 cases, for the doublet
intensity 2.5 widths above its centre. The tolerance is 2 × 10⁻¹². Converting
the 7.2 Hz splittings back from ppm differed by at most 4.38 × 10⁻¹³ Hz at
400 MHz, against a tolerance of 3 × 10⁻¹² Hz. These observations use binary64
on Node 24.22.3 and cover only the cases tested.

## Equimolar mixtures

Combine the proton groups of two distinct substances in decreasing shift
order. Each contributes one molecule's worth of protons. With equal molar
amounts and equal response per proton, both intensity and cumulative area
are sums of the two pure signals. This assumes mixing leaves the shifts,
couplings and widths unchanged. It also assumes the substances do not react.

Overlapping lines give useful clues. Ethyl acetate and ethyl propanoate
share a triplet at 1.26 ppm with J = 7.1 Hz. Together its lines contribute
1.5, 3 and 1.5 H. Methyl tert-butyl ether (MTBE) contributes a 9H singlet
at 1.19 ppm, exactly on the central 1.5H line of methoxyethane's triplet.
The 10.5H centre has two 0.75H neighbours. These coincidences are specific
to the [rounded inputs](samples.md).

Run `node --test tests/mixture-spectra.test.mjs`. All 28 × 27 / 2 = 378
pairs were checked at 200, 400 and 600 MHz. The shifts and J values in
this set allow independent enumeration of each neighbour orientation
in integer units of 0.05 Hz. Grouping by frequency gave exactly the same
areas as the model. At each field all 378 lists of frequencies and relative
areas were distinct after merging coincident lines and removing the overall
gain. This checks the ideal spectra. Finite resolution can hide differences.

At 1.2 Hz linewidth, comparison against the sum of two separate calculations
covered every line centre and both half-height offsets, 35,964 evaluations
of each quantity. The largest intensity and cumulative area differences were
both at 400 MHz, for MTBE with durene at 2.21 ppm and ethyl acetate with
durene at 1.26 ppm respectively. These are binary64 observations on Node
24.22.3.

| Absolute difference | Largest observed | Tolerance |
| --- | ---: | ---: |
| Frequency against integer enumeration, Hz | 4.55 × 10⁻¹³ | 10⁻¹⁰ |
| Total area against proton count, H | 3.55 × 10⁻¹⁵ | 10⁻¹² |
| Intensity, H/ppm | 9.09 × 10⁻¹³ | 10⁻¹⁰ |
| Cumulative area, H | 1.07 × 10⁻¹⁴ | 10⁻¹² |

# First-order proton spectra

[The model](../js/spectrum.js) takes assigned proton environments. It assumes
weak coupling, equivalent spin-½ neighbours and equal response per proton.
Chemical shifts are in ppm relative to a common zero. Higher shifts mean
higher resonance frequencies and appear on the left of a conventional plot.

Each group has a centre `ppm` from −1 to 15, a positive integer proton count
`h`, an integer neighbour count `n` from 0 to 6 and a coupling magnitude `j`
in Hz. Set `j` to zero for a singlet and to a positive value otherwise.
The optional `weight` gives the number of molar parts of that compound and
defaults to 1. Both `weight` and `h` must be positive safe integers, with
`weight * h` at most `Number.MAX_SAFE_INTEGER` ($2^{53}-1$).
The optional `label` has no effect on the calculation.

- `multiplet(n)` names the pattern from singlet to septet.
- `lines(groups, mhz = 400)` returns components from highest to lowest ppm,
  each with its `ppm`, `area` in proton units (H) and zero-based `group` index.
  The proton reference frequency `mhz` ranges from 60 to 800 MHz.
- `spectrum(groups, mhz = 400, widthHz = 1.2)` returns those `lines`,
  `intensity(ppm)` in H/ppm and `integral(ppm)` in H. The full width at half
  maximum ranges from 0.2 to 8 Hz. The integral runs from $+\infty$ down to the
  query shift. At $-\infty$ it counts all protons weighted by molar parts. No
  display window clips a line.

Each neighbour shifts a transition by $+J/2$ or $-J/2$ Hz with equal probability.
For $k$ negative shifts among $n$ neighbours the offset is $(n/2-k)J$ Hz, and
the area is `weight × h` times the binomial coefficient $\binom{n}{k}$ divided by $2^n$. One ppm
corresponds to `mhz` Hz, so increasing the field narrows a multiplet in ppm.

For a line of area $A$ and half-width $a$ in ppm, let $x$ be the query shift minus
the line centre. Its Lorentzian intensity is $Aa/[\pi(x^2+a^2)]$. Its contribution
to the integral is $A\,\operatorname{atan2}(a,x)/\pi$. Coincident lines add. An empty group
list gives zero. Invalid numerical parameters, including the singular zero
linewidth, raise `RangeError`.

This approximation breaks down when coupled groups differ in frequency by
an amount comparable to $J$. The model omits strong coupling, unequal coupling
networks, exchange dynamics, impurities and solvent effects. Supplied shifts
and assignments determine the answer within the game. A real spectrum may
fit several structures.

## Independent checks

Run `node --test tests/spectrum.test.mjs`. The tests enumerate all neighbour
orientations, then independently transform a time signal. With $u=\pi wt$ for
width $w$ in Hz and time $t$ in seconds, the normalised decay in the group's
rotating frame is $S(u)=\exp(-u)\cos^n(Ju/w)$. For a query offset $\Delta$ in Hz,
set $b=2\Delta/w$. Integrating $S(u)\cos(bu)$ from zero to infinity gives intensity
relative to the unsplit peak. The cumulative fraction is ½ minus the integral
of $S(u)\sin(bu)/(\pi u)$ over the same interval.

Four-point Gauss–Legendre integration on 4,096 panels up to $u=40$ gave a
largest absolute difference of $5.70\times10^{-14}$ in 21 cases, for the doublet
intensity 2.5 widths above its centre. The tolerance is $2\times10^{-12}$. Converting
the 7.2 Hz splittings back from ppm differed by at most $4.38\times10^{-13}$ Hz at
400 MHz, against a tolerance of $3\times10^{-12}$ Hz. These observations use binary64
on Node 24.22.3 and cover only the cases tested.

## Two-component mixtures

Combine the proton groups of two distinct substances in decreasing shift
order. For m molar parts of A and n of B, give every A group weight m
and every B group weight n. Each group's proton count and neighbour count
stay fixed. Its area scales with the amount of its compound. The resulting
intensity is m times the pure A signal plus n times the pure B signal, and
the same rule holds for cumulative areas. This assumes mixing leaves the
shifts, couplings and widths unchanged and the substances do not react.

The [game](../labs/parts/ratios.js) uses the nine ratios 1∶4, 1∶3, 1∶2,
2∶3, 1∶1, 3∶2, 2∶1, 3∶1 and 4∶1. Use **areas** to recover the ratio.
For example, a 2H group from A and a 3H group from B with equal areas
imply $2m=3n$, hence A and B are present in a 3∶2 ratio.

Overlapping lines give useful clues. Ethyl acetate and ethyl propanoate
share a triplet at 1.26 ppm with $J=7.1$ Hz. At 1∶1 its lines contribute
1.5, 3 and 1.5 H. Methyl tert-butyl ether (MTBE) contributes a 9H singlet
at 1.19 ppm, exactly on the central 1.5H line of methoxyethane's triplet.
At 1∶1 the centre has area 10.5 H and the outer lines 0.75 H each.
At 2∶3 the centre has area $2\times9+3\times1.5=22.5$ H and each outer
line has area $3\times0.75=2.25$ H. These coincidences are specific to
the [rounded inputs](samples.md).

### Mixture checks

Run `node --test tests/mixture-spectra.test.mjs`. The checks cover all
$50\times49/2=1{,}225$ distinct pairs in all nine proportions at 200, 400 and
600 MHz. The reference enumerates every neighbour orientation independently
for each pure substance. With these shifts, couplings and fields, all
frequencies are integer multiples of 0.05 Hz. At most six neighbours
split a group, so the areas are integer multiples of 1/64 H.

Weighting these integer counts and adding all contributions at each
frequency agreed exactly with the model's line areas. Dividing the merged
counts by their greatest common divisor removes the overall gain. At each
field all 11,025 lists of frequencies and relative areas were distinct.
This checks the ideal spectra. Finite resolution can hide differences.

At 1.2 Hz linewidth, comparison against the weighted sum of two pure spectra
covered every component centre and both half-height offsets ($\pm0.6$ Hz).
This gives 928,746 evaluations of each quantity, including repeated shifts.
The table gives the largest absolute differences observed in binary64 on
Node 24.22.3 and one case attaining each.

| Quantity | Largest observed | Tolerance | Compounds, molar parts and field |
| --- | ---: | ---: | --- |
| Frequency, Hz | $4.55\times10^{-13}$ | $10^{-10}$ | Ethyl acetate and ethyl formate, 1∶4 at 400 MHz, 8.05 ppm |
| Total area, H | $2.84\times10^{-14}$ | $10^{-12}$ | tert-Butyl acetate and propane, 4∶1 at 200 MHz |
| Intensity, H/ppm | $5.46\times10^{-12}$ | $10^{-10}$ | Diethyl ether and durene, 2∶3 at 600 MHz, 2.21 ppm |
| Cumulative area, H | $3.55\times10^{-14}$ | $10^{-12}$ | Ethyl propanoate and durene, 2∶3 at 400 MHz, 1.26 ppm |

# Reading the unknowns

The [sample bank](../labs/parts/samples.js) contains 15 idealised proton spectra.
Each round has one pure substance and three alternatives. Identification means
finding the best match **among those four**. A real spectrum alone need not
determine a unique structure.

For example, ethyl acetate and methyl propanoate both have formula C₄H₈O₂.
Both give a triplet, a quartet and a singlet. Find the group on oxygen.
Ethyl acetate puts the **quartet** near 4 ppm because that group is OCH₂.
Methyl propanoate puts the **singlet** there because that group is OCH₃.
The area counts the protons in a group even when its lines have different heights.

## What the numbers mean

Each row gives a shift in ppm relative to tetramethylsilane (TMS), the number
of protons, the number of equivalent coupling neighbours and the spacing J in
Hz. A singlet has no resolved splitting in this model. A 4H quartet can come
from **two** equivalent CH₂ groups, each coupled to its own three neighbours.
See the [spectrum model](spectrum.md) for the line shapes and integrals.

The inputs are rounded teaching examples. The decimal places keep nearby
signals distinct and carry no experimental uncertainty. For background see
John McMurry, [*Organic Chemistry*, chapter 13](https://openstax.org/details/books/organic-chemistry)
and the solvent tables of [Gottlieb, Kotlyar and Nudelman](https://doi.org/10.1021/jo971176v)
and [Fulmer et al.](https://doi.org/10.1021/om100106e). For comparison with experimental
spectra by compound name, see [AIST SDBS](https://sdbs.db.aist.go.jp/).

The following broad windows are checks chosen for **this set**. Solvent,
temperature, concentration and substitution can move peaks outside them.

| Key | Proton environment | Shift in ppm |
| --- | --- | --- |
| K | Alkyl methyl remote from oxygen | 0.8–1.6 |
| C | Carbon next to a carbonyl | 1.8–2.8 |
| O | Saturated carbon bonded to oxygen | 3.0–5.2 |
| F | Formate HCOO | 7.8–8.4 |
| A | Aromatic ring | 6.5–8.5 |
| B | Methyl bonded to an aromatic ring | 2.0–3.0 |

All resolved couplings are between protons on adjacent saturated carbons,
modelled with J between 6 and 8 Hz. Small long-range couplings, including those
in formates and p-xylene, are omitted. The ring protons in p-xylene are
equivalent by symmetry. The samples avoid exchangeable OH and NH protons.
There are no solvent lines, impurities or satellites.

## Checks

Run `node --test tests/samples.test.mjs`. At 400 MHz the closest pair of
lines from different groups occurs in ethyl propanoate. Its triplet centres
are 1.26 and 1.14 ppm. The gap between the inner lines is
400 × (1.26 − 1.14) − 7.1 − 7.5 = **33.4 Hz**. At 200 and 600 MHz the
corresponding minima are 9.4 and 57.4 Hz. All three exceed the 9 Hz test
threshold. At 60 MHz, outside the game, the centres are only 7.2 Hz apart
and the two patterns overlap.
A higher operating frequency separates the centres in Hz while J stays fixed.

The tests use binary64 arithmetic and compare all 37 groups with the windows
above. Formula counts and integrated proton counts agree exactly. Each
coupled pair gives the same count of interactions from either side, h₁n₁ = h₂n₂.
Every sample has a different list of group centres even after rounding to
0.1 ppm. These checks assess internal consistency, without claiming the
tabulated shifts or couplings are measured to that precision.

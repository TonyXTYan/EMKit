# Reading the unknowns

The [sample bank](../labs/parts/samples.js) contains 28 pure substances in
five families. The game uses their idealised proton spectra for both individual
unknowns and mixtures. Identification means finding the best match among the
offered choices. A real spectrum alone need not determine a unique structure.

| Family | Substances | What to look for |
| --- | ---: | --- |
| Esters | 8 | Work out which side of the ester carries each alkyl group. |
| Ketones | 5 | Find the protons on the carbons next to the carbonyl. |
| Ethers | 5 | Compare the two groups bonded to oxygen. |
| Arenes | 5 | Count the equivalent ring protons before assigning side chains. |
| Chloroalkanes | 5 | Distinguish one chlorine on each carbon from two on the same carbon. |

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
signals distinct and do not indicate measurement precision. For background see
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
| B | Carbon bonded to an aromatic ring | 2.0–3.0 |
| L | Carbon bearing one chlorine | 3.1–4.5 |
| D | Carbon bearing two chlorines | 5.0–6.2 |
| X | Methyl next to a carbon bearing chlorine | 1.2–2.4 |

All resolved couplings are between protons on adjacent saturated carbons,
modelled with J between 6 and 8 Hz. Small long-range couplings, including those
in formates and arenes, are omitted. All five arenes were chosen for symmetry
that makes their ring protons equivalent. Other substituted benzene rings can
show several overlapping multiplets. Chlorine nuclei are not counted in the
proton splitting rule. The samples avoid exchangeable OH and NH protons.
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

The tests use binary64 arithmetic and compare all 61 proton environments
with the windows above. For a compound with C carbons, H hydrogens and Cl
chlorines, C + 1 − (H + Cl)/2 counts rings plus double bonds in this set.
It gives four for an arene, one for an ester or ketone and zero for each
ether or chloroalkane. Formula counts and integrated proton counts agree exactly. Each
coupled pair gives the same count of interactions from either side, h₁n₁ = h₂n₂.
Every sample has a different list of group centres even after rounding to
0.1 ppm. These checks assess internal consistency, without claiming the
tabulated shifts or couplings are measured to that precision.

# Reading the unknowns

The [sample bank](../labs/parts/samples.js) contains 50 pure substances in
nine families. The game uses their idealised proton spectra for both individual
unknowns and mixtures. Identification means finding the best match among the
offered choices. A real spectrum alone need not determine a unique structure.

| Family | Substances | What to look for |
| --- | ---: | --- |
| Esters | 8 | Work out which side of the ester carries each alkyl group. |
| Ketones | 5 | Find the protons on the carbons next to the carbonyl. |
| Ethers | 5 | Compare the two groups bonded to oxygen. |
| Arenes | 5 | Count the equivalent ring protons before assigning side chains. |
| Chloroalkanes | 5 | Distinguish one chlorine on each carbon from two on the same carbon. |
| Nitriles | 6 | Look for a CH, CH₂ or CH₃ next to C≡N. The nitrile carbon carries no proton. |
| Bromoalkanes | 5 | Check whether the carbon bonded to bromine carries one proton or two. |
| Thioethers | 5 | Look for protons on carbons bonded to sulfur around 2–3 ppm. |
| Saturated hydrocarbons | 6 | Count the identical methyl groups or ring CH₂ groups. |

For example, ethyl acetate and methyl propanoate both have formula C₄H₈O₂.
Both give a triplet, a quartet and a singlet. Find the group on oxygen.
Ethyl acetate puts the **quartet** near 4 ppm because that group is OCH₂.
Methyl propanoate puts the **singlet** there because that group is OCH₃.
For a pure substance the area counts the protons in a group even when its
lines have different heights. In a mixture, multiply that count by the molar
parts of the substance. For instance, two parts of acetonitrile give the
same area as one part of dimethyl sulfide because 2 × 3H = 1 × 6H.

## What the numbers mean

Each row gives a shift in ppm relative to tetramethylsilane (TMS), the number
of protons, the number of equivalent coupling neighbours and the spacing J in
Hz. A singlet has no resolved splitting in this model. A 4H quartet can come
from **two** equivalent CH₂ groups, each coupled to its own three neighbours.
In propane the central CH₂ sees six methyl protons. Its 2H septet pairs
with a 6H triplet, while an isopropyl group gives a 1H septet and a 6H doublet.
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
| K | Methyl bonded to a saturated carbon with no halogen | 0.8–1.6 |
| C | Carbon next to a carbonyl | 1.8–2.8 |
| O | Saturated carbon bonded to oxygen | 3.0–5.2 |
| F | Formate HCOO | 7.8–8.4 |
| A | Aromatic ring | 6.5–8.5 |
| B | Carbon bonded to an aromatic ring | 2.0–3.0 |
| L | Carbon bearing one chlorine | 3.1–4.5 |
| D | Carbon bearing two chlorines | 5.0–6.2 |
| R | Carbon bearing one bromine | 3.1–4.5 |
| T | Carbon bearing two bromines | 4.6–6.2 |
| X | Methyl next to a carbon bearing chlorine or bromine | 1.2–2.6 |
| N | Carbon next to one nitrile group | 1.9–3.1 |
| Y | Carbon between two nitrile groups | 3.2–4.0 |
| S | Carbon bonded to sulfur | 1.8–3.1 |
| H | CH₂ in propane, cyclopentane or cyclohexane | 1.0–1.8 |
| P | CH₂ in cyclopropane | 0.0–0.5 |

All resolved couplings are between protons on adjacent saturated carbons,
modelled with J between 6 and 8 Hz. Small long-range couplings, including those
in formates and arenes, are omitted. All five arenes were chosen for symmetry
that makes their ring protons equivalent. Other substituted benzene rings can
show several overlapping multiplets. Only neighbouring protons enter the
splitting rule. Couplings to chlorine, bromine and nitrogen are unresolved
in these examples. The samples avoid exchangeable OH and NH protons.
There are no solvent lines, impurities or satellites.

In the condensed formulae, `c-` denotes a ring. The model assumes rapid
conformational changes at room temperature. For example, cyclohexane chair
flips exchange axial and equatorial positions, giving a single 12H signal.
Cooling can slow the exchange enough to resolve two environments.

## Checks

Run `node --test tests/samples.test.mjs`. Among the pure spectra at 400 MHz
the closest lines from different groups occur in ethyl propanoate. Its triplet centres
are 1.26 and 1.14 ppm. The gap between the inner lines is
400 × (1.26 − 1.14) − 7.1 − 7.5 = **33.4 Hz**. At 200 and 600 MHz the
corresponding minima are 9.4 and 57.4 Hz. All three exceed the 9 Hz test
threshold. At 60 MHz, outside the game, the centres are only 7.2 Hz apart
and the two patterns overlap.
A higher operating frequency separates the centres in Hz while J stays fixed.

The tests use binary64 arithmetic and compare all 94 proton environments
with the windows above and an independent count of protons in each group.
For the elements in this set, C + 1 + (N − H − Cl − Br)/2 gives the
degree of unsaturation. Each ring or double bond contributes one and each
nitrile triple bond contributes two. The tests check this value by family,
compare the two displayed formulae atom by atom and require the integrated
proton counts to agree exactly. Each coupled pair gives the same count of
interactions from either side, h₁n₁ = h₂n₂.

All shifts use steps of 0.01 ppm and all couplings use steps of 0.1 Hz.
Every pure sample has a different list of group centres on that grid.
Rounding to tenths of a ppm would hide the difference between the singlets
of acetonitrile (2.10 ppm) and dimethyl sulfide (2.12 ppm). In a real
experiment a single line and an unknown concentration would leave little
evidence for distinguishing such close alternatives.

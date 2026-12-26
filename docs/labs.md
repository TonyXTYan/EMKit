# NMR detective

Run `npm run labs` from the repository root with Node 22 or later. Open
`dist/index.html` in a browser or copy that single file to another computer.
It includes both tabs and needs no server, packages or network connection.

## Identify five unknowns

Each set contains five different unknowns. Choose a difficulty and a chemical
family. The family filter applies to the unknowns and all four choices.

- **Single** asks you to identify one compound.
- **Mixture** asks for two compounds. The known molar ratio starts at 1∶1.
  Change it below the cards to watch the same two compounds in different
  proportions. The setting stays in effect for the next tube.
- **Ratios** asks for both compounds and their hidden molar ratio. Each set
  includes five different pairs, with the larger amount equal to 1, 1.5, 2,
  3 or 4 times the smaller amount. The more abundant compound can appear
  first or second. There are **11,025** possible combinations across the bank.

| Family | Single compounds | Distinct pairs within the family |
| --- | ---: | ---: |
| Esters | 8 | 28 |
| Ketones | 5 | 10 |
| Ethers | 5 | 10 |
| Arenes | 5 | 10 |
| Chloroalkanes | 5 | 10 |
| Nitriles | 6 | 15 |
| Bromoalkanes | 5 | 10 |
| Thioethers | 5 | 10 |
| Saturated hydrocarbons | 6 | 15 |
| **All families, including cross-family pairs** | **50** | **1,225** |

1. Select a signal on the blue trace, or use the arrows below it. The
   magnified view gives the chemical shift, splitting, coupling and area.
   The orange staircase shows how much area each signal contributes.
2. Compare the four structures. For instance, a triplet and a quartet with
   the same J often belong to an ethyl group. The quartet's position can
   tell you whether the CH₂ is bonded to oxygen.
3. Pick the structures with a tap or the **A** to **D** keys. Select a mixture
   choice again to remove it. In **Ratios**, choose the ratio in the order
   shown beside the control. The order of your clicks has no effect. Press
   **Check answer**. A complete match earns 100 points. Getting both compounds
   right but missing the ratio earns 50. A hint costs 25 points from the
   points earned on that tube. An incorrect identification scores zero.
4. Inspect the signals again. Blue circles mark the sites responsible for
   the selected signal, including any equivalent partners. Choose **Next
   sample** to continue. After five samples, review the score and play again.

## Separate a mixture

The blue trace adds the two signals. Each group's area is proportional to
the number of protons in that group times the amount of its compound. Two
groups can have exactly the same chemical shift. Select their separate ppm
labels or use the arrows to inspect each ideal contribution. After answering,
choose either compound below the inspector to see its trace in blue with
the mixture in grey, on the same axes. **Both** restores the full spectrum.

For a challenge, try `?mode=mixture&seed=30` with the current bank. Look
for two contributions at a shared shift. Once you have checked your answer,
compare the components to see how one peak can hide two groups.

## Work out a molar ratio

Pick a signal from each compound. Divide its relative area by the number
of equivalent protons that give that signal in one molecule. For example,
suppose compound A has a 3H singlet with area 9 and compound B has a 2H
quartet with area 4. The relative amounts are 9 ÷ 3 = 3 and 4 ÷ 2 = 2.
Select **3∶2**, which means **60% A and 40% B by mole**. The percentages
describe amounts of molecules. Heavier molecules contribute more mass per mole.

The [50 substances](samples.md) use [first-order proton spectra](spectrum.md).
The inspector gives the proton count in **Single** and in the known 1∶1
mixture. Otherwise it shows relative area. In **Ratios**, the solution
works through one group from each compound. The calculation assumes equal
response per proton and shows ideal contributions even where peaks overlap.
The game asks which candidate fits best. It cannot identify an arbitrary
substance or mixture from measured data.

Try the same sample at 200 and 600 MHz. Shifts stay fixed in ppm and the
spacing of a split signal stays fixed in Hz. The main trace shows the
change in spacing in ppm. The magnified view fits wider patterns to its box.

## Explore the signal

The **Spin echo** tab models a separate [ensemble experiment](nmr.md).
Drag to rotate the picture or select a time on the receiver trace. Choose
**Free decay**, press **Play** and fire the 180° pulse between 25 and 175 ms.
Use **Go to echo** to inspect the signal after a second equal interval.
**Challenges** offers three targets. Switching tabs keeps your game in progress.

The spectrum game models the output of a spectrometer. The echo experiment
follows bulk magnetisation in a rotating frame. For a single spin's quantum
state and measurements, see [QMKit](https://github.com/TonyXTYan/QMKit).

## Use in a class or on another page

Serve the contents of `dist/` on any static host. Paths below are relative
to that directory. A numeric seed repeats the same deal and choice order
for everyone using the same version.

| Path | What opens |
| --- | --- |
| `lab/nmr/?seed=42&mhz=400&integrals=on` | The game, with the same five unknowns for the class |
| `lab/nmr/?mode=mixture&family=ethers&seed=17` | Five ether pairs with adjustable amounts |
| `lab/nmr/?mode=ratio&seed=5` | Five pairs with unknown amounts |
| `lab/spin-echo/?tau=120&time=240&play=off` | The companion experiment at the echo |
| `embed/nmr/?seed=42&theme=light` | The playable game without the tab bar |
| `embed/spin-echo/?controls=on&time=30` | An interactive receiver and controls |

`mode` accepts `pure` (the default), `mixture` or `ratio`. `family` accepts `all`
(the default), `esters`, `ketones`, `ethers`, `arenes`, `chloroalkanes`,
`nitriles`, `bromoalkanes`, `thioethers` or `hydrocarbons`.

To embed the game in a page at the root of the static site, use a relative link.

```html
<iframe src="embed/nmr/?seed=42" title="NMR detective"
        style="width:100%;height:800px;border:0"></iframe>
```

## Run without a browser

The [lab entry points](../labs/index.js) follow the other physics kits.
`mount` displays a picture, `run` creates a headless experiment and `still`
returns SVG. The full game controls live in the generated pages.

```js
import { run, still } from "./labs/index.js";

const game = run("nmr", {}, { seed: 42 });
game.act("inspect", 1);
console.log(game.readings);
const svg = still("nmr", { seed: 42, width: 900, height: 360 });
```

Run `npm test` for the game rules, diagram assignments, numerical comparisons
and page builds. [Source notes](provenance.md) describe the shared interface.

# NMR detective

Run `npm run labs` from the repository root with Node 22 or later. Open
`dist/index.html` in a browser or copy that single file to another computer.
It includes both tabs and needs no server, packages or network connection.

## Identify five unknowns

Select **Single** for one compound or **Mixture** for two in equal molar
amounts. Pick a chemical family to practise a particular pattern. The filter
applies to both the unknowns and the four possible answers. With **All
families**, a mixture can contain compounds from different families.

| Family | Single compounds | Distinct pairs within the family |
| --- | ---: | ---: |
| Esters | 8 | 28 |
| Ketones | 5 | 10 |
| Ethers | 5 | 10 |
| Arenes | 5 | 10 |
| Chloroalkanes | 5 | 10 |
| **All families, including cross-family pairs** | **28** | **378** |

1. Select a signal on the blue trace, or use the arrows below it. The
   magnified view gives the chemical shift, splitting, coupling and proton
   count. The orange staircase shows how much area each signal contributes.
2. Compare the four structures. For instance, a triplet and a quartet with
   the same J often belong to an ethyl group. The quartet's position can
   tell you whether the CH₂ is bonded to oxygen.
3. Select one structure or both components of a mixture, then **Check answer**.
   The **A** to **D** keys work too. Select a mixture choice again to remove
   it. A complete match earns 100 points, or 75 if you took a hint. A partial
   match or a miss scores zero.
4. Inspect the signals again. Blue circles mark the sites responsible for
   the selected signal, including any equivalent partners. Choose **Next
   sample** to continue. After five samples, review the score and play again.

## Separate a mixture

The blue trace adds the two signals. A group of three protons contributes the
same area in either compound because the amounts in moles are equal. Two
groups can have exactly the same chemical shift. Select their separate ppm
labels or use the arrows to inspect each ideal contribution. After answering,
choose either compound below the inspector to see its trace in blue with
the mixture in grey, on the same axes. **Both** restores the full spectrum.

For a challenge, try `?mode=mixture&seed=10` with the current bank. Look
for two contributions at a shared shift. Once you have checked your answer,
compare the components to see how one peak can hide two groups.

The [28 substances](samples.md) use [first-order proton spectra](spectrum.md).
The sample bank provides assignments, so the inspector can show absolute
hydrogen counts. A real uncalibrated integral usually gives only a ratio.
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
| `lab/nmr/?mode=mixture&family=ethers&seed=17` | Five equimolar pairs from the ethers |
| `lab/spin-echo/?tau=120&time=240&play=off` | The companion experiment at the echo |
| `embed/nmr/?seed=42&theme=light` | The playable game without the tab bar |
| `embed/spin-echo/?controls=on&time=30` | An interactive receiver and controls |

`mode` accepts `pure` (the default) and `mixture`. `family` accepts `all`
(the default), `esters`, `ketones`, `ethers`, `arenes` or `chloroalkanes`.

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

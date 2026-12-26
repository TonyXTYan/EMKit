# NMR detective

Run `npm run labs` from the repository root with Node 22 or later. Open
`dist/index.html` in a browser or copy that single file to another computer.
It includes both tabs and needs no server, packages or network connection.

## Identify five unknowns

1. Select a signal on the blue trace, or use the arrows below it. The
   magnified view gives the chemical shift, splitting, coupling and proton
   count. The orange staircase shows how much area each signal contributes.
2. Compare the four structures. For instance, a triplet and a quartet with
   the same J often belong to an ethyl group. The quartet's position can
   tell you whether the CH₂ is bonded to oxygen.
3. Select a structure or press **A** to **D**, then **Check answer**.
   A match earns 100 points, or 75 if you took a hint. A miss scores zero.
4. Inspect the signals again. Blue circles mark the sites responsible for
   the selected signal, including any equivalent partners. Choose **Next
   sample** to continue. After five samples, review the score and play again.

The [15 substances](samples.md) use [first-order proton spectra](spectrum.md).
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
| `lab/spin-echo/?tau=120&time=240&play=off` | The companion experiment at the echo |
| `embed/nmr/?seed=42&theme=light` | The playable game without the tab bar |
| `embed/spin-echo/?controls=on&time=30` | An interactive receiver and controls |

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

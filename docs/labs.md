# NMR detective

Run `npm run labs` from the repository root with Node 22 or later. Open
`dist/index.html` in a browser or copy that single file to another computer.
The file includes NMR detective and Spin echo and needs no server, packages or network connection.
The [public site](https://tonyxtyan.github.io/EMKit/) opens with a front page of all labs instead, which
`npm run pages` builds. When the offline build is served over HTTP, **All labs** also opens the [antenna and radar sandboxes](../labs/radio/README.md)
and the [wave experiments](waves.md).
Serve the entire `dist/` directory to include their JavaScript modules, fonts and styles.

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

Open **Simulation** and try the same sample at 200 and 600 MHz. Shifts stay fixed in ppm and the
spacing of a split signal stays fixed in Hz. The main trace shows the
change in spacing in ppm. The magnified view fits wider patterns to its box.

## Explore the signal

Choose **All labs → Spin echo** for a separate [ensemble experiment](nmr.md).
Drag to rotate the picture or select a time on the receiver trace. Choose
**Free decay**, press **Play** and fire the 180° pulse between 25 and 175 ms.
Use **Go to echo** to inspect the signal after a second equal interval.
**Challenges** offers three targets. Adjust the spread, offset, T₁ and T₂
under **Simulation**. Return to NMR detective through **All labs** or the
related link at the foot of the page. Your choices and score stay in place
when you switch labs within the page.

The spectrum game models the output of a spectrometer. The echo experiment
follows bulk magnetisation in a rotating frame. For a single spin's quantum
state and measurements, see [QMKit](https://github.com/TonyXTYan/QMKit).

## View, Simulation and Export

- **View** changes how the lab looks. The page follows your system appearance
  until you choose Light or Dark. The canvas can follow the page or keep
  its own appearance. Try the compact Academic style or move the side panel.
  Press **S** to hide or show the panel. On narrow screens the panel sits below
  the experiment. You can also toggle integrals here or choose which receiver
  component Spin echo shows.
- **Simulation** changes the instrument or sample model. Open **Physicist**
  for a reading in context and the limits of the calculation. **Debug** shows
  the calculation backend, canvas dimensions and time spent on the last frame.
- **Export** lets you copy or edit settings. Use one `name=value` per line or
  paste a query string. Apply starts a fresh game or sets the echo experiment
  to the specified time. Omitted parameters return to their defaults.
  A game link repeats the deal from the first sample, including a known
  practice ratio. It leaves out guesses, hidden answers, hints and scores.
  The game also exports the current spectrum as SVG. Spin echo retains the
  kit’s picture, film, frame and numerical exports.

## Use in a class or on another page

The [public labs](https://tonyxtyan.github.io/EMKit/) are hosted on GitHub
Pages. The [Pages workflow](../.github/workflows/pages.yml) runs the tests,
builds the labs and [documentation](https://tonyxtyan.github.io/EMKit/docs/)
and publishes `dist/` when the site sources change on `main`.
For a complete local build, use Node 22 or later and Pandoc 3.
Run `npm run check:pages` to build the site and check
the generated links, equations and embedded labs. The guide list in
[`docs.mjs`](../labs/tools/docs.mjs) controls the sidebar and page names.
To republish the current version, choose **Actions → Pages → Run workflow**
and select `main`. Only `main` can deploy.

You can also serve `dist/` on any static host. Paths below are relative to
the site root. A numeric seed repeats the same deal and choice order for
everyone using the same version.

| Path | What opens |
| --- | --- |
| `./` | All labs with search and filters, as in `?filter=game` or `?q=radar`. Older links to it with `#nmr`, `#spin-echo` or a game's settings go on to the lab |
| `lab/slab/` | [Negative-index slab](slab.md) and image resolution |
| `lab/metasurface/` | [Programmable metasurface](metasurface.md) with editable tile phases |
| `lab/poling/` | [Nonlinear crystal](poling.md) with editable domains |
| `lab/antenna/` | Antenna array editor and radiation patterns |
| `lab/antenna/#pcb` | PCB design library with eight editable Butler inputs |
| `lab/pcb/` | [Edit a multilayer PCB](pcb.md) with live fields and an automatic port sweep |
| `lab/pcb/?view=far&design=patch&cycles=40` | Explore the 3D radiation pattern of four patches |
| `embed/pcb/?design=cubesat` | Full-wave sandbox with a clipped patch layout |
| `lab/radar/` | Radar scope and range–Doppler map |
| `lab/solid/` | 3D targets with angular response and range profile |
| `lab/shape/` | Draw a target and inspect its echoes |
| `lab/nmr/?seed=42&mhz=400&integrals=on` | The game, with the same five unknowns for the class |
| `lab/nmr/?mode=mixture&family=ethers&seed=17` | Five ether pairs with adjustable amounts |
| `lab/nmr/?p.mode=mixture&blend=3:2&p.mhz=600&seed=17` | A 3∶2 practice mixture at 600 MHz |
| `lab/nmr/?mode=ratio&seed=5` | Five pairs with unknown amounts |
| `lab/spin-echo/?tau=120&time=240&play=off` | The companion experiment at the echo |
| `embed/nmr/?seed=42&theme=light` | The playable game without the page menus |
| `embed/spin-echo/?controls=on&time=30` | An interactive receiver and controls |

`mode` accepts `pure` (the default), `mixture` or `ratio`. `family` accepts `all`
(the default), `esters`, `ketones`, `ethers`, `arenes`, `chloroalkanes`,
`nitriles`, `bromoalkanes`, `thioethers` or `hydrocarbons`.

The generated links use `p.` for lab parameters. Older links without the prefix
continue to work. A setting such as `appearance=system&canvas=dark` keeps the
picture dark as the page changes. `theme=light` also works for older links
and for an embedded picture. Angles in URLs are in degrees. Mount options
in JavaScript use radians for the camera.

Use **Export → Settings link** on the hosted page to share a link with someone
who has access. An offline file link points to the copy on your own computer.
Share that file and the settings text when working offline.
**Export → JavaScript** mounts a spectrum or experiment in a sized element
named `element` in the source project. **Export → iframe** on the hosted page
includes the game controls. To embed the game from a page at the root of
the static site, use a relative link.

```html
<iframe src="embed/nmr/?seed=42" title="NMR detective"
        style="width:100%;height:800px;border:0"></iframe>
```

## Put the spin echo on a TeXCast slide

[TeXCast](https://github.com/TonyXTYan/TeXCast) turns LaTeX into slides, as a PDF and as a
page that runs in a browser. The spin echo comes with a slide for it: LaTeX sets the words,
the steps move the clock, and the trace can be dragged to any time.

```sh
node labs/tools/slides.mjs spin-echo talk     # talk/spin-echo.tex and talk/emkit-spin-echo.js
path/to/texcast/tools/texcast -m slides -H talk/spin-echo.tex
```

Copy the slide into a deck of your own and keep the script beside it. `E` in the browser opens
the spread of the frequencies and T₂. QMKit's guide has
[the settings that every slide takes](https://github.com/TonyXTYan/QMKit/blob/main/docs/demos.md#on-a-texcast-slide).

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

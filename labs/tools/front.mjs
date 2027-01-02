// The front page of the hosted site, and what every lab's page has there besides: the way back to it, related labs and the row of kits.
// The parts come from the pages that the Physics Kits share, in pages/. The labs themselves are as they are in the portable build.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { labs as radio } from "../radio/web/labs.js";
import { sheet } from "./look.mjs";
import { abstract, below, belowCss, checks, css as shared, dress, dressed, finder, foot, intro, introScript, known, list, listScript, look, over, proved, share, viewScript } from "./pages/parts.mjs";
import { take } from "./pages/assets.mjs";
import { changes } from "./pages/dates.mjs";
import { docs, proofs } from "./reads.mjs";
import { native, writeNative } from "./native.mjs";
import { waveLabs } from "./waves.mjs";

const here = (name) => fileURLToPath(new URL(name, import.meta.url));
const safe = (text) => String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const KIT = "EMKit";
const LINKS = (up) => [[`${up}docs/`, "Documentation"], ["https://github.com/TonyXTYan/EMKit", "Code"]];

/** These led from one lab to the next, in rows of links that differed. The related labs do that now. */
const MOVED = `nav#related, footer.related { display: none !important; }
/* The bar over the lab hides the settings, in the same place in each one. */
:root:not([data-embedded="true"]) :is(#hide, #restore) { display: none !important; }
.bench > .figure { top: 53px; } /* under the bar */
#lab-title { font-weight: 500; }
#lab-title::after { content: ": "; }
/* The two menus that open in place are words in the bar as well. */
#lab-bar .lab-actions { display: flex; flex-wrap: nowrap; gap: 2px; margin: 0; }
#lab-bar .lab-actions > details { margin: 0; padding: 0; border: 0; }
#lab-bar .lab-actions > details > summary { display: flex; align-items: center; min-height: 44px; margin: 0; padding: 0 10px; color: var(--soft); background: none; border: 0; font: inherit; font-size: 15px; list-style: none; cursor: pointer; }
#lab-bar .lab-actions > details > summary::-webkit-details-marker { display: none; }
#lab-bar .lab-actions > details > summary:hover, #lab-bar .lab-actions > details[open] > summary { color: var(--ink); text-decoration: underline; text-underline-offset: 0.25em; }
`;

/** What a lab has in the bar besides what every lab has, in one order: what only that kind of lab has, then the guide, the view and the files. Each is a button of the lab's own page, by its id. */
function own(page) {
  if (/data-wave="/.test(page)) return [["guide", "Guide", "What to try, and the model"], ["view", "View", "Contrast, motion and text"], ["share", "Export", "Link, frame and picture"]];
  if (/id="import-board"/.test(page)) return [["designs", "Designs", "Antennas to start from"], ["import-board", "Import", "Open a Gerber or KiCad board"], ["guide", "Guide", "What to try, and the model"], ["export", "Export", "Link, picture and data"]];
  if (/id="scenes"/.test(page)) return [["scenes", "Scenes", "Setups to open, and yours"], ["guide", "Guide", "What to try, and the model"], ACTIONS.exec(page)[0]];
  return [["simulation", "Simulation", "Speed, model and checks"], ["guide", "Guide", "What to try, and the model"], ["view", "View", "Pictures and panel"], ["export", "Export", "Link, settings and picture"]];
}
const ACTIONS = /<div class="lab-actions"[\s\S]*?<\/details>\s*<\/div>/;

/** Old addresses of the front page, which was NMR detective until the labs had a page of their own: #nmr, #spin-echo, and a shared game. */
function forward() {
  const name = /^#(nmr|spin-echo)$/.exec(location.hash)?.[1];
  if (name || /[?&](p\.\w+|mode|family|mhz|integrals|blend|seed|appearance|canvas|experience)=/.test(location.search)) {
    location.replace(`lab/${name ?? "nmr"}/${location.search}`);
  }
}
/** A lab opens in the colours that a visitor chose on another page, "system" for the device's, and what is chosen in a lab goes to the other pages. High contrast is the labs' own, and stays. */
function agree() {
  try {
    const own = ["emkit-appearance", "physics-ui-theme"], known = ["system", "dark", "light"];
    const front = localStorage.getItem("qmkit-theme");
    if (known.includes(front)) for (const key of own) {
      const has = localStorage.getItem(key);
      if (!has || known.includes(has)) localStorage.setItem(key, front);
    }
    const read = () => own.map((key) => localStorage.getItem(key));
    const was = read();
    addEventListener("pagehide", () => {
      const now = read().find((it, i) => it !== was[i] && known.includes(it));
      if (now) for (const key of ["qmkit-theme", ...own]) localStorage.setItem(key, now);
    });
  } catch { /* each page has its own style then */ }
}

/** The short film beside the name: for now the Programmable metasurface lab, recorded from its own canvas over eight periods of the wave, until EMKit has a
 *  film of its own. To change it, put another pictures/intro.mp4 and intro.webp on the branch assets-only, 16 by 9, and say here what it shows. */
const FILM = {
  film: "pictures/intro.mp4", still: "pictures/intro.webp", more: { to: "lab/metasurface/", words: "Play with it" },
  label: "A wave that is reflected from a surface of 32 tiles and drawn together to a bright spot above it, without sound. Below it is how much goes in each direction.",
};

/** Labs whose stage is dark in both styles, so that one picture does for the two. */
const ONE = ["slab", "metasurface", "poling", "pcb"];
/** What the file names of a lab's pictures end in, each with the class that shows it in its own style alone. */
const looks = (name) => (ONE.includes(name) ? [["", ""]] : [["-dark", "when-dark"], ["-light", "when-light"]]);
/** What the pages take from the branch assets-only, at the commit in assets-only.lock: the film, and of each lab a clip and a still of it, as [there, on the site]. They
 *  are the ones that the page of all kits has as well, and labs/tools/thumbs.mjs records them. README.md says how to change one. */
export const PICTURES = [[FILM.film], [FILM.still], ...known(KIT).flatMap((name) => looks(name).flatMap(([end]) => ["webp", "mp4"].map((kind) => [`thumbs/${name}${end}.${kind}`, `pictures/${name}${end}.${kind}`])))];

/** Runs in the page: a clip is fetched and plays only while it is on screen, over a still of itself that stays where a browser will not play it. Someone who asked
 *  for less motion, of their system or in the menu of the page, gets the stills. The button is for everyone else, or to change that. The page of all kits has the same. */
function mover() {
  const button = document.querySelector(".motion");
  const clips = [...document.querySelectorAll("#labs .picture video")];
  const seen = new Set();
  const less = () => document.documentElement.dataset.motion === "less"; // as the device says, or as the visitor chose in the menu
  let moving = !less();
  const follow = (clip) => {
    if (moving && seen.has(clip)) clip.play().catch(() => {});
    else clip.pause();
  };
  const show = () => { button.textContent = moving ? "Pause the pictures" : "Play the pictures"; };
  const watch = new IntersectionObserver((entries) => { // the clip for the other colours is not on the screen either
    for (const { target, isIntersecting } of entries) {
      seen[isIntersecting ? "add" : "delete"](target);
      follow(target);
    }
  });
  for (const clip of clips) {
    clip.addEventListener("playing", () => clip.classList.add("on"), { once: true });
    watch.observe(clip);
  }
  const turn = () => {
    moving = !moving;
    clips.forEach(follow);
    show();
  };
  button.addEventListener("click", turn);
  addEventListener("physics-kits-motion", () => { if (less() && moving) turn(); });
  show();
  button.hidden = false;
}

/** Where to read more about a lab: the part of the documentation about it, and what Lean has proved. */
export const reading = (name, up) => {
  const [page, heading, words] = docs[name];
  return {
    docs: { to: `${up}docs/${page}.html${heading && `#${heading}`}`, words },
    lean: proved(new URL("../../lean/EMKitChecks/", import.meta.url), "https://github.com/TonyXTYan/EMKit/blob/main/lean/EMKitChecks/", proofs[name]),
  };
};

/** The names of the hosted labs, in the order of the front page, each with its title and a line. */
export function hosted(catalogue) {
  const all = {
    ...Object.fromEntries(catalogue.map((lab) => [lab.name, [lab.title, lab.purpose]])),
    ...Object.fromEntries(Object.entries({ ...waveLabs, ...native, ...radio }).map(([name, lab]) => [name, [lab.title, lab.summary]])),
    pcb: ["PCB antenna sandbox", "Edit copper and vias, then compare near fields, radiation and S₁₁."],
  };
  return Object.fromEntries([...known(KIT).filter((name) => all[name]), ...Object.keys(all).filter((name) => !known(KIT).includes(name))].map((name) => [name, all[name]]));
}

/** The files that work out each lab and draw it, and nothing that all labs have. When they last changed is in dates.mjs. */
const web = (...names) => names.map((name) => `labs/radio/web/${name}`);
export const FILES = {
  nmr: ["labs/detective.js", "labs/nmr.js", "js/nmr.js", "js/spectrum.js"], "spin-echo": ["labs/spin-echo.js"],
  slab: ["labs/waves/slab.js"], metasurface: ["labs/waves/metasurface.js"], poling: ["labs/waves/poling.js"],
  antenna: web("antenna.js"), radar: web("radar.js"), shape: web("shape.js", "target.js"), solid: web("solids.js", "solid-controls.js", "solid-view.js", "surface.js"),
  waveguide: ["labs/guided/waveguide.js", "js/burst.js"], fibre: ["labs/guided/fibre.js", "labs/guided/fibre-view.js", "js/fibre.js", "js/beam.js", "js/bessel.js"],
  pulse: ["labs/guided/pulse.js", "js/nlse.js"],
  pcb: web("pcb.js", "pcb-beams.js", "pcb-drawings.js", "pcb-projects.js", "board"),
};
export function writeFront(out, catalogue) {
  const dates = changes({ root: here("../../"), files: FILES });
  const all = hosted(catalogue);
  take({ root: here("../../"), files: PICTURES, out });
  /** A lab's picture. It moves on the front page, and under a lab it stands still. */
  const picture = (name, up) => looks(name).map(([end, when]) => {
    const [it, file] = [when && ` class="${when}"`, `${up}pictures/${name}${end}`];
    return `<img${it} src="${file}.webp" width="640" height="400" alt="" loading="lazy" decoding="async">${up ? "" : `<video${it} src="${file}.mp4" width="640" height="400" muted loop playsinline preload="none" tabindex="-1" aria-hidden="true"></video>`}`;
  }).join("");
  const card = (up) => (name) => all[name] && `<a class="card" href="${up}lab/${name}/"><span class="picture">${picture(name, up)}</span>
<h3>${safe(all[name][0])}</h3><p>${safe(all[name][1])}</p></a>`;
  const names = Object.keys(all);

  writeFileSync(join(out, "pages.css"), `${sheet(here("../style.css")).replace('"STIX Two Text Regular",', '"STIX Two Text Regular", "STIX Two Text Variable",')}\n${shared()}`);
  writeFileSync(join(out, "index.html"), `<!doctype html>
<html lang="en-GB" ${dress(KIT)}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>EMKit: electromagnetism labs in your browser</title>
<meta name="description" content="${safe(abstract(KIT, names.length))}">
<script>(${String(forward)})();</script>
${dressed()}
<link rel="icon" href="radio/signal.svg">
<link rel="stylesheet" href="radio/ui/fonts.css">
<link rel="stylesheet" href="pages.css">
</head>
<body>
<a class="skip" href="#labs">Skip to the labs</a>
<header class="top">
<h1>EMKit</h1>
<p>${safe(abstract(KIT, names.length))}</p>
${checks(KIT)}
<button class="motion" type="button" hidden>Pause the pictures</button>
${intro(FILM)}
</header>
${finder({ kit: KIT, names, links: LINKS("").slice(0, 1), look, dates })}
<main>
${list({ kit: KIT, names, card: card(""), dates })}
</main>
${foot({ kit: KIT, links: LINKS("") })}
<script>(${String(mover)})();</script>
${listScript()}
${introScript()}
</body>
</html>
`);

  // The folder of the labs leads to the list of them, as in the other kits.
  writeFileSync(join(out, "lab/index.html"), `<!doctype html>
<html lang="en-GB">
<head><meta charset="utf-8"><title>EMKit labs</title><link rel="canonical" href="../#labs"><meta http-equiv="refresh" content="0;url=../#labs"></head>
<body><p>The labs are on <a href="../#labs">the front page</a>.</p></body>
</html>
`);

  writeNative(out, { docs: true, reading, card });
  for (const name of names) {
    if (Object.hasOwn(native, name)) continue; // its page is made with the bar and all that is under it
    const file = join(out, "lab", name, "index.html");
    const page = readFileSync(file, "utf8");
    const bar = over({ page, kit: KIT, home: "../../", read: reading(name, "../../"), look: look.replace("<button ", '<button id="look" '), own: own(page) });
    const [whole, end] = [bar.indexOf("</header>"), ACTIONS.exec(page)?.[0] ?? ""]; // the two menus have gone from the title into the bar
    // The dialogs are in the page's top layer, so what is added goes after them, where a reader gets to it last.
    writeFileSync(file, (bar.slice(0, whole) + bar.slice(whole).replace(end, ""))
      .replace('<p><span id="model-label">', '<p><strong id="lab-title"></strong><span id="model-label">') // NMR's name was in its own bar
      .replace(/<head>/, () => `<head>\n<script>(${String(agree)})();\n(${String(share)})("physics-ui-layout");</script>`)
      .replace("</head>", () => `<link rel="stylesheet" href="../../below.css">\n${viewScript()}\n</head>`)
      .replace(/(?=<script type="module"|<noscript>This lab)/, () => `${below({ kit: KIT, name, card: card("../../"), links: LINKS("../../"), read: reading(name, "../../") })}\n`));
  }
  writeFileSync(join(out, "below.css"), `${belowCss()}\n${MOVED}`);
}

// The lab interface is from QMKit (MIT, Copyright (c) 2026 Tony Yan, see LICENSE).
// As in SRKit, change the adaptations here and regenerate, never edit a copy alone.
//
//   node labs/tools/from_qmkit.mjs ../QMKit           regenerate the copies and manifest
//   node labs/tools/from_qmkit.mjs ../QMKit --check   compare with the pinned sources
//   node labs/tools/from_qmkit.mjs --sums             check the copies without a checkout

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const COMMIT = "adba4ab1d2e9a4741fa63ff2a57715703d11b267";
// The files that make a lab part of a TeXCast slide are newer than the rest.
export const SLIDES = "9c53cedbc24f8a9aac847036fe6e6e474c9b3ef4";
const labs = fileURLToPath(new URL("..", import.meta.url));
const source = "https://github.com/TonyXTYan/QMKit";
const kit = "advanced colour controls define draw effects film given globe line mount mp4 panel pictures run saving sound still style zip";
const files = [
  ...kit.split(" ").map((name) => [`demos/kit/${name}.js`, `kit/${name}.js`]),
  ["demos/apart.js", "apart.js"],
  ["demos/style.css", "style.css"],
  ["tools/look.mjs", "tools/look.mjs"],
];
const slides = [
  ...["deck", "slide", "words"].map((name) => [`demos/kit/${name}.js`, `kit/${name}.js`]),
  ["tools/script.mjs", "tools/script.mjs"],
  ["tests/slides.mjs", "tools/play-slides.mjs"],
];

// The other files in kit/ are local adapters. Only JavaScript runs here and
// the offline lab includes the film writer in the same script.
const changes = {
  // What the slide files expect of the older kit here. Once COMMIT has them, these go.
  "kit/given.js": [
    ['"picture", "points", "yaw", "pitch", "above", "sound"];', '"picture", "yaw", "pitch", "above", "sound", ...SLIDE];'],
    ["/** What every demo can be given besides its own settings. */\n", `/** What only a slide gives: see slide.js. */
const SLIDE = ["points", "look", "paper", "ink"];
/** What every demo can be given besides its own settings. */
`],
    ['...OWN.filter((name) => name !== "points"), ...PARTS]); // points are for a slide\'s millimetres', "...OWN.filter((name) => !SLIDE.includes(name)), ...PARTS]);"],
  ],
  "kit/mount.js": [
    ['import { DEFAULT, PLAIN, SERIF, themeOf } from "./style.js";\n', `import { DEFAULT, PLAIN, SERIF, themeOf } from "./style.js";
import { taking } from "./words.js";
`],
    ["pitch = null, above = false }) {", "pitch = null, above = false, slide = null }) {"],
    ["{ view, picture, units, hands, dirty", "{ view, picture, units, hands, slide, dirty"],
    ["    if (!this.turns) return;\n    canvas.tabIndex = 0;", `    if (!this.turns || this.hands === "things") return;
    canvas.tabIndex = 0;`],
    ["...this.#points(), room: this.room,", "...this.#points(), slide: Boolean(this.slide), room: this.room,"],
    ["hands: this.hands, room: this.room,", "hands: this.hands, slide: Boolean(this.slide), room: this.room,"],
    ["    const pins = this.drawn.draw(state) ?? [];", `    this.slide?.begin(state);
    const pins = taking(this.slide, () => this.drawn.draw(state)) ?? [];`],
  ],
  "kit/slide.js": [
    ['import { calm } from "./style.js";\n', `
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
`],
  ],
  "tools/play-slides.mjs": [
    ['"../demos/all.js"', '"../index.js"'],
    [/node tests\/slides\.mjs/g, "node labs/tools/play-slides.mjs"],
    ["as tests/browsers.mjs does: ", ""],
    ['  bell: { from: [0.131, 0.096], to: [0.21, 0.2], sets: ["a"] },\n', '  "spin-echo": { from: [0.3, 0.8], to: [0.6, 0.8], sets: ["time"] },\n'],
  ],
  "kit/controls.js": [[/\n\n$/, "\n"]],
  "kit/pictures.js": [
    ['import { Recorder, SANS, SERIF, pixels } from "./draw.js";\n', `import { Recorder, SANS, SERIF, pixels } from "./draw.js";
import { taking } from "./words.js";
`],
    ["pitch = null, above = 0 }) {\n  const p =", "pitch = null, above = 0, slide = null }) {\n  const p ="],
    ["still: true, room: 0, ratio: 1 }", "still: true, slide: Boolean(slide), room: 0, ratio: 1 }"],
    ["  p.still(c, state);\n", "  taking(slide, () => p.still(c, state));\n"],
    // Only the canvas and SVG paths are needed. Keep the camera for the globe.
    ["Recorder, SANS, SERIF, pixels", "Recorder, SANS, SERIF"],
    [/import \{ PlainSurface \}[\s\S]*?from "\.\/volume\.js";\n/, ""],
    [/\/\*\* Pixels to a point[^\n]+\nconst density = [^\n]+\n\n/, ""],
    [/\/\*\* Keeps a WebGL[\s\S]*?(?=\/\*\* Pins as words)/, ""],
    [/\/\*\*\n \* A glowing cloud[\s\S]*?(?=\/\*\* Where a picture is seen)/, ""],
  ],
  "kit/advanced.js": [
    // The same subdirectory works on a server or in a project under a path.
    ['const SITE = "https://tonyxtyan.github.io/QMKit/embed/";',
      `function embedSite() {
  const base = globalThis.document?.baseURI;
  if (!/^https?:/.test(base)) return null;
  const deep = /\\/(lab|embed)\\/[^/]+\\/(index\\.html)?$/.test(new URL(base).pathname);
  return new URL(deep ? "../../embed/" : "embed/", base).href;
}`],
    ["export function asFrame(view) {", `export function asFrame(view) {
  const SITE = embedSite();
  if (!SITE) throw new Error("A frame needs an HTTP or HTTPS page.");`],
    ['    button(copies, "Copy as a frame"', '    if (embedSite()) button(copies, "Copy as a frame"'],
    [/\/\*\* The same as a component of a TeXCast slide\.[\s\S]*?(?=\/\*\* Settings as one)/, ""],
    ["Settings as one writes them on a slide", "Settings as text"],
    ['    button(copies, "Copy for a TeXCast slide", copy(asSlide));\n', ""],
    [" With a seed of your own, Automatic is the same on every device: JavaScript and the usual grid.", ""],
  ],
  "kit/film.js": [[/`qmkit-\$\{demo.name\}/g, "`emkit-${demo.name}"]],
  "kit/saving.js": [[/`qmkit-\$\{demo.name\}/g, "`emkit-${demo.name}"]],
  "kit/mp4.js": [['text("QMKit\\0")', 'text("EMKit\\0")']],
  "kit/run.js": [["warn(`QMKit:", "warn(`EMKit:"]],
  "tools/look.mjs": [
    ['"../demos/kit/style.js"', '"../kit/style.js"'],
    [/\/\*\* What goes in the head of every page:[^\n]+\nexport const fonts = [^\n]+\n/, ""],
  ],
  "apart.js": [
    [`document.querySelectorAll('link[rel="stylesheet"]')`, `document.querySelectorAll('head style, link[rel="stylesheet"]')`],
    ["copy.href = it.href;", "if (it.href) copy.href = it.href;"],
  ],
  "style.css": [
    // Omit the universe editor's private controls.
    [/\/\* Controls of a demo's own for a list[\s\S]*?(?=\.panel \{ padding: 24px)/, ""],
  ],
};

export function made(checkout) {
  return [...files, ...slides].map(([from, to], i) => {
    let text = execFileSync("git", ["-C", checkout, "show", `${i < files.length ? COMMIT : SLIDES}:${from}`], { encoding: "utf8" });
    for (const [before, after] of changes[to] ?? []) {
      let count = 0;
      const replace = () => { count++; return after; };
      text = typeof before === "string" ? text.replaceAll(before, replace) : text.replace(before, replace);
      if (!count || (count > 1 && !before.global)) throw new Error(`${from} has ${count} matches for ${before}`);
    }
    return { from, to, text, changed: Object.hasOwn(changes, to) };
  });
}

const hash = (text) => createHash("sha256").update(text).digest("hex");
const read = (file) => readFileSync(join(labs, file), "utf8");
function manifest(all) {
  return JSON.stringify({
    source, commit: COMMIT, slides: SLIDES, licence: "MIT",
    files: Object.fromEntries(all.map(({ from, to, text, changed }) => [to, { from, changed, sha256: hash(text) }])),
  }, null, 2) + "\n";
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [checkout, mode] = process.argv.slice(2);
  if (checkout === "--sums" || (checkout && mode === "--check")) {
    const saved = read("qmkit.json");
    const { files: entries } = JSON.parse(saved);
    const local = checkout === "--sums";
    const all = local
      ? [...files, ...slides].map(([from, to]) => ({ from, to, text: read(to), changed: Object.hasOwn(changes, to) }))
      : made(checkout);
    const wrong = all.filter(({ to, text }) => local ? entries[to]?.sha256 !== hash(text) : read(to) !== text).map(({ to }) => to);
    if (saved !== manifest(all)) wrong.push("qmkit.json");
    if (wrong.length) throw new Error(`Regenerate the lab interface. Differences in ${wrong.join(", ")}`);
  } else if (checkout && !mode) {
    const all = made(checkout);
    for (const { to, text } of all) {
      mkdirSync(dirname(join(labs, to)), { recursive: true });
      writeFileSync(join(labs, to), text);
    }
    writeFileSync(join(labs, "qmkit.json"), manifest(all));
    console.log(`${all.length} files from QMKit ${COMMIT.slice(0, 7)}, ${all.filter((it) => it.changed).length} adapted`);
  } else {
    throw new Error("Usage: node labs/tools/from_qmkit.mjs CHECKOUT [--check], or --sums");
  }
}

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
export const SLIDES = "a4cc1b4d46429269739152a8dbad324df2b128ea";
// How finely a picture is drawn, and what finds that by itself, are newer too.
export const GRAPHICS = "abf597f6ad1d1bb926f4aecfbeb26648817d51ad";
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
const graphics = ["quality", "graphics"].map((name) => [`demos/kit/${name}.js`, `kit/${name}.js`]);
const sets = [[COMMIT, files], [SLIDES, slides], [GRAPHICS, graphics]];
const every = sets.flatMap(([commit, its]) => its.map(([from, to]) => [commit, from, to]));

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
    // How finely it is drawn follows the screen and the computer, as in the newer kit. It stays on medium, which is how this kit always drew, unless a page says otherwise.
    ['import { stepOf } from "./run.js";\n', `import { CHOICES, LEVELS, Pace, START, drawn } from "./quality.js";
import { stepOf } from "./run.js";
`],
    ["  tick(seconds) {\n", `  /** How this picture is drawn on a level of quality.js, on the screen that the page is on now. */
  fineness(level) {
    return drawn(level, { screen: devicePixelRatio || 1, dense: this.picture.dense, words: this.picture.words });
  }
  tick(seconds) {
`],
    ["    const ratio = Math.min(devicePixelRatio || 1, picture.dense ?? 2);\n", "    const { pixels: ratio } = this.fineness(view.level), moves = performance.now() - view.turned < CALM;\n    if (this.rough && !moves) this.dirty = true; // once more, as finely as it goes, when a hand rests\n"],
    ["      Object.assign(canvas, { width, height });\n      this.dirty = true;\n", "      Object.assign(canvas, { width, height });\n      this.dirty = true;\n      view.resized();\n"],
    ["    if (this.dirty && view.shown) this.draw();\n  }\n  draw() {", "    this.drew = this.dirty && Boolean(view.shown);\n    if (this.drew) this.draw();\n  }\n  draw() {"],
    ["    if (table) {\n      state.home =", `    // For what a picture works out itself: the level, and whether settings change just now, when it had better be quick.
    Object.assign(state, { level: view.level, moves: (this.rough = performance.now() - view.turned < CALM) });
    if (table) {
      state.home =`],
    ["const NOTES = 24;", "const CALM = 180; // milliseconds without a change after which a picture is worked out as finely as it goes\nconst NOTES = 24;"],
    [" *   worker     false to keep heavy work", " *   quality    how finely it is drawn: a level of quality.js, or \"auto\", which goes by how fast the frames come on this computer\n *   known      what \"auto\" found here before: see `view.found`\n *   worker     false to keep heavy work"],
    ["  #leapt = false; // whether", "  #choice; // of the levels of quality.js, or \"auto\"\n  #pace = null; // what finds the level where that is left to the computer\n  #known;\n  #idle = 0; // milliseconds since something new was drawn\n  #leapt = false; // whether"],
    ["hint = false, ...look } = {}) {\n    this.demo = demo;\n", `hint = false, quality = START, known = { level: START }, ...look } = {}) {
    this.demo = demo;
    this.#choice = named(quality);
    this.#known = LEVELS.includes(known.level) ? known : { level: START };
    this.level = quality === "auto" ? this.#known.level : quality;
    this.turned = -Infinity; // when a setting last changed
`],
    ["    this.main = this.show(element, picture, look);\n", "    this.main = this.show(element, picture, look);\n    if (quality === \"auto\") this.#follow();\n"],
    ["    if (changed.length) this.#turned = performance.now();\n", "    if (changed.length) this.#turned = this.turned = performance.now();\n"],
    ["  /** The numbers behind the picture, by name. */\n", `  /** How finely it is drawn, as the option of that name has it. \`level\` is the level that it has now. */
  get quality() {
    return this.#choice;
  }
  set quality(name) {
    this.#choice = named(name);
    this.#pace = null;
    this.level = name === "auto" ? this.#known.level : name;
    if (name === "auto") this.#follow();
    this.resize();
    this.#tell("quality");
  }
  /** Forgets what "auto" has found, as on another graphics card, and lets it find its level anew. A level that somebody chose stays. */
  forget() {
    this.#known = { level: START };
    this.quality = this.#choice;
  }
  /** What "auto" has found on this computer, for the option \`known\` of another visit, or null while it hasn't yet. */
  get found() {
    const { settled, level, vain } = this.#pace ?? {};
    return settled ? { level, ...(vain && { vain: Math.round(vain) }) } : null;
  }
  /** Why no other level would help here, or null: "tried" where coarser pictures came no faster. */
  get settledBy() {
    return this.#choice === "auto" && this.#pace?.settled && this.#pace.vain ? "tried" : null;
  }
  #follow() {
    this.#pace = new Pace({ ...this.#known });
  }
  /** A picture has another size: its first frames say nothing. */
  resized() {
    this.#pace?.pause(300);
  }
  /** Lets the frames say whether the level is right, while it plays and there is something new in them. */
  #measure(ms) {
    if (!this.#pace) return;
    this.#idle = this.main.drew ? 0 : this.#idle + ms;
    if (!this.playing || this.#idle > 250 || this.main.seen) return this.#pace.pause(100);
    const { settled, vain } = this.#pace, moved = this.#pace.frame(ms);
    if (moved) {
      this.level = this.#pace.level;
      this.resize();
    }
    this.#known = this.found ?? this.#known;
    if (moved || this.#pace.settled !== settled || this.#pace.vain !== vain) this.#tell("quality");
  }
  /** The numbers behind the picture, by name. */
`],
    [/on "sound" and "theme" when\n( +\* those are changed)/, 'on "sound", "theme" and "quality"\n   * when those are changed'],
    ["(now - (last ?? now)) / 1000, 0.1));\n", "(now - (last ?? now)) / 1000, 0.1));\n      if (!element.hidden) this.#measure(now - (last ?? now));\n"],
    ["/** The buttons a demo has, on its picture. */\n", `const named = (quality) => {
  if (!CHOICES.includes(quality)) throw new RangeError(\`quality can be \${CHOICES.join(", ")}, not "\${quality}"\`);
  return quality;
};
/** The buttons a demo has, on its picture. */
`],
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
  // A setting that is a word of a fixed form, such as what a hand has put on a picture. It has no control of its own.
  "kit/define.js": [
    ["/** Two advanced settings of a wave", `/** A setting that is a word which \`fits\`, a regular expression, lets through: what a hand has put on a picture, say. No control shows it, so the lab has to. */
export const spelled = (label, fits, value, more = {}) => ({ kind: "text", label, fits, value, text: String, ...more });

/** Two advanced settings of a wave`],
    ['  if (p.kind === "several") { // in the order', `  if (p.kind === "text") {
    if (!p.fits.test(given)) throw wrong("has another form");
    return String(given);
  }
  if (p.kind === "several") { // in the order`],
  ],
  "kit/controls.js": [[/\n\n$/, "\n"], ["!(demo.compact && name === demo.modes) &&", 'p.kind !== "text" && !(demo.compact && name === demo.modes) &&']],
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
  return every.map(([commit, from, to]) => {
    let text = execFileSync("git", ["-C", checkout, "show", `${commit}:${from}`], { encoding: "utf8" });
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
    source, commit: COMMIT, slides: SLIDES, graphics: GRAPHICS, licence: "MIT",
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
      ? every.map(([, from, to]) => ({ from, to, text: read(to), changed: Object.hasOwn(changes, to) }))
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

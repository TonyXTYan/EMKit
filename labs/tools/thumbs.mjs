// Records the moving pictures of the labs: LAB.mp4, and LAB.webp, a still of it that shows until it plays. A lab that looks different in the two styles has
// LAB-dark and LAB-light of each. They go in thumbs/ on the branch assets-only, where the front page and the page of all kits take them from: README.md says how.
//
//     npm install --prefix /tmp/thumbs @napi-rs/canvas @resvg/resvg-js
//     node labs/tools/thumbs.mjs --with /tmp/thumbs OUT pcb solid        or no names for all that it has
//
// The PCB lab is run at 106 frequencies for its clip, which takes five minutes: KEEP_PCB=/tmp/pcb.v8 keeps them in that file, for another go at the picture alone.
//
// It also needs ffmpeg with libx264 and libwebp, and the fonts Inter and DejaVu Sans Mono. No browser: each lab's own code works out every frame and draws it, on a
// canvas that is none of a page. Where a picture has several parts of a lab beside one another, they are laid out here, closer than on the lab's page, and nothing
// in them is drawn here but the names of the plots, as the page has them. Neither the site nor the tests need any of this.

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { availableParallelism, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { themes, SANS } from "../radio/web/kit/style.js";

const FPS = 30;
const [WIDTH, HEIGHT] = [640, 400]; // of the clip and its still
const FINE = 2; // times as fine as that while it is drawn
const web = new URL("../radio/web/", import.meta.url);
const TAU = 2 * Math.PI;

// --- The PCB antenna at one frequency after another ---------------------------------------------------------------------------
const PCB = { board: "array", from: 2.2, to: 4.6, frames: 210, swings: 14 };
/** There and back, slower at the ends, so that the last frame leads to the first. */
const tuned = (i) => +((PCB.from + PCB.to) / 2 - ((PCB.to - PCB.from) / 2) * Math.cos((TAU * i) / PCB.frames)).toFixed(4);

/** What the lab works out with the slider at the frequency of frame `i`: the far field of its usual run of 20 cycles, and the field over the board once it is steady. */
async function atFrequency(i) {
  const { initWasm } = await import("../radio/web/wasm.js");
  const { preset } = await import("../radio/web/board/board.js");
  const { boardSolver, dt } = await import("../radio/web/board/fdtd.js");
  const { solve } = await import("../radio/web/board/far-worker.js");
  const fast = await initWasm(readFileSync(new URL("wasm-radio.wasm", web)));
  const board = { ...preset(PCB.board), frequency: tuned(i) };
  let pattern;
  await solve({ board, cycles: 20 }, (said) => { if (said.pattern) pattern = said.pattern; });
  // The same frequency comes twice, on the way up and on the way down, each time at another moment of the wave.
  const solver = boardSolver(board, fast), fields = {};
  const moments = [...new Set([i, (PCB.frames - i) % PCB.frames])]
    .map((k) => [k, Math.round((15 + ((k * PCB.swings) / PCB.frames) % 1) / (dt * board.frequency * 1e9))]).sort((a, b) => a[1] - b[1]);
  for (const [k, step] of moments) {
    while (solver.steps < step) solver.advance();
    fields[k] = solver.planes(board.probe, board.level);
  }
  return { pattern, fields };
}

if (!isMainThread) {
  parentPort.on("message", async (i) => parentPort.postMessage([i, await atFrequency(i)]));
} else await main();

async function everyFrequency() {
  const left = Array.from({ length: PCB.frames / 2 + 1 }, (_, i) => i), found = [];
  await Promise.all(Array.from({ length: Math.min(8, availableParallelism()) }, () => new Promise((done, fail) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData });
    const next = () => (left.length ? worker.postMessage(left.shift()) : worker.terminate().then(done));
    worker.on("error", fail);
    worker.on("message", ([i, it]) => { found[i] = it; next(); });
    next();
  })));
  return found;
}

async function main() {
  const args = process.argv.slice(2);
  const at = args.indexOf("--with");
  if (at < 0 || !args[at + 1]) throw new Error("say where the packages are: --with /tmp/thumbs (see the top of this file)");
  const need = createRequire(join(resolve(args.splice(at, 2)[1]), "node_modules", "x.js"));
  const [out, ...names] = args;
  if (!out) throw new Error("say where the pictures go");
  const { createCanvas, GlobalFonts, Path2D } = need("@napi-rs/canvas");
  for (const [file, name] of FONTS()) GlobalFonts.registerFromPath(file, name);

  // --- As much of a page as the labs' drawing asks for ------------------------------------------------------------------------
  /** Any element but a canvas: it keeps what is put on it. */
  class Element {
    children = []; style = {}; dataset = {}; attributes = new Map(); textContent = ""; listeners = {};
    constructor(name) { this.localName = name; }
    get ownerDocument() { return document; }
    setAttribute(key, value) { this.attributes.set(key, String(value)); }
    getAttribute(key) { return this.attributes.get(key) ?? null; }
    append(...its) { this.children.push(...its); }
    addEventListener() {}
    set innerHTML(text) { this.children = [...text.matchAll(/<button>/g)].map(() => new Element("button")); }
    querySelectorAll(name) { return this.children.filter((it) => it.localName === name); }
  }
  /** A canvas that is `w` by `h` points where a lab draws on it, and `ratio` times as many pixels. */
  function panel(w, h, ratio, theme = "dark") {
    const it = createCanvas(Math.round(w * ratio), Math.round(h * ratio));
    return Object.assign(it, {
      style: {}, theme, ratio, clientWidth: w, clientHeight: h, addEventListener() {}, setAttribute() {}, getAttribute: () => null,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h }),
    });
  }
  const css = ["theme.css", "board/board.css"].map((file) => readFileSync(new URL(file, web), "utf8")).join("\n");
  Object.assign(globalThis, {
    Path2D,
    document: {
      createElement: (name) => (name === "canvas" ? Object.assign(createCanvas(1, 1), { addEventListener() {}, style: {} }) : new Element(name)),
      createElementNS: (_, name) => new Element(name),
    },
    /** The colours that a part of the lab's page takes from its style sheet. */
    getComputedStyle: ({ theme }) => ({
      getPropertyValue: (name) => [...css.matchAll(/([^{}]*)\{([^}]*)\}/g)].filter(([, to]) => to.includes(`[data-theme=${theme}]`) || to.includes(`[data-theme="${theme}"]`) || to.includes(":root"))
        .map(([, , its]) => new RegExp(`${name}: ?([^;]+)`).exec(its)?.[1]).filter(Boolean).at(-1),
    }),
  });
  /** What the labs draw with, for a panel that is enlarged on the picture. */
  const sharp = (it) => { globalThis.devicePixelRatio = it.ratio; return it; };

  // --- The labs ---------------------------------------------------------------------------------------------------------------
  /** One picture of several panels: [panel, x, y, width], in the pixels of the clip. */
  function sheet(theme, parts, words = []) {
    const it = createCanvas(WIDTH * FINE, HEIGHT * FINE), g = it.getContext("2d");
    g.scale(FINE, FINE);
    g.fillStyle = themes[theme].paper;
    g.fillRect(0, 0, WIDTH, HEIGHT);
    for (const [from, x, y, w] of parts) g.drawImage(from, x, y, w, (w * from.height) / from.width);
    g.font = `500 17px ${SANS}`;
    g.fillStyle = themes[theme].text;
    for (const [text, x, y, align = "left"] of words) {
      g.textAlign = align;
      g.fillText(text, x, y);
    }
    return it;
  }

  const LABS = {
    /** The yacht with the radar going round it once, and what comes back: along the range, and from every side. */
    async solid(theme) {
      const { createSolidView } = await import("../radio/web/solid-view.js");
      const { makeSolid, meshFor, extent } = await import("../radio/web/solids.js");
      const { prepareSurface } = await import("../radio/web/surface.js");
      const { shapeGraphs } = await import("../radio/web/target.js");
      await (await import("../radio/web/wasm.js")).initWasm(readFileSync(new URL("wasm-radio.wasm", web)));
      const s = makeSolid("boat"), mesh = meshFor(s), start = s.angle, n = 10 * FPS;
      const scene = panel(WIDTH, 236, FINE), range = panel(244, 78, 1.68 * FINE);
      const view = createSolidView(scene, () => {}), dial = new Element("svg");
      view.zoom(1.3);
      const graphs = shapeGraphs(range, dial, { before() {}, change() {} });
      return { n, still: 149, frame(i) {
        s.angle = (start + (360 * i) / n) % 360;
        const response = prepareSurface(mesh, s.angle, s.elevation, s.bandwidth);
        sharp(scene);
        view.draw(s, mesh, response, themes[theme], (i / n) * 10);
        sharp(range);
        graphs({ ...s, radius: extent(mesh) }, themes[theme], response);
        return sheet(theme, [[scene, 0, 0, WIDTH], [range, 4, 266, 410], [graphs.snapshot(), 446, 258, 164]],
          [["Range offset (m)", 52, 257], ["Power (dB)", 382, 257, "right"], ["Angular response", 528, 254, "center"]]);
      } };
    },
    /** The patch pair while its frequency goes up and down: the field on the board, the far field, and how much of the power comes back to the feed. */
    async pcb() {
      const { initWasm } = await import("../radio/web/wasm.js");
      const { preset } = await import("../radio/web/board/board.js");
      const { createDisplay } = await import("../radio/web/board/draw.js");
      const { drawPattern } = await import("../radio/web/board/far-draw.js");
      const { createPort } = await import("../radio/web/board/port.js");
      const { chart } = await import("../radio/web/board/sweep.js");
      const fast = await initWasm(readFileSync(new URL("wasm-radio.wasm", web)));
      const kept = process.env.KEEP_PCB, found = kept && existsSync(kept) ? (await import("node:v8")).deserialize(readFileSync(kept)) : await everyFrequency();
      if (kept) writeFileSync(kept, (await import("node:v8")).serialize(found));
      const board = preset(PCB.board);
      const port = createPort({ board, steps: 4608 }, fast); // the longest sweep that the lab offers
      for (let i = 0; i < port.steps; i++) port.advance();
      const near = panel(320, 252, FINE), far = panel(320, 252, FINE), response = panel(388, 88, 1.65 * FINE);
      const display = createDisplay(near);
      display.camera.zoom = 1.45;
      return { n: PCB.frames, still: 75, frame(i) {
        const k = Math.min(i, PCB.frames - i);
        board.frequency = tuned(k);
        sharp(near);
        display.draw(board, { view: "orbit", show: true, limit: 50, layer: "top" }, found[k].fields[i]);
        drawPattern(far, found[k].pattern, { yaw: -0.46, pitch: 0.5, zoom: 1.3 });
        sharp(response);
        const { points } = port.result();
        chart(response, "s11", points, board.frequency, null);
        return sheet("dark", [[near, 0, 0, 320], [far, 320, 0, 320], [response, 0, 254, WIDTH]], [["S₁₁", 80, 273]]);
      } };
    },
    /** The car's outline with the radar going round it once. */
    async shape(theme) {
      const { createShape, makeShape } = await import("../radio/web/shape.js");
      const scene = panel(480, 300, (WIDTH / 480) * FINE), s = { ...makeShape("car"), selected: -1 }, start = s.angle, n = 9 * FPS;
      const view = createShape(sharp(scene), () => {}, () => {});
      return { n, still: 0, frame(i) {
        sharp(scene);
        s.angle = (start + (360 * i) / n) % 360;
        view.draw(s, themes[theme]);
        return scene;
      } };
    },
    /** Two periods of the wave that the metalens brings to a focus. */
    async metasurface() {
      const n = 126, { draw, scene } = await wave("metasurface", 520);
      return { n, still: 0, frame: (i) => (draw((i * TAU * 2) / 0.003 / n), scene) };
    },
    /** The lab's own scan along the crystal, with a rest at its end. */
    async poling() {
      const { draw, scene, press } = await wave("poling", 499);
      press("Scan");
      draw(0);
      return { n: 5.6 * FPS, still: 100, fade: 0.5, frame: (i) => (draw(Math.min(i * (1000 / FPS), 4990)), scene) };
    },
    /** From the first pulse to just past the echo. */
    async "spin-echo"(theme) {
      const { default: demo } = await import("../spin-echo.js");
      const { Run } = await import("../kit/run.js"), { draw } = await import("../kit/pictures.js");
      const run = new Run(demo, {}, { seed: 7 }), n = 8 * FPS;
      return { n, still: 12, fade: 0.5, frame(i) {
        run.seek((300 * i) / (n - 1));
        return sheet(theme, [[svg(draw(demo, run, { width: 400, height: 250, theme: themes[theme] })), 0, 0, WIDTH]]);
      } };
    },
    /** The first mystery sample, one signal after another. */
    async nmr(theme) {
      const { default: demo } = await import("../nmr.js");
      const { Run } = await import("../kit/run.js"), { draw } = await import("../kit/pictures.js");
      const run = new Run(demo, {}, { seed: 7 }), signals = run.frame.groups.length, each = 1.6 * FPS, made = [];
      for (let k = 0; k < signals; k++) {
        run.act("inspect", k);
        made.push(svg(draw(demo, run, { width: 400, height: 250, theme: themes[theme] })));
      }
      return { n: signals * each, still: 0, frame(i) {
        const k = Math.floor(i / each), on = sheet(theme, [[made[k], 0, 0, WIDTH]]);
        const turn = (i % each) - each + 9; // the last third of a second turns into the next signal
        if (turn > 0) {
          const g = on.getContext("2d");
          g.globalAlpha = turn / 9;
          g.drawImage(made[(k + 1) % signals], 0, 0, WIDTH, HEIGHT);
        }
        return on;
      } };
    },
    /** A wave runs down a metal guide while crests, light and energy race under it. */
    waveguide: (theme) => guided("waveguide", theme, { speed: 1.1, still: 0.55 }),
    /** A spot off the middle of a fibre, and the light that swings from side to side. */
    fibre: (theme) => guided("fibre", theme, { seconds: 8, still: 0.62, fade: 0.5, params: { long: 2 } }),
    /** A soliton of order 2 breathes three times. */
    pulse: (theme) => guided("pulse", theme, { seconds: 9, still: 0.5, fade: 0.5, params: { power: 204, long: 69.6, colour: "tint" } }),
  };
  /** Labs that look the same in both styles, since their stage is dark in each. */
  const ONE = ["pcb", "metasurface", "poling"];

  const svg = (text) => {
    const { Resvg } = need("@resvg/resvg-js"); // for the one lab that is drawn as SVG
    const it = new Resvg(text, { fitTo: { mode: "width", value: WIDTH * FINE }, font: { loadSystemFonts: true, defaultFontFamily: "Inter", sansSerifFamily: "Inter", serifFamily: "STIX Two Text", fontFiles: FONTS().map(([file]) => file) } }).render();
    const to = createCanvas(it.width, it.height), g = to.getContext("2d"), image = g.createImageData(it.width, it.height);
    image.data.set(it.pixels);
    g.putImageData(image, 0, 0);
    return to;
  };
  /** A lab on guided waves, as its page draws it: `speed` in its own unit of time for each second, or the whole run in so many seconds. */
  async function guided(name, theme, { speed, seconds, still, fade = 0, params = {} }) {
    const { demos, run } = await import("../guided/index.js");
    const { themeOf } = await import("../kit/style.js");
    const it = run(name, params), { stage } = demos.find((one) => one.name === name).pictures, [w, h] = [760, 475];
    const scene = panel(w, h, (WIDTH / w) * FINE), live = stage.live(scene), keep = {}, end = speed ? it.frame.loop : it.end;
    const n = Math.round((speed ? end / speed : seconds) * FPS);
    return { n, still: Math.round(still * n), fade, frame(i) {
      it.seek((end * i) / n);
      const state = { frame: it.frame, params: it.params, t: it.t, w, h, theme: themeOf(theme), keep, still: false, hands: false, room: 0, head: 0, ratio: scene.ratio };
      if (stage.home) state.angle = { ...stage.home(w / h, state), flat: 0 };
      live.draw(state);
      return sheet(theme, [[scene, 0, 0, WIDTH]]);
    } };
  }
  /** A wave lab on a stage `w` points wide, with the page's buttons and sliders left out. */
  async function wave(name, w) {
    const scene = panel(w, (w * HEIGHT) / WIDTH, (WIDTH / w) * FINE), c = scene.getContext("2d");
    const toolbar = new Element("div"), input = () => new Element("input");
    let paint;
    const { mount } = await import(`../waves/${name}.js`);
    mount({
      canvas: scene, toolbar, extra: new Element("div"), load: {}, draw: (it) => { paint = it; },
      select: input, range: input, check: input, button: input,
      ...Object.fromEntries(["redraw", "status", "metrics", "save", "animate", "hint", "section", "note", "sync"].map((it) => [it, () => {}])),
    });
    return {
      scene, press: (text) => toolbar.children.find((it) => it.textContent === text).onclick(),
      draw(time) {
        c.setTransform(scene.ratio, 0, 0, scene.ratio, 0, 0);
        c.save();
        c.fillStyle = "#0a1526"; // as waves/workbench.js does before each frame
        c.fillRect(0, 0, scene.clientWidth, scene.clientHeight);
        c.beginPath();
        paint(c, scene.clientWidth, scene.clientHeight, time);
        c.restore();
      },
    };
  }

  // --- The files --------------------------------------------------------------------------------------------------------------
  const pixels = (it) => it.getContext("2d").getImageData(0, 0, it.width, it.height).data;
  const small = `scale=${WIDTH}:${HEIGHT}:flags=lanczos`;
  // H.264, which every browser plays, with few reference pictures, as the decoders of phones like it. The colours are marked as sRGB, so that they are those of the still.
  const MOVING = ["-vf", `${small}:out_color_matrix=bt709:out_range=tv,format=yuv420p`, "-c:v", "libx264", "-preset", "veryslow", "-crf", "22", "-refs", "4",
    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "iec61966-2-1", "-color_range", "tv", "-movflags", "+faststart"];
  const STILL = ["-frames:v", "1", "-vf", small, "-c:v", "libwebp", "-quality", "84", "-compression_level", "6"];
  /** Something to hand pictures to, one after the other, that ffmpeg turns into a file. */
  function encoder(file, [w, h], options) {
    const it = spawn("ffmpeg", ["-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${w}x${h}`, "-r", String(FPS), "-i", "-", ...options, file], { stdio: ["pipe", "inherit", "inherit"] });
    const closed = new Promise((done, fail) => {
      it.on("error", fail);
      it.on("close", (code) => (code ? fail(new Error(`ffmpeg stopped with ${code}`)) : done()));
    });
    return {
      add: (data) => new Promise((done) => (it.stdin.write(Buffer.from(data.buffer, data.byteOffset, data.byteLength)) ? done() : it.stdin.once("drain", done))),
      end: () => (it.stdin.end(), closed),
    };
  }
  async function record(name, theme) {
    const file = join(out, ONE.includes(name) ? name : `${name}-${theme}`);
    const { n, still, fade = 0, frame } = await LABS[name](theme);
    let film, first, last;
    for (let i = 0; i < n; i++) {
      const it = frame(i);
      last = pixels(it);
      film ??= encoder(`${file}.mp4`, [it.width, it.height], MOVING);
      first ??= last;
      if (i === still) {
        const one = encoder(`${file}.webp`, [it.width, it.height], STILL);
        await one.add(last);
        await one.end();
      }
      await film.add(last);
    }
    for (let i = 1, turns = Math.round(fade * FPS); i <= turns; i++) await film.add(last.map((v, k) => v + ((first[k] - v) * i) / (turns + 1)));
    await film.end();
    console.log(`${file}: ${n / FPS + fade} s, ${Math.round(statSync(`${file}.mp4`).size / 1024)} kB`);
  }
  mkdirSync(out, { recursive: true });
  for (const name of names.length ? names : Object.keys(LABS)) {
    if (!LABS[name]) throw new RangeError(`it has no moving picture of "${name}"`);
    for (const theme of ONE.includes(name) ? ["dark"] : ["dark", "light"]) await record(name, theme);
  }
}

/** The fonts that the labs ask for by names which only a visitor's system has an answer to. */
function FONTS() {
  const inter = "/usr/share/fonts/opentype/inter/", mono = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf";
  return [
    ...["-apple-system", "system-ui"].map((name) => [`${inter}Inter-Regular.otf`, name]), [mono, "ui-monospace"],
    [fileURLToPath(new URL("fonts/stix-two.woff2", web)), "STIX Two Text"],
  ].filter(([file]) => existsSync(file));
}

// A glass fibre: which patterns of light it holds, and how a beam of any shape splits over them, past dirt and through glass that keeps its polarisation or doesn't.
// The patterns are js/fibre.js, the beam and the dirt js/beam.js, and the polarisation js/polarisation.js.
import { beam, tabulate, take, veil } from "../../js/beam.js";
import { dispersion, fibre, first, groupIndex, kerr, lone, patterns, pressed, spot, travel } from "../../js/fibre.js";
import { plate } from "../../js/polarisation.js";
import { make } from "../kit/controls.js";
import { STORY, choice, define, range, spelled } from "../kit/define.js";
import { disc, pixels, polyline } from "../kit/draw.js";
import { canvas } from "../kit/pictures.js";
import { mesh, paint } from "../parts/field.js";
import { axes, plain, three, within, words } from "../parts/plot.js";
import { SIZE, camera, everywhere, shine } from "./fibre-view.js";

const C = 299792458, TAU = 2 * Math.PI, RIGHT = Math.PI / 180;
const SUB = "₀₁₂₃₄₅₆₇₈₉";
const sub = (n) => [...String(n)].map((d) => SUB[d]).join("");
const title = ({ l, m }) => `LP${sub(l)}${m > 9 || l > 9 ? "," : ""}${sub(m)}`;
const MODES = ["01", "11", "21", "02", "31", "12"].map((it) => [`LP${it}`, `LP${sub(it)}`]);
const NEAR = 2.4; // core radii from the middle to the edge of the picture, where it is close to the core
const GLASS = 62.5; // μm from the middle to the outside of the cladding, as in nearly all fibres
const TURNS = 60; // turns of phase between the core's glass and the cladding's that the picture holds at most
const RODS = { at: 27.5, radius: 17.5, built: 1550e-9 / 4e-3 }; // of a fibre that keeps polarisation, in μm, and the birefringence that they press into the core: 4 mm for a turn at 1550 nm

/** The kinds of fibre, each with what it starts with. */
const KINDS = {
  telecom: { radius: 4.1, aperture: 0.12, nm: 1550, width: 5.2, long: 2 },
  visible: { radius: 1.82, aperture: 0.12, nm: 633, width: 2.2, long: 1 },
  wide: { radius: 25, aperture: 0.2, nm: 850, width: 8, long: 2.5 },
  graded: { radius: 25, aperture: 0.2, nm: 850, width: 8, long: 2.5 },
  panda: { radius: 4.56, aperture: 0.115, nm: 1550, width: 5.4, long: 20 },
};
const glass = ({ kind, radius, aperture, nm }) => fibre({ radius: radius * 1e-6, aperture, wavelength: nm * 1e-9, graded: kind === "graded" });

// --- dirt, as a word that an address can hold: d or g for dust or grease, then its place and its radius in tenths of a μm ---
const DIRT = /^(none|[dg]-?\d{1,4}_-?\d{1,4}_\d{1,4}(~[dg]-?\d{1,4}_-?\d{1,4}_\d{1,4}){0,79})$/;
export const specksOf = (word) => (word === "none" ? [] : word.split("~").map((it) => { const [x, y, r] = it.slice(1).split("_").map((v) => v / 10); return { kind: it[0] === "d" ? "dust" : "grease", x, y, r }; }));
export const wordOf = (specks) => specks.slice(-80).map(({ kind, x, y, r }) => `${kind[0]}${[x, y, r].map((v) => Math.max(-9999, Math.min(9999, Math.round(v * 10)))).join("_")}`).join("~") || "none";
/** Dirt by chance, and the same each time for the same `seed`: specks of dust all over, or the ridges that a fingertip leaves. */
function scatter(what, across, seed) {
  let v = (seed * 7919 + 13) % 2147483647;
  const random = () => (v = (v * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 9; i++) random();
  if (what === "dust") return Array.from({ length: 22 }, () => { const [r, turn] = [across * Math.sqrt(random()), TAU * random()]; return { kind: "dust", x: r * Math.sin(turn), y: r * Math.cos(turn), r: across * (0.025 + 0.11 * random() ** 3) }; });
  const all = [], [tilt, off] = [0.5 + 0.6 * random(), random() - 0.5];
  for (let row = -3; row <= 3; row++) for (let i = -4; i <= 4; i++) {
    const u = (i + 0.5 * random()) * 0.25, w = (row + off) * 0.33 + 0.22 * u * u + 0.03 * random();
    if (Math.hypot(u, w) < 1.05) all.push({ kind: "grease", x: across * (u * Math.cos(tilt) - w * Math.sin(tilt)), y: across * (u * Math.sin(tilt) + w * Math.cos(tilt)), r: across * (0.12 + 0.05 * random()) });
  }
  return all;
}

// --- the fibre ----------------------------------------------------------------------------------------------------------------
const known = new Map();
/** The patterns of a fibre with their tables. They hang on V and on the profile alone, so a beam that moves over the end finds them ready. */
function held(its, reach) {
  const key = `${its.V} ${its.graded} ${reach}`;
  if (!known.has(key)) {
    if (known.size > 6) known.clear();
    const all = patterns(its.V, its.graded);
    known.set(key, { all, table: tabulate(all, { reach, count: Math.round((reach / 3.6) * (260 + 9 * its.V)) }) });
  }
  return known.get(key);
}
/** What the settings say of the beam, in metres and radians. */
function sent(p) {
  const long = p.width * 1e-6, turn = p.turn * RIGHT;
  return { shape: p.shape, waist: [long, long * p.thin], turn, at: [p.across * 1e-6, p.offset * 1e-6], tilt: [p.side * RIGHT, p.up * RIGHT], focus: p.shape === "flat" ? 0 : p.focus * 1e-6, wavelength: p.nm * 1e-9 };
}
/** How hard and in which direction the fibre is pressed at z mm, as two parts from −1 to 1. It changes over centimetres, as where a cable is bent or clamped. */
const pushes = (z) => [[47, 0.3], [23, 2.1], [13.7, 4.4]].reduce(([a, b], [turn, start], i) => [a + Math.cos((TAU * z) / turn + start) / [1.6, 2.6, 3.4][i], b + Math.sin((TAU * z) / (1.31 * turn) + 2 * start) / [1.6, 2.6, 3.4][i]], [0, 0]).map((v) => v / 1.12);

class Fibre {
  t = 0;
  constructor(params) { this.set(params); }
  set(params) {
    const its = glass(params), k = its.k, reach = Math.min(8, Math.max(3.6, 1 + 8 / first(its.V, its.graded).w)), { all, table } = held(its, reach), specks = specksOf(params.dirt), shaped = params.light === "spot";
    let passed = 1, amounts = all.map(({ name }) => ({ c: [+(name === params.mode), 0], s: [0, 0] }));
    if (shaped) {
      const spec = sent(params), it = beam(spec), fine = Math.max(...spec.tilt.map((v) => (Math.abs(Math.sin(v)) * it.half * k) / 1.5), (3.5 * it.half) / Math.min(...it.widths), (it.half / its.radius) * Math.max(14, 0.9 * its.V));
      const dirty = specks.filter(({ x, y, r }) => Math.hypot(x * 1e-6 - spec.at[0], y * 1e-6 - spec.at[1]) < 1.5 * it.half + r * 1e-6).map(({ kind, ...one }) => ({ kind, x: one.x * 1e-6, y: one.y * 1e-6, r: one.r * 1e-6 }));
      ({ passed, amounts } = take(table, its, it, { at: spec.at, dirt: veil(dirty, its.wavelength), cells: 2 * Math.round(Math.min(150, Math.max(dirty.length ? 70 : 40, fine))) }));
    }
    const size = ({ c, s }) => c[0] ** 2 + c[1] ** 2 + s[0] ** 2 + s[1] ** 2, shares = amounts.map(size), caught = shares.reduce((sum, v) => sum + v, 0);
    const used = all.map((it, i) => ({ l: it.l, list: table.all[i].list, turn: (travel(it, its).index - its.cladding) * k * 1e-3, ...amounts[i], share: shares[i] })).filter(({ share }) => share > 2e-7);
    // So much of the fibre that its turns of phase can still be told apart. One pattern seen by its power alone has none, and can be followed as far as asked.
    const length = params.colour === "phase" || used.length > 1 ? Math.min(params.long, (TURNS * params.nm * 1e-6) / (its.core - its.cladding)) : params.long;
    Object.assign(this, { params, its, all, table, amounts, shares, caught, passed, used, specks, length, end: length, reach });
    const look = everywhere(used, table, [16, Math.min(64, Math.max(12, 4 * (used.reduce((v, { l }) => Math.max(v, l), 0) + 1))), used.length > 1 ? 48 : 1], { reach: 1.5, length });
    let most = 0;
    for (let i = 0; i < look.re.length; i++) most = Math.max(most, look.re[i] ** 2 + look.im[i] ** 2);
    this.most = Math.sqrt(most) || 1;
    this.key = JSON.stringify(["kind", "radius", "aperture", "nm", "light", "mode", "shape", "width", "thin", "turn", "across", "offset", "side", "up", "focus", "dirt", "long"].map((name) => params[name])) + length;
    this.polarisation(params, its);
    const bare = { radius: its.radius, aperture: its.aperture, wavelength: its.wavelength, graded: its.graded };
    this.facts = { dispersion: dispersion(bare), ...spot(first(its.V, its.graded), its), late: all.map((it) => groupIndex(it, its) / C) };
    this.t = Math.min(this.t, this.end);
    return true;
  }
  /** The state of polarisation all along, as Stokes vectors. The slow axis of a fibre with rods lies through them, along x. */
  polarisation(params, its) {
    const built = params.kind === "panda" ? RODS.built : 0, push = pressed(params.push * 1e3), { length } = this, nm = its.wavelength;
    const count = Math.round(Math.min(4000, Math.max(200, 40 * ((built + push) * length * 1e-3) / nm))), dz = length / count, [turn, oval] = [2 * params.pol * RIGHT, 2 * params.swirl * RIGHT];
    let now = [1, Math.cos(oval) * Math.cos(turn), Math.cos(oval) * Math.sin(turn), Math.sin(oval)];
    const all = new Float64Array(3 * (count + 1));
    all.set(now.slice(1));
    for (let i = 1; i <= count; i++) {
      const [a, b] = push ? pushes((i - 0.5) * dz).map((v) => v * push) : [0, 0], [p, q] = [built + a, b], size = Math.hypot(p, q);
      if (size) now = plate(now, { angle: Math.atan2(q, p) / 2 / RIGHT + 90, delay: (360 * size * dz * 1e-3) / nm });
      all.set(now.slice(1), 3 * i);
    }
    this.state = all;
    this.beat = built ? nm / built * 1e3 : null;
  }
  advance(by) { this.seek(this.t + by); }
  seek(t) { this.t = Math.min(this.end, Math.max(0, t)); }
  frame() {
    const { t, its, all, table, amounts, shares, caught, passed, used, specks, length, most, key, facts, params, state, beat, reach } = this, core = 2 * its.radius * 1e6;
    const chosen = params.light === "mode" ? all.find(({ name }) => name === params.mode) ?? null : null, place = (t / length) * (state.length / 3 - 1), i = Math.min(state.length / 3 - 2, Math.floor(place)), f = place - i;
    const mix = [0, 1, 2].map((n) => state[3 * i + n] * (1 - f) + state[3 * i + 3 + n] * f), size = Math.hypot(...mix) || 1;
    return {
      t, end: this.end, V: its.V, core: its.core, cladding: its.cladding, wide: core, graded: its.graded, shares: all.map((it, n) => ({ name: it.name, l: it.l, m: it.m, b: it.b, share: shares[n], late: facts.late[n] })), held: caught, passed,
      splits: shares.filter((v) => v > 0.01 * caught).length, length, table: { step: table.step }, used, most, key, facts, specks, state, beat, reach, now: mix.map((v) => v / size),
      view: params.scope === "whole" ? (1.06 * GLASS) / (its.radius * 1e6) : NEAR, chosen: chosen && { b: chosen.b, inCore: chosen.inCore, index: travel(chosen, its).index }, amounts,
    };
  }
}

// --- the picture --------------------------------------------------------------------------------------------------------------
/** Where its parts stand: the fibre from its side, what meets its end, what is in it at the line, and a plot. */
export function places({ w, h, room = 0, params = {} }) {
  const foot = h - room - (room ? 8 : 4), small = w < 620, left = small ? 14 : 24, solid = params.view !== "cut";
  const top = solid ? 30 : 34, tall = Math.round(foot * (small ? (solid ? 0.27 : 0.2) : solid ? 0.46 : 0.34)), low = top + tall + (small ? 48 : 58);
  if (small) {
    const side = Math.round(Math.min((w - 3 * left) / 2, (foot - low - 90) * 0.66)), under = low + side + 46;
    return { small, solid, map: [left, top, w - 2 * left, tall], face: [Math.round(w / 4 - side / 2), low, side], here: [Math.round((3 * w) / 4 - side / 2), low, side], plot: [left + 34, under, w - 2 * left - 38, Math.max(50, foot - under - 34)] };
  }
  const side = Math.round(Math.min(w * 0.23, foot - low - 24, 280)), next = left + side + 22;
  return { small, solid, map: [left, top, w - 2 * left, tall], face: [left, low, side], here: [next, low, side], plot: [next + side + 66, low, w - next - side - left - 70, Math.max(60, foot - low - 34)] };
}
const BLACK = "#000000", WHITE = "#ffffff", DUST = "#6b5a45", GREASE = "rgb(150 205 235 / 0.2)";
const at = (v, { radius }) => v / radius; // μm as core radii

/** The cut along the fibre, `plane` degrees from upright, as two arrays of cells. */
function section({ used, table: { step }, length, view }, plane, [columns, rows]) {
  const re = new Float32Array(rows * columns), im = new Float32Array(rows * columns), turn = plane * RIGHT;
  const lines = Array.from({ length: rows }, (_, j) => { const r = view * (1 - (2 * j + 1) / rows), s = Math.abs(r) / step; return [Math.floor(s), s - Math.floor(s), r < 0 ? turn + Math.PI : turn]; });
  for (const { l, list, turn: run, c, s } of used) {
    const a = new Float64Array(rows), b = new Float64Array(rows);
    lines.forEach(([k, f, phi], j) => { const v = k + 1 < list.length ? list[k] * (1 - f) + list[k + 1] * f : 0, [C, S] = [v * Math.cos(l * phi), v * Math.sin(l * phi)]; a[j] = c[0] * C + s[0] * S; b[j] = c[1] * C + s[1] * S; });
    for (let i = 0; i < columns; i++) {
      const angle = (run * length * (i + 0.5)) / columns, [p, q] = [Math.cos(angle), -Math.sin(angle)];
      for (let j = 0, to = i; j < rows; j++, to += columns) { re[to] += a[j] * p - b[j] * q; im[to] += a[j] * q + b[j] * p; }
    }
  }
  return { re, im };
}

function cut(c, state, [x, y, w, h], small) {
  const { frame, params, keep, theme } = state, { t, length, view, most } = frame, front = x + (w * t) / length, edge = (v) => y + (h / 2) * (1 - v / view);
  const size = mesh(state, w, h, 2 + 1.2 * frame.used.length), phase = params.colour === "phase";
  pixels(c, { width: size[0], height: size[1], at: [x, y, w, h], keep: (keep.cut ??= {}), key: `${frame.key}${params.colour}${params.plane}${view}${size}`, fill: (data) => { const { re, im } = section(frame, params.plane, size); paint(data, re, im, most, phase); } });
  c.fillStyle = BLACK;
  c.globalAlpha = 0.72;
  c.fillRect(front, y, x + w - front, h); // where the light has not come yet
  c.globalAlpha = 1;
  for (const v of [1, -1]) polyline(c, [[x, edge(v)], [x + w, edge(v)]], WHITE, 1, [7, 5]);
  polyline(c, [[front, y - 5], [front, y + h + 5]], theme.strong, 1.6);
  polyline(c, [[front, y], [front, y + h]], WHITE, 1.6);
  if (params.scope !== "whole") words(c, "core", x + 8, edge(-1) - 6, WHITE, { size: small ? 11 : 12 });
  words(c, "cladding", x + 8, y + h - 8, WHITE, { size: small ? 11 : 12 });
  words(c, small ? "Cut along the fibre" : "The fibre cut along its middle", x, y - 11, theme.ink, { size: small ? 11 : 12 });
  words(c, phase ? "hue: phase, brightness: power" : "brightness: power", x + w, y - 11, theme.soft, { size: small ? 11 : 12, align: "right" });
  ruler(c, state, x, w, y + h + 17, front);
}
function ruler(c, { frame: { length, t }, theme }, x, w, y, front) {
  words(c, "0", x, y, theme.soft);
  words(c, `${plain(+length.toPrecision(3))} mm`, x + w, y, theme.soft, { align: "right" });
  if (front > x + 40 && front < x + w - 90) words(c, `${three(t)} mm`, front, y, theme.ink, { align: "center" });
}

/** The fibre as a thing of glass, with the light in it. */
function solid(c, state, box, small) {
  const { frame, params, keep, theme, angle } = state, [x, y, w, h] = box, look = camera(box, angle, small), { to, eye } = look, { half, radius, before } = SIZE, unit = radius / frame.view, phase = params.colour === "phase";
  const shaped = params.light === "spot", spec = shaped ? sent(params) : null, light = shaped ? beam(spec) : null, a = params.radius * 1e-6, out = [0, 0], reach = (Math.PI * spec?.waist[0] * spec?.waist[1]) / (params.nm * 1e-9);
  shine(c, state, box, look, {
    used: frame.used, table: frame.table, view: frame.view, reach: frame.reach, length: frame.length, most: frame.most, key: frame.key,
    beam: light && ((u, v, to_) => { light.light(u * a, v * a, out); to_[0] = out[0] * a; to_[1] = out[1] * a; }), way: shaped ? [...spec.at.map((v) => v / a), ...spec.tilt.map(Math.tan)] : [0, 0, 0, 0], narrow: shaped ? [spec.focus / a, (params.shape === "flat" ? 1e6 : reach) / a] : [0, 1],
  });
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  const ring = (u, r, style, width = 1, dash = [], [v0, t0] = [0, 0]) => polyline(c, Array.from({ length: 65 }, (_, i) => to(u, v0 + r * Math.sin((TAU * i) / 64), t0 + r * Math.cos((TAU * i) / 64))), style, width, dash);
  const side = Math.atan2(-eye[2], eye[1]); // the two lines of a pipe where the eye meets it at a glance
  const pipe = (r, style, width, [v0, t0] = [0, 0]) => { for (const s of [1, -1]) polyline(c, [-half, half].map((u) => to(u, v0 + s * r * Math.sin(side), t0 + s * r * Math.cos(side) * 1)), style, width); };
  const whole = params.scope === "whole", outer = whole ? GLASS * 1e-6 / a * unit : radius, near = eye[0] < 0 ? -half : half, core = unit;
  // The glass: its far end, the sides, the rods, and last the end that is turned this way.
  ring(-near, outer, "rgb(190 215 235 / 0.35)", 1);
  pipe(outer, "rgb(190 215 235 / 0.5)", 1.1);
  if (params.kind === "panda") for (const s of [1, -1]) if (whole) { const middle = [(s * RODS.at * 1e-6 * unit) / a, 0], r = (RODS.radius * 1e-6 * unit) / a; for (const u of [-half, half]) ring(u, r, "rgb(240 170 120 / 0.75)", 1.1, [], middle); pipe(r, "rgb(240 170 120 / 0.45)", 1, middle); }
  pipe(core, "rgb(255 255 255 / 0.4)", 1);
  ring(-near, core, "rgb(255 255 255 / 0.4)", 1);
  ring(near, core, "rgb(255 255 255 / 0.85)", 1.2);
  ring(near, outer, "rgb(190 215 235 / 0.9)", 1.3);
  for (const { kind, ...one } of frame.specks) {
    const [v, t, r] = [one.x, one.y, one.r].map((value) => (value * 1e-6 * unit) / a);
    if (Math.hypot(v, t) > outer) continue;
    c.beginPath();
    for (let i = 0; i <= 24; i++) c[i ? "lineTo" : "moveTo"](...to(-half, v + r * Math.sin((TAU * i) / 24), t + r * Math.cos((TAU * i) / 24)));
    c.fillStyle = kind === "dust" ? DUST : GREASE;
    c.globalAlpha = eye[0] < 0 || kind !== "dust" ? 1 : 0.5;
    c.fill();
    c.globalAlpha = 1;
  }
  const front = -half + (2 * half * frame.t) / frame.length;
  ring(front, outer * 1.03, WHITE, 1.3, [5, 4]);
  c.restore();
  Object.assign(keep, { along: [to(-half, 0, 0), to(half, 0, 0)] });
  words(c, !state.hands ? "The light in the fibre" : small ? "Drag to turn it" : "The light in the fibre. Drag to turn it", x, y - 9, theme.ink, { size: small ? 11 : 12 });
  words(c, phase ? "hue: phase" : whole ? "to scale across, squeezed along" : "close to the core", x + w, y - 9, theme.soft, { size: small ? 11 : 12, align: "right" });
  words(c, `${three(frame.t)} of ${plain(+frame.length.toPrecision(3))} mm`, x + w, y + h + 17, theme.ink, { align: "right" });
  if (shaped && !small) words(c, "the beam comes in", x, y + h + 17, theme.soft);
}

const ellipse = (c, [x, y], [s1, s2, s3], size, style, width = 1.8) => {
  const turn = Math.atan2(s2, s1) / 2, thin = Math.tan(Math.asin(Math.max(-1, Math.min(1, s3))) / 2), [p, q] = [Math.cos(turn), Math.sin(turn)];
  polyline(c, Array.from({ length: 41 }, (_, i) => { const [u, v] = [Math.cos((TAU * i) / 40), thin * Math.sin((TAU * i) / 40)]; return [x + (size * (u * p - v * q)) / Math.hypot(1, thin), y - (size * (u * q + v * p)) / Math.hypot(1, thin)]; }), style, width);
  return thin;
};
const ring = (c, x, y, r, style, width = 1.3, dash = []) => polyline(c, Array.from({ length: 73 }, (_, i) => [x + r * Math.cos((TAU * i) / 72), y + r * Math.sin((TAU * i) / 72)]), style, width, dash);
/** The glass about the core on a picture of the end, where it can be seen. */
function glassAbout(c, { params, frame }, [x, y], k) {
  ring(c, x, y, k, "rgb(255 255 255 / 0.9)", 1, [7, 5]);
  if (frame.view * params.radius < GLASS) return;
  ring(c, x, y, (k * GLASS) / params.radius, "rgb(190 215 235 / 0.9)", 1.3);
  if (params.kind === "panda") for (const s of [1, -1]) ring(c, x + (s * k * RODS.at) / params.radius, y, (k * RODS.radius) / params.radius, "rgb(240 170 120 / 0.9)", 1.3);
}
/** Where the beam and its handles lie on the picture of the end: its middle, the end of its long axis, and the edge of the core. */
function handles({ params, frame: { view } }, [x, y, s]) {
  const k = s / 2 / view, middle = [x + s / 2, y + s / 2], to = k / params.radius, spot = [middle[0] + to * params.across, middle[1] - to * params.offset], turn = params.turn * RIGHT, grown = beam(sent(params)).widths.map((v) => v * 1e6 * to);
  return { k, to, middle, spot, grown, turn, rim: [spot[0] + Math.max(20, grown[0]) * Math.cos(turn), spot[1] - Math.max(20, grown[0]) * Math.sin(turn)], core: [1, 1].map((v, i) => middle[i] + Math.max(24, k) * Math.SQRT1_2) };
}

/** What meets the end: the beam, and the dirt in its way. */
function meets(c, state, [x, y, s], small) {
  const { frame, params, keep, theme, hands } = state, { k, to, middle, spot, grown, turn, rim, core } = handles(state, [x, y, s]), shaped = params.light === "spot", a = params.radius * 1e-6, { view } = frame;
  c.fillStyle = BLACK;
  c.fillRect(x, y, s, s);
  if (shaped) {
    const size = mesh(state, s, s, 10), it = beam(sent(params)), dirt = veil(frame.specks.map(({ kind, ...one }) => ({ kind, x: one.x * 1e-6, y: one.y * 1e-6, r: one.r * 1e-6 })), params.nm * 1e-9);
    pixels(c, { width: size[0], height: size[1], at: [x, y, s, s], keep: (keep.meets ??= {}), key: `${frame.key}${params.colour}${view}${size}`, fill: (data) => {
      const re = new Float32Array(size[0] * size[1]), im = new Float32Array(size[0] * size[1]), [out, off] = [[0, 0], [1, 0]];
      let most = 0;
      for (let j = 0, n = 0; j < size[1]; j++) for (let i = 0; i < size[0]; i++, n++) {
        const [u, v] = [view * a * ((2 * i + 1) / size[0] - 1), view * a * (1 - (2 * j + 1) / size[1])];
        it.light(u, v, out);
        most = Math.max(most, out[0] ** 2 + out[1] ** 2);
        if (dirt) dirt(u, v, off);
        re[n] = out[0] * off[0] - out[1] * off[1];
        im[n] = out[0] * off[1] + out[1] * off[0];
      }
      paint(data, re, im, Math.sqrt(most) || 1, params.colour === "phase");
    } });
  }
  c.save();
  c.beginPath();
  c.rect(x, y, s, s);
  c.clip();
  for (const one of frame.specks) disc(c, middle[0] + to * one.x, middle[1] - to * one.y, to * one.r, one.kind === "dust" ? DUST : GREASE, one.kind === "dust" ? "#a08a6c" : "rgb(190 225 245 / 0.35)", 1);
  glassAbout(c, state, middle, k);
  const orange = theme.apart[1];
  if (shaped) {
    polyline(c, Array.from({ length: 73 }, (_, i) => { const [u, v] = [grown[0] * Math.cos((TAU * i) / 72), grown[1] * Math.sin((TAU * i) / 72)]; return [spot[0] + u * Math.cos(turn) - v * Math.sin(turn), spot[1] - u * Math.sin(turn) - v * Math.cos(turn)]; }), orange, 1.3, [3, 3]);
    const lean = Math.hypot(params.side, params.up);
    if (lean > 0.05) { // which way the beam runs
      const long = Math.min(s * 0.3, 10 + 5 * lean), [p, q] = [params.side / lean, -params.up / lean], tip = [spot[0] + p * long, spot[1] + q * long];
      polyline(c, [spot, tip], orange, 1.8);
      polyline(c, [[tip[0] - 7 * p - 4 * q, tip[1] - 7 * q + 4 * p], tip, [tip[0] - 7 * p + 4 * q, tip[1] - 7 * q - 4 * p]], orange, 1.8);
    }
  }
  if (hands && keep.brush && params.tool !== "beam") ring(c, ...keep.brush, Math.max(5, to * brush(state)), WHITE, 1.2, [3, 3]);
  c.restore();
  if (hands) {
    disc(c, ...core, keep.held === "radius" ? 7 : 5, BLACK, WHITE, 2);
    if (shaped && within({ x: rim[0], y: rim[1] }, [x, y, s, s])) disc(c, ...rim, keep.held === "width" ? 6.5 : 4.5, BLACK, orange, 2);
    if (shaped) disc(c, Math.min(x + s, Math.max(x, spot[0])), Math.min(y + s, Math.max(y, spot[1])), keep.held === "spot" ? 7 : 5, grown[0] < 16 ? null : orange, grown[0] < 16 ? orange : BLACK, 1.5);
  }
  words(c, small ? "What comes in" : "What meets the end", x, y - 9, theme.ink, { size: small ? 11 : 12 });
  words(c, `core ${plain(2 * params.radius)} μm wide`, x + s / 2, y + s + 17, theme.soft, { align: "center" });
}

/** The light across the fibre at the place that it has reached, with its polarisation. */
function here(c, state, [x, y, s], small) {
  const { frame, params, keep, theme } = state, { view, used, table, most, t } = frame, waves = used.reduce((v, { l }) => Math.max(v, l), 0), size = mesh(state, s, s, 36 + 9 * waves);
  pixels(c, { width: size[0], height: size[1], at: [x, y, s, s], keep: (keep.here ??= {}), fill: (data) => {
    const [columns, rows] = size, count = 120, far = Math.min(frame.reach, view * Math.SQRT2), lines = [...new Set(used.map(({ l }) => l))];
    // By the number of lines first, as everywhere() does it, and then each pixel between two radii.
    const sums = lines.map((l) => { const list = used.filter((one) => one.l === l), upright = everywhere(list.map((one) => ({ ...one, s: [0, 0] })), table, [count, 1, 1], { reach: far, length: 0, from: t }), across = l ? everywhere(list.map((one) => ({ ...one, c: one.s, s: [0, 0] })), table, [count, 1, 1], { reach: far, length: 0, from: t }) : null; return [upright, across]; });
    const re = new Float32Array(columns * rows), im = new Float32Array(columns * rows);
    for (let j = 0, n = 0; j < rows; j++) for (let i = 0; i < columns; i++, n++) {
      const [u, v] = [view * ((2 * i + 1) / columns - 1), view * (1 - (2 * j + 1) / rows)], r = Math.hypot(u, v) || 1e-9, place = (r / far) * (count - 1), low = Math.floor(place), f = place - low;
      if (low > count - 2) continue;
      const [C, S] = [v / r, u / r];
      let [p, q, l] = [1, 0, 0];
      for (let m = 0; m < lines.length; m++) {
        // cos lφ and sin lφ by turning on, since the lines come in any order only where few are used
        if (lines[m] < l) [p, q, l] = [1, 0, 0];
        while (l < lines[m]) { [p, q] = [p * C - q * S, q * C + p * S]; l++; }
        const [a, b] = sums[m];
        re[n] += (a.re[low] * (1 - f) + a.re[low + 1] * f) * p + (l ? (b.re[low] * (1 - f) + b.re[low + 1] * f) * q : 0);
        im[n] += (a.im[low] * (1 - f) + a.im[low + 1] * f) * p + (l ? (b.im[low] * (1 - f) + b.im[low + 1] * f) * q : 0);
      }
    }
    paint(data, re, im, most, params.colour === "phase");
  } });
  const k = s / 2 / view, middle = [x + s / 2, y + s / 2];
  c.save();
  c.beginPath();
  c.rect(x, y, s, s);
  c.clip();
  glassAbout(c, state, middle, k);
  if (!places(state).solid) { const a = params.plane * RIGHT, long = s; polyline(c, [[middle[0] - long * Math.sin(a), middle[1] + long * Math.cos(a)], [middle[0] + long * Math.sin(a), middle[1] - long * Math.cos(a)]], "rgb(255 255 255 / 0.35)", 1, [2, 5]); }
  c.restore();
  const r = small ? 13 : 17, corner = [x + s - r - 7, y + s - r - 7];
  disc(c, ...corner, r + 3, "rgb(0 0 0 / 0.65)", "rgb(255 255 255 / 0.3)", 1);
  ellipse(c, corner, frame.now, r - 2, theme.apart[0], 2);
  words(c, small ? (places(state).solid ? "In it, at the ring" : "In it, at the line") : places(state).solid ? "In the fibre, at the ring" : "In the fibre, at the line", x, y - 9, theme.ink, { size: small ? 11 : 12 });
  words(c, "corner: polarisation", x + s / 2, y + s + 17, theme.soft, { align: "center" });
}

const curves = new Map();
/** b of the first patterns that start before V reaches `top`, each from its start on. Kept, since it is the same for every fibre of a kind. */
function ladder(top, graded) {
  const key = `${top} ${graded}`;
  if (!curves.has(key)) curves.set(key, patterns(top, graded).slice(0, 24).map(({ name, l, m, cutoff }) => {
    const points = [[cutoff, 0]], count = 32;
    for (let i = 1; i <= count; i++) { const V = cutoff + (top - cutoff) * (i / count) ** 1.7; points.push([V, lone(V, l, m, graded).b]); }
    return { name, l, m, points };
  }));
  return curves.get(key);
}
const reach = (V) => [5, 8, 14, 30, 50].find((top) => V < 0.92 * top) ?? 60;
const alone = (graded) => patterns(8, graded).find(({ l }) => l === 1).cutoff; // V below which only LP01 is left
const ONE = { false: alone(false), true: alone(true) };

function shapes(c, { frame, params, theme, keep }, box) {
  const top = reach(frame.V), lines = ladder(top, frame.graded), one = ONE[frame.graded], { X, Y, inside, across } = axes(c, theme, box, { across: { from: 0, to: top, name: "V = 2π a NA / λ" }, up: { from: 0, to: 1, name: "b: 0 as in the cladding, 1 as in the core", marks: [0, 0.25, 0.5, 0.75, 1] } });
  keep.pick = (x) => { const V = across(x); return V > 0 ? (TAU * params.radius * 1e3 * params.aperture) / V : null; };
  const live = new Map(frame.shares.map((it) => [it.name, it])), green = theme.apart[2], fed = (it) => (params.light === "spot" ? it.share > 0.005 : it.name === params.mode);
  inside(() => {
    c.fillStyle = theme.veil(0.06);
    c.fillRect(X(0), Y(1), X(one) - X(0), Y(0) - Y(1));
    for (const { name, points } of lines) {
      const its = live.get(name), lit = its && fed(its);
      polyline(c, points.map(([V, b]) => [X(V), Y(b)]), lit || (name === params.mode && params.light === "mode") ? theme.strong : theme.soft, lit ? 2.2 : 1.1);
    }
    polyline(c, [[X(frame.V), Y(0)], [X(frame.V), Y(1)]], green, 1.2);
    for (const it of frame.shares) disc(c, X(frame.V), Y(it.b), fed(it) ? 5 : 2, green, theme.paper, 1.2);
  });
  if (X(one) - X(0) > 70) words(c, "one pattern", (X(0) + X(one)) / 2, Y(0.93), theme.soft, { align: "center", size: 11 });
  for (const { l, m, points } of lines.slice(0, 6)) { const [V, b] = points.at(-1); if (V >= top * 0.99 && b > 0.05 && top < 10) words(c, title({ l, m }), X(V) - 6, Y(b) + (l === 0 && m > 1 ? 20 : -7), theme.ink, { align: "right", size: 11 }); }
}

const spans = new Map();
/** D in ps/(nm km) of LP01 and of the glass alone over the wavelengths of the plot. */
function spread({ radius, aperture }, graded) {
  const key = `${radius} ${aperture} ${graded}`;
  if (!spans.has(key)) {
    if (spans.size > 20) spans.clear();
    const bare = (um, a) => dispersion({ radius: radius * 1e-6, aperture: a, wavelength: um * 1e-6, graded }).D * 1e6, all = Array.from({ length: 49 }, (_, i) => 0.7 + (1.3 * i) / 48);
    spans.set(key, { all, guided: all.map((um) => bare(um, aperture)), glass: all.map((um) => bare(um, 1e-4)) });
  }
  return spans.get(key);
}
function colours(c, { frame, params, theme, keep }, box) {
  const { all, guided, glass: bare } = spread(params, frame.graded), low = Math.min(-120, Math.floor(guided[24] / 50) * 50), { X, Y, inside, across } = axes(c, theme, box, {
    across: { from: 0.7, to: 2, name: "wavelength (μm)" }, up: { from: low, to: 60, name: "D of LP₀₁, ps in a km for each nm" },
  });
  keep.pick = (x) => across(x) * 1e3;
  const line = (list) => list.map((v, i) => [X(all[i]), Y(v)]), [blue, orange, green] = theme.apart, D = frame.facts.dispersion.D * 1e6;
  inside(() => {
    polyline(c, [[X(0.7), Y(0)], [X(2), Y(0)]], theme.rule, 1.4);
    polyline(c, line(bare), orange, 1.4, [6, 5]);
    polyline(c, line(guided), theme.strong, 2.3);
    polyline(c, [[X(params.nm / 1e3), Y(low)], [X(params.nm / 1e3), Y(60)]], green, 1.2);
    if (D > low && D < 60) disc(c, X(params.nm / 1e3), Y(D), 5.5, green, theme.paper, 2);
  });
  words(c, "glass alone", X(1.02) + 4, Y(bare[12]) - 10, orange, { align: "right" });
  words(c, "shorter waves ahead", X(2) - 6, Y(0) - 7, blue, { align: "right", size: 11 });
  words(c, "longer waves ahead", X(2) - 6, Y(0) + 15, blue, { align: "right", size: 11 });
}

function shares(c, { frame, params, theme, keep }, box) {
  keep.pick = null;
  const extra = params.light === "spot" ? [...(frame.passed < 0.9995 ? [["dirt", 1 - frame.passed]] : []), ["missed", Math.max(0, frame.passed - frame.held)]] : [];
  const list = frame.shares.map((it, i) => ({ ...it, i })).sort((a, b) => b.share - a.share).slice(0, Math.max(1, Math.min(8, Math.floor(box[2] / 44) - extra.length))).sort((a, b) => a.i - b.i), rest = frame.held - list.reduce((sum, { share }) => sum + share, 0);
  const rows = [...list.map((it) => [title(it), it.share]), ...(rest > 0.002 ? [["others", rest]] : []), ...extra];
  const step = 1 / rows.length, { X, Y } = axes(c, theme, box, { across: { from: 0, to: 1, marks: [] }, title: "share of the light", up: { from: 0, to: 1, marks: [0, 0.25, 0.5, 0.75, 1], text: (v) => `${100 * v}%` } });
  rows.forEach(([name, share], i) => {
    const [a, b] = [X((i + 0.2) * step), X((i + 0.8) * step)];
    c.fillStyle = name === "dirt" ? theme.apart[1] : name === "missed" ? theme.soft : theme.apart[2];
    c.fillRect(a, Y(share), b - a, Y(0) - Y(share));
    words(c, name, (a + b) / 2, Y(0) + 16, theme.ink, { align: "center", size: 11 });
    words(c, share > 0.995 ? "100%" : share < 0.001 ? "0" : `${(100 * share).toFixed(share < 0.1 ? 1 : 0)}%`, (a + b) / 2, Math.max(Y(share) - 6, box[1] + 12), share > 0.93 ? theme.paper : theme.soft, { align: "center", size: 11 });
  });
}

/** When the light in each pattern comes out: what a flash that goes in at once has become. */
function arrival(c, { frame, params, theme, keep }, box) {
  keep.pick = null;
  const first_ = Math.min(...frame.shares.map(({ late }) => late)), all = frame.shares.map((it) => ({ ...it, late: (it.late - first_) * 1e12 })), last = Math.max(...all.map(({ late }) => late), 1e-3), high = Math.max(...all.map(({ share }) => share), 0.02);
  const most = [0.05, 0.1, 0.2, 0.5, 1].find((v) => high <= v) ?? 1, { X, Y, inside } = axes(c, theme, box, { across: { from: -0.04 * last, to: 1.08 * last, name: "picoseconds later, after a metre" }, up: { from: 0, to: 1.05 * most, name: "share of the light", text: (v) => `${plain(100 * v)}%` } });
  inside(() => {
    for (const { late, share } of all) polyline(c, [[X(late), Y(0)], [X(late), Y(share)]], theme.apart[2], share > 1e-3 ? 2.4 : 1);
    for (const { late, share } of all) disc(c, X(late), Y(share), share > 1e-3 ? 3.5 : 1.5, theme.apart[2]);
  });
  if (all.length === 1) words(c, "Only one pattern, so it all comes at once", box[0] + box[2] - 6, box[1] + 16, theme.soft, { align: "right" });
}

/** How much of the light still has the polarisation that went in, all along, with the ellipse at a few places above it. */
function polarised(c, { frame, theme, keep }, box) {
  keep.pick = null;
  const { state, length, t, beat } = frame, count = state.length / 3 - 1, [s1, s2, s3] = state, { X, Y, inside } = axes(c, theme, box, { across: { from: 0, to: length, name: "mm along the fibre" }, up: { from: 0, to: 1.42, marks: [0, 0.5, 1], text: (v) => `${100 * v}%` } });
  const [blue, orange, green] = theme.apart, same = (i) => (1 + state[3 * i] * s1 + state[3 * i + 1] * s2 + state[3 * i + 2] * s3) / 2, here = (t / length) * count;
  inside(() => {
    if (beat) polyline(c, Array.from({ length: count + 1 }, (_, i) => [X((length * i) / count), Y((1 + state[3 * i]) / 2)]), blue, 1.5, [6, 4]);
    polyline(c, Array.from({ length: count + 1 }, (_, i) => [X((length * i) / count), Y(same(i))]), theme.strong, 2);
    polyline(c, [[X(t), Y(0)], [X(t), Y(1.05)]], green, 1.2);
    disc(c, X(t), Y(same(Math.round(here))), 5, green, theme.paper, 1.5);
  });
  const many = Math.max(3, Math.floor(box[2] / 34)), size = Math.min(13, (Y(1.02) - box[1]) / 2);
  for (let n = 0; n < many; n++) { const i = Math.round(((n + 0.5) / many) * count); ellipse(c, [X((length * i) / count), box[1] + size], [0, 1, 2].map((k) => state[3 * i + k]), size - 1, theme.ink, 1.5); }
  if (beat && beat < length && X(beat) - X(0) > 26) { const y = Y(1.08); polyline(c, [[X(0) + 2, y], [X(beat) - 2, y]], orange, 1.6); words(c, "one beat", X(beat) + 4, y + 4, orange, { size: 11 }); }
  words(c, "still as it went in", box[0] - 34, box[1] - 9, theme.ink);
  if (beat) words(c, "on the slow axis", box[0] + 76, box[1] - 9, blue);
}
const PLOTS = { shapes, colours, shares, arrival, polarisation: polarised };

export function draw(c, state) {
  const all = places(state);
  (all.solid ? solid : cut)(c, state, all.map, all.small);
  meets(c, state, all.face, all.small);
  here(c, state, all.here, all.small);
  PLOTS[state.params.plot](c, state, all.plot);
}

/** How large the brush is, in μm: a speck, a smear or a cloth. */
const brush = ({ params, frame: { view } }) => view * params.radius * { dust: 0.07, grease: 0.28, wipe: 0.2, beam: 0 }[params.tool];
/** One dab of it at a point of the picture of the end. Gives the new word for the dirt, or null where nothing changes. */
function dab(p, state, [x, y, s], last) {
  const { params, frame: { view } } = state, to = s / 2 / view / params.radius, u = (p.x - x - s / 2) / to, v = (y + s / 2 - p.y) / to, size = brush(state), all = specksOf(params.dirt);
  if (params.tool === "wipe") { const left = all.filter((it) => Math.hypot(it.x - u, it.y - v) > size + 0.5 * it.r); return left.length < all.length ? wordOf(left) : null; }
  if (last && Math.hypot(u - last[0], v - last[1]) < 1.1 * size) return null;
  Object.assign(state.keep, { last: [u, v] });
  return wordOf([...all, { kind: params.tool, x: u, y: v, r: size * (params.tool === "dust" ? [1, 0.6, 1.5, 0.8][all.length % 4] : 1) }]);
}
const round = (v) => +v.toPrecision(3);

const hand = {
  cursor: "default",
  scroll: "free",
  /** Takes hold of the beam, of its width, of the edge of the core, of the wavelength on a plot, or of the distance, or uses the brush. Beside all of that it turns the fibre. */
  down(p, state, view) {
    const { keep, params } = state, all = places(state), it = handles(state, all.face), near = p.touch ? 24 : 13, close = ([u, v]) => Math.hypot(p.x - u, p.y - v) < near, shaped = params.light === "spot", on = within(p, [...all.face, all.face[2]]);
    keep.held = on && params.tool !== "beam" ? "brush" : close(it.core) ? "radius" : shaped && close(it.spot) ? "spot" : shaped && close(it.rim) ? "width" : on ? (shaped ? "spot" : null)
      : within(p, all.plot, 8) && keep.pick ? "nm" : !all.solid && within(p, all.map, 6) ? "time" : null;
    if (!keep.held) return false;
    keep.from = { x: p.x, y: p.y, params, ...it };
    keep.last = null;
    return keep.held === "radius" || keep.held === "width" ? undefined : hand.move(p, state, view);
  },
  move(p, state, view) {
    const { keep } = state, { from, held: its } = keep, all = places(state), { min, max } = view.demo.params[its] ?? {}, to = (name, v) => { const { min: a, max: b } = view.demo.params[name]; return { [name]: round(Math.min(Math.max(v, a), b)) }; };
    keep.brush = [p.x, p.y];
    if (its === "brush") { const dirt = dab(p, state, all.face, keep.last); if (dirt !== null) view.set({ dirt }); }
    else if (its === "radius") view.set(to("radius", (from.params.radius * Math.hypot(p.x - from.middle[0], p.y - from.middle[1])) / Math.hypot(from.x - from.middle[0], from.y - from.middle[1])));
    else if (its === "width") view.set(to("width", (from.params.width * Math.hypot(p.x - from.spot[0], p.y - from.spot[1])) / Math.max(1, Math.hypot(from.x - from.spot[0], from.y - from.spot[1]))));
    else if (its === "spot") { const snap = (v) => (Math.abs(v) < 0.05 * from.params.radius ? 0 : v); view.set({ ...to("across", snap((p.x - from.middle[0]) / from.to)), ...to("offset", snap((from.middle[1] - p.y) / from.to)) }); }
    else if (its === "nm") { const v = keep.pick(p.x); if (v) view.set({ nm: Math.round(Math.min(Math.max(v, min), max)) }); }
    else if (its === "time") { view.pause(); view.seek(((p.x - all.map[0]) / all.map[2]) * state.frame.length); }
  },
  /** The brush follows the pointer before it is pressed. */
  over(p, state) {
    const { keep } = state, all = places(state), on = state.params.tool !== "beam" && within(p, [...all.face, all.face[2]]);
    if (!on && !keep.brush) return false;
    keep.brush = on ? [p.x, p.y] : null;
  },
  leave(p, { keep }) { if (!keep.brush) return false; keep.brush = null; },
  up(p, { keep }) { keep.held = null; },
  cancel(p, { keep }) { keep.held = null; },
};

const plainBeam = { light: "spot", mode: "LP01", shape: "round", thin: 1, turn: 0, across: 0, offset: 0, side: 0, up: 0, focus: 0, pol: 0, swirl: 0, push: 0, tool: "beam", dirt: "none" };
const line = { ...plainBeam, kind: "telecom", ...KINDS.telecom, view: "solid", scope: "core", colour: "power", plot: "shapes", plane: 0 };
const some = { ...line, nm: 850, width: 3.5, offset: 2.2, long: 4 };
const percent = (v) => `${(100 * v).toFixed(v > 0.9995 ? 0 : v > 0.99 || v < 0.1 ? 1 : 0)}%`;
const panda = { ...line, kind: "panda", ...KINDS.panda, scope: "whole", plot: "polarisation" };

export default define({
  name: "fibre",
  title: "Optical fibre",
  line: "Shape a beam and send it into a thread of glass. Turn it round, try other fibres, or get its end dirty.",
  backends: ["js"],
  shape: "desk",
  groups: [["beam", "Beam"], ["glass", "Fibre"], ["dirt", "Dirt"], ["look", "Picture"]],
  params: {
    light: choice("What is sent in", [["spot", "A beam"], ["mode", "One pattern (mode)"]], "spot", { group: "beam", help: "A beam from a laser is split over the patterns of the fibre. A pattern sent in alone keeps its shape." }),
    mode: choice("Pattern", MODES, "LP01", { group: "beam", when: (p) => p.light === "mode", help: "The first number counts the lines through the middle where the light is dark, the second its bright rings. LP₀₁ fits into every fibre." }),
    shape: choice("Shape", [["round", "Gaussian"], ["lobes", "Two lobes"], ["ring", "Ring with a twist"], ["flat", "Flat top"]], "round", { group: "beam", when: (p) => p.light === "spot", help: "Most lasers give a Gaussian. Two lobes have opposite signs. The phase of the ring turns once about its dark middle. A flat top is even all over." }),
    width: range("Radius of the beam", [0.5, 40, 0.1], some.width, { group: "beam", exact: true, log: true, when: (p) => p.light === "spot", unit: "μm", help: "Where its power has fallen to 1/e², about 14%, at its narrowest. Drag the small ring on its edge. Least is lost where the beam looks like a pattern." }),
    across: range("To the right", [-40, 40, 0.1], 0, { group: "beam", exact: true, when: (p) => p.light === "spot", unit: "μm", help: "How far the beam lies to the right of the middle. Drag the orange dot." }),
    offset: range("Up", [-40, 40, 0.1], some.offset, { group: "beam", exact: true, when: (p) => p.light === "spot", unit: "μm", help: "How far it lies above the middle. A beam off the middle feeds the lopsided patterns too, and then the light swings from side to side." }),
    side: range("Tilt to the right", [-15, 15, 0.1], 0, { group: "beam", exact: true, when: (p) => p.light === "spot", unit: "°", help: "The angle at which it comes in, in air. Beyond the angle whose sine is the numerical aperture hardly anything is held." }),
    up: range("Tilt upwards", [-15, 15, 0.1], 0, { group: "beam", exact: true, when: (p) => p.light === "spot", unit: "°", help: "The same, upwards. A tilt matters most for a wide beam, whose edges then come in at different times." }),
    focus: range("Focus behind the end", [-200, 200, 1], 0, { group: "beam", exact: true, when: (p) => p.light === "spot" && p.shape !== "flat", unit: "μm", help: "Where the beam is narrowest. Below 0 that is in front of the fibre, and it has spread again when it gets there." }),
    thin: range("Roundness", [0.2, 1, 0.01], 1, { group: "beam", exact: true, when: (p) => p.light === "spot", help: "Its narrow side over its wide side. Laser diodes give beams that are two or three times as wide one way." }),
    turn: range("Turned by", [0, 180, 1], 0, { group: "beam", exact: true, when: (p) => p.light === "spot" && (p.thin < 1 || p.shape === "lobes"), unit: "°", help: "The direction of its wide side, from the right upwards. For two lobes, the line through both." }),
    pol: range("Polarisation", [0, 180, 1], 0, { group: "beam", exact: true, unit: "°", help: "The direction in which the electric field swings, from the right upwards. In a fibre that keeps polarisation, 0 is along its slow axis and 90 along its fast one." }),
    swirl: range("Elliptical by", [-45, 45, 1], 0, { group: "beam", exact: true, unit: "°", help: "At 0 the field swings along a line, and at 45 or −45 it goes round in a circle." }),
    kind: choice("Kind of fibre", [["telecom", "Telecom, single mode"], ["visible", "Red light, single mode"], ["wide", "Wide core"], ["graded", "Graded core"], ["panda", "Polarisation maintaining"]], "telecom", {
      group: "glass", brings: (v) => ({ ...KINDS[v], across: 0, offset: 0, scope: v === "panda" ? "whole" : "core", ...(v === "panda" && { plot: "polarisation" }) }), help: "Each starts with the sizes of a real fibre, which you can then change. In a graded core the glass gets less dense towards its edge. Polarisation maintaining has two rods that press on the core.",
    }),
    nm: range("Wavelength", [500, 2000, 1], some.nm, { group: "glass", exact: true, unit: "nm", help: "In vacuum. Shorter waves see a fibre as thicker, so more patterns fit. Drag it on the plot." }),
    radius: range("Radius of the core", [1, 30, 0.01], some.radius, { group: "glass", exact: true, limits: (p) => [1, Math.min(30, (59.9 * p.nm * 1e-3) / (TAU * p.aperture))], log: true, unit: "μm", help: "Drag the edge of the core on the picture of the end. The glass around it, the cladding, is 125 μm wide in nearly every fibre." }),
    aperture: range("Numerical aperture", [0.08, 0.22, 0.001], some.aperture, { group: "glass", exact: true, help: "√(n₁² − n₂²): how much denser the glass in the middle of the core is. It is also the sine of the widest angle at which light is taken in." }),
    push: range("Pressed at random, up to", [0, 1, 0.01], 0, { group: "glass", exact: true, unit: "N/mm", help: "Bends, clamps and cables press on a fibre, and change its polarisation. Here the force and its direction change over a few centimetres. One with rods hardly minds." }),
    tool: choice("A press on the end", [["beam", "Moves the beam"], ["dust", "Puts on dust"], ["grease", "Puts on grease"], ["wipe", "Wipes"]], "beam", { look: true, group: "dirt", help: "What the pointer does on the picture of the end of the fibre. Dust stops the light. Grease is clear, but it bends the light as a bad lens does." }),
    dirt: spelled("Dirt on the end", DIRT, "none", { group: "dirt", help: "The specks and smears on the end of the fibre, with the place and the size of each." }),
    view: choice("The fibre", [["solid", "In 3D"], ["cut", "Cut open"]], "solid", { look: true, group: "look", help: "In 3D you see all of its light from outside, and can turn it. Cut open, you see it on a plane through the middle." }),
    scope: choice("How much of it", [["core", "Close to the core"], ["whole", "The whole fibre"]], "core", { look: true, group: "look", help: "The whole fibre is 125 μm wide. The light keeps to the core, which in a single-mode fibre is some fifteen times narrower." }),
    colour: choice("Colour", [["power", "Power"], ["phase", "Phase too"]], "power", { group: "look", help: "With phase, the hue turns once for each wave by which the light falls behind a wave in the cladding." }),
    plot: choice("Plot", [["shapes", "Which patterns fit"], ["shares", "Share of each"], ["arrival", "When each arrives"], ["polarisation", "Polarisation"], ["colours", "Dispersion"]], "shapes", { look: true, group: "look", help: "b tells how much a pattern feels the core. Dispersion is how much later a wavelength arrives that is one nanometre longer." }),
    plane: range("Turn the cut", [0, 180, 1], 0, { look: true, group: "look", when: (p) => p.view === "cut", unit: "°", help: "From upright to the right. The dotted line on the picture across the fibre shows where it is cut." }),
    long: range("Length shown", [0.1, 500, 0.1], some.long, { group: "look", log: true, unit: "mm", exact: true, help: "How much of the fibre the picture holds. Where several patterns beat, at most 60 turns of phase are shown." }),
  },
  presets: {
    "Beam off the middle": some,
    "Telecom fibre, 1550 nm": { ...line, offset: 0 },
    "A tilted beam": { ...some, offset: 0, side: 3, view: "cut", plane: 90 },
    "Two lobes": { ...some, offset: 0, shape: "lobes", turn: 90, width: 3, long: 2, colour: "phase" },
    "Ring with a twist": { ...some, offset: 0, shape: "ring", width: 3, long: 1, colour: "phase" },
    "Wide core, many patterns": { ...line, kind: "wide", ...KINDS.wide, width: 4, offset: 10, across: 4, plot: "arrival" },
    "Graded core": { ...line, kind: "graded", ...KINDS.graded, width: 4, offset: 12, plot: "arrival" },
    "Polarisation kept": { ...panda, push: 0.8, long: 100 },
    "The same in a plain fibre": { ...line, scope: "whole", plot: "polarisation", push: 0.8, long: 100 },
    "Halfway between the axes": { ...panda, pol: 45 },
    "Dust on the end": { ...line, scope: "whole", width: 5.2, dirt: wordOf(scatter("dust", 30, 4)), plot: "shares" },
    "Fingerprint": { ...line, kind: "graded", ...KINDS.graded, dirt: wordOf(scatter("finger", 32, 2)), plot: "shares", width: 12 },
    "Where dispersion is zero": { ...line, nm: 1298, plot: "colours" },
  },
  clock: { unit: "mm", along: true, step: 0.005, pace: (p, sim) => sim.end / 12, rest: 0.8 },
  still: 0.62,
  hint: "Drag the orange dot to move the beam, and the fibre to turn it.",
  simulate: (params) => new Fibre(params),
  pictures: {
    stage: canvas(draw, { words: true,
      home: () => ({ yaw: 0.5, pitch: 0.34 }), low: 0.08, high: 1.45, hand,
      label: "A glass fibre with the light in it, the beam that meets its end, the light across it at the place that it has reached, and a plot. Drag the beam, its edge, the edge of the core, or the wavelength on the plot. Anywhere else a drag turns the fibre.",
    }),
  },
  /** Buttons that make the end dirty all at once, or clean. */
  tools(view, controls) {
    const row = make("div", "orders", controls);
    controls.querySelector('[data-param="tool"]')?.closest(".choice, .pick")?.after(row);
    let seed = 4;
    const all = [["Dust all over", () => wordOf(scatter("dust", reachOf(view.params), ++seed))], ["Fingerprint", () => wordOf(scatter("finger", reachOf(view.params), ++seed))], ["Clean it", () => "none"]].map(([text, word]) => {
      const button = Object.assign(make("button", "", row), { type: "button", textContent: text });
      button.addEventListener("click", () => view.set({ dirt: word() }));
      return button;
    });
    const show = () => { all[2].disabled = view.params.dirt === "none"; };
    view.on("frame", show);
    show();
  },
  readings: ({ t, V, core, cladding, shares: all, held: caught, passed, facts, chosen, length, now, beat }, p) => ({
    distance_mm: t, length_mm: length, V, core_index: core, cladding_index: cladding, patterns: all.length, caught, past_dirt: passed, index: chosen?.index ?? null, in_core: chosen?.inCore ?? null,
    mode_field_diameter_um: facts.field * 1e6, effective_area_um2: facts.area * 1e12, kerr_per_W_km: kerr(facts.area, p.nm * 1e-9) * 1e3,
    group_index: facts.dispersion.groupIndex, beta2_ps2_per_km: facts.dispersion.beta2 * 1e27, beta3_ps3_per_km: facts.dispersion.beta3 * 1e39, D_ps_per_nm_km: facts.dispersion.D * 1e6,
    arrival_spread_ps_per_m: (Math.max(...facts.late) - Math.min(...facts.late)) * 1e12, slow_axis: (1 + now[0]) / 2, ellipticity_deg: Math.asin(Math.max(-1, Math.min(1, now[2]))) / 2 / RIGHT, beat_mm: beat,
  }),
  tell({ V, shares: all, held: caught, passed, splits, facts, chosen, length, now, beat, graded, state }, p) {
    const alone = all.length === 1, longest = (TAU * p.radius * 1e3 * p.aperture) / ONE[graded], name = `LP${sub(p.mode.slice(2))}`, shaped = p.light === "spot", lost = Math.max(0, 1 - passed), spread_ = (Math.max(...facts.late) - Math.min(...facts.late)) * 1e12;
    const most = Math.min(...Array.from({ length: state.length / 3 }, (_, i) => (1 + state[3 * i] * state[0] + state[3 * i + 1] * state[1] + state[3 * i + 2] * state[2]) / 2)), lean = Math.hypot(p.side, p.up), wide = Math.asin(p.aperture) / RIGHT;
    const light = !shaped ? (!chosen ? `${name} doesn't fit into this fibre. Thinner light or a thicker core would let it in.` : `${name} alone keeps its shape all the way. ${percent(chosen.inCore)} of its power is in the core, and the rest travels in the glass beside it.`)
      : lost > 0.03 ? `Dust stops ${percent(lost)} of the beam, and ${percent(caught)} gets into the fibre. ${alone ? "What gets in has its usual shape." : "What gets past it also feeds other patterns."}`
      : p.dirt.includes("g") && caught < 0.97 ? `Grease stops nothing, but it bends the beam, so only ${percent(caught)} gets into the fibre.`
      : lean > wide && caught < 0.5 ? `The beam comes in at ${plain(+lean.toPrecision(2))}°, steeper than the ${plain(+wide.toPrecision(2))}° that this fibre takes in, so most of it leaves through the cladding.`
      : caught < 0.3 ? `The beam hardly fits this fibre. ${percent(1 - caught)} of it is lost into the cladding.`
      : alone ? `Only one pattern fits, so the light comes out in the same shape however it goes in. ${percent(1 - caught)} of this beam doesn't match it and is lost.`
      : graded && splits > 2 ? `The beam splits over ${splits} patterns. In a graded core they come back into step again and again, so the light draws together at each turn.`
      : splits < 2 ? `${all.length} patterns fit, but this beam feeds only one of them.`
      : `The beam splits over ${splits} of ${all.length} patterns. They travel at different speeds, so they fall in and out of step and the light moves about.`;
    const turned = p.plot !== "polarisation" ? null : p.kind === "panda"
      ? (most > 0.9 ? `The rods make the glass differ between its two axes, and light along one of them stays there${p.push ? ", even in a fibre that is pressed" : ""}.` : `The light is split between the two axes. One part runs slower, so the polarisation changes and comes back every ${three(beat)} mm.`)
      : p.push ? "A plain fibre has no direction of its own. Each bend or clamp turns the polarisation, and nobody can say how it comes out." : "Nothing presses on this fibre, so the polarisation stays as it is. Press it at random, under Fibre, as a cable does.";
    return {
      story: turned ?? light,
      figure: shaped ? [percent(caught), "of the light is caught"] : chosen ? [percent(chosen.inCore), "of the power is in the core"] : ["no light", "travels in this pattern"],
      rows: [
        ["V number", three(V)],
        ["Patterns that fit", String(all.length)],
        ["Only one fits beyond", `${Math.round(longest)} nm`],
        ["Stopped by dust", shaped && p.dirt.includes("d") ? percent(lost) : null],
        [`Index of ${name}`, chosen ? chosen.index.toFixed(5) : null],
        ["Width of LP₀₁", V > 1 ? `${three(facts.field * 1e6)} μm` : "wider than the picture"],
        ["Dispersion of LP₀₁", `${three(facts.dispersion.D * 1e6)} ps/(nm km)`],
        ["Arrivals spread over", alone ? null : `${three(spread_)} ps in a metre`],
        ["On the slow axis", p.kind === "panda" ? percent((1 + now[0]) / 2) : null],
        ["Beat length", beat ? `${three(beat)} mm` : null],
        ["Time through this piece", `${three((facts.dispersion.groupIndex * length * 1e-3) / C * 1e12)} ps`],
      ].filter(([, value]) => value !== null),
    };
  },
  explains: {
    "V number": "2π times the core's radius times the aperture, over the wavelength. With the kind of core, it alone decides how many patterns fit.",
    "Patterns that fit": "LP patterns with their start below V. Each with lines through the middle fits in two directions, and every one in two polarisations.",
    "Only one fits beyond": "The cutoff of LP₁₁: with longer waves than this, LP₀₁ is the only one left.",
    "Stopped by dust": "The part of the beam that falls on dust. Grease stops nothing, and what it bends away counts as not caught.",
    "Index of": "How much slower its crests run than light in vacuum. It lies between the indices of the cladding and the core.",
    "Width of": "Mode field diameter by Petermann's second definition, as makers of fibre give it.",
    "Dispersion of": "How many picoseconds later a wavelength one nanometre longer arrives after a kilometre. Below zero it arrives earlier.",
    "Arrivals spread over": "From the first pattern to the last, whether the beam feeds them or not. It limits how fast flashes may follow each other.",
    "On the slow axis": "The part of the light whose field swings along the line through the rods, at the place that the light has reached.",
    "Beat length": "After this distance the light on the slow axis is one whole wave behind that on the fast one, and the polarisation is as it was.",
    "Time through": "For a short pulse in LP₀₁ over the length shown.",
  },
  words: [STORY, "Drag the beam or its edge, the edge of the core, or the wavelength on the plot. Drag the fibre to turn it. Under Dirt you can dab dust or grease on its end."],
  notes: [
    ["How glass holds light", "The core has a slightly higher index than the cladding around it. Light that meets the edge at a small angle is turned back, all of it. As in a metal pipe only waves that fit across the core can go on, but here they reach a little into the cladding, where they fall off without carrying anything away."],
    ["How many patterns fit", "All of it hangs on V = 2πa NA/λ, with a the radius of the core, NA its numerical aperture and λ the wavelength. Below V = 2.405, the first zero of the Bessel function J₀, only LP₀₁ is left. Fibres for long distances are made so. LP₀₁ itself never stops, unlike the first pattern in a metal pipe, but below V of about 1 it hardly holds to the core."],
    ["Getting the light in", "The fibre takes from the beam what looks like its own patterns: the overlap of the two, in size and in phase. So a beam that is too wide, off the middle, tilted or out of focus loses light even with a perfectly clean end. In a single-mode fibre being off by a third of the beam's radius costs about a tenth of the light. A wide core forgives much more."],
    ["Why the light swings", "Each pattern has its own index, between those of the two glasses, so two of them go out of step and come back after λ divided by the difference. What you see is their sum. In a long fibre the patterns also arrive at different times, which smears a signal, and that is the reason to let only one of them in."],
    ["A graded core", "In a fibre with a wide core the straight way down the middle is the shortest. If the glass gets less dense towards the edge, light on the long way round runs faster there and makes up for it. Then all patterns arrive at nearly the same time, and the light draws together again and again, as if the fibre were a row of lenses."],
    ["A fibre that keeps polarisation", "The two rods, one on each side of the core, shrink more than the glass around them when the fibre cools, and pull on it. That makes the glass differ between the line through the rods, its slow axis, and the line across. Light along one axis stays there, since a bend or a clamp is weak against the rods. Light between the two axes does not keep its polarisation: it beats."],
    ["Dirt on the end", "The core of a single-mode fibre is smaller than most grains of dust. Dust stops what falls on it, and light that gets past its edge is bent and fits the fibre less well. Grease is clear, but uneven, so it acts as a bad lens. At high power dirt on an end also burns in, which is not shown here. That is why people look at each end through a microscope and wipe it before they join two."],
    ["What the colours mean", "Brightness is power. With phase on, the hue is the phase against a wave in the cladding glass, and it turns once for each wavelength that the light falls behind it. Against the light itself the picture would be a blur: there are some thousand waves in a millimetre."],
    ["Dispersion", "Glass slows short waves more than long ones, and the pattern reaches further out for long waves. Together they decide how a pulse spreads. Near 1300 nm the two cancel for a fibre like the telecom one. At 1550 nm, where glass is clearest, about 17 ps for each nanometre and kilometre are left."],
    ["How it is worked out", "The patterns are the LP modes: Bessel functions for a plain core and Kummer's function for a graded one, joined to what reaches into the cladding, which gives one equation for each, solved to the last digits. The beam with the dirt in its way is laid on a grid and split over them by its overlap with each. The time that each takes follows from the same patterns, and the dispersion from the wavenumber at seven frequencies with the index of fused silica by Malitson. The polarisation goes through a few hundred thin plates."],
    ["What it was checked against", "SymPy with mpmath and a second program in Rust for the patterns of both kinds of core, the closed form for a Gaussian beam that is off, tilted and out of focus, and the data sheets of a telecom fibre and of a polarisation-maintaining one: their widths and the cutoff. Lean proves the identities that the formulas rest on."],
    ["What is left out", "The two glasses are taken as nearly alike, which changes the index by less than 0.0001 in a single-mode fibre. Nothing is lost to absorption or to bends, and about 4% that the bare end reflects is left out. The light that the fibre doesn't catch is not drawn: really it leaves through the cladding over the first millimetres. Outside the core the glass is taken as endless for the light. The size of the rods is typical, and makers differ. Their pull is given by its beat length of 4 mm at 1550 nm, and it is taken to change nothing else. The glass that makes a core denser also shifts its dispersion a little, so a real telecom fibre has its zero between 1304 and 1324 nm, and not at 1298."],
  ],
});
/** How far out dirt is strewn, in μm: as far as the picture of the end goes. */
const reachOf = ({ radius, scope }) => (scope === "whole" ? 0.55 * GLASS : 1.5 * radius);

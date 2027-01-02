// A short pulse in a glass fibre: how dispersion spreads it, how its own power widens its colours, and how the two can cancel.
// The pulse is js/nlse.js, and the fibre that it runs in js/fibre.js, the one of the lab beside this.
import { dispersion, fibre, first, kerr, spot } from "../../js/fibre.js";
import { createKernels } from "../../js/kernels.js";
import { propagate } from "../../js/nlse.js";
import { css } from "../kit/colour.js";
import { make } from "../kit/controls.js";
import { STORY, choice, chosen, define, range, several } from "../kit/define.js";
import { disc, pixels, polyline } from "../kit/draw.js";
import { canvas } from "../kit/pictures.js";
import { dot, mesh, tint } from "../parts/field.js";
import { axes, plain, three, within, words } from "../parts/plot.js";

const TAU = 2 * Math.PI, C = 299792458;
const WIDE = { sech: 2 * Math.acosh(Math.SQRT2), gauss: 2 * Math.sqrt(Math.LN2) }; // full width at half maximum against T₀
const STATIONS = 240; // places along the fibre that are kept
const [LEAST, MOST] = [512, 8192]; // samples in time

// The same steps in Rust with SIMD, for a page that can load them. Without them, and in Node, they are done in JavaScript.
let kernels = null;
if (typeof document !== "undefined" && typeof fetch === "function") {
  fetch(new URL("../../js/fields-simd.wasm", import.meta.url)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.statusText)))).then((bytes) => { kernels = createKernels(bytes); }).catch(() => { /* JavaScript it is */ });
}

/** What the fibre does to a pulse at this wavelength, in SI. */
export function glass({ radius, aperture, nm }) {
  const its = { radius: radius * 1e-6, aperture, wavelength: nm * 1e-9 }, f = fibre(its), lp = first(f.V), { area } = spot(lp, f);
  return { ...dispersion(its), gamma: kerr(area, its.wavelength), V: f.V, carrier: (TAU * C) / its.wavelength };
}
/** Peak power in W at which a sech pulse of this width is a soliton of order 1, or null where there is none. */
export const solitonPower = (params) => { const { beta2, gamma } = glass(params); return beta2 < 0 ? -beta2 / (gamma * ((params.fwhm * 1e-12) / WIDE.sech) ** 2) : null; };

/** The grid and the steps for a length of fibre. `over` is above 1 where they would have to be finer than the lab can do. */
function plan({ on, T, power, chirp, sech, beta2, beta3, gamma, loss, fine }, length) {
  const far = loss ? (1 - Math.exp(-loss * length)) / loss : length;
  const order = beta2 && gamma ? Math.sqrt((gamma * power * T * T) / Math.abs(beta2)) : 0;
  // How wide the band can get, in rad/s, by rules of thumb. It sets the grid, and `edge` and `high` below say whether it was enough.
  const turn = gamma * power * far, bound = beta2 ? (beta2 < 0 ? 4.6 * Math.max(0.1, order - 0.6) : 1.7 * order) / T : Infinity;
  const own = Math.sqrt(1 + chirp * chirp) / T, made = Math.min((0.9 * turn) / T, bound);
  let band = (sech ? 5.5 : 4.2) * own + 1.7 * made, late = 2.4 * own + (beta2 < 0 && order > 1.5 ? 0.7 : 1.25) * made;
  if (on.has("raman") && gamma) {
    const narrow = T / Math.max(1, 2 * order - 1), slide = beta2 < 0 && order > 0.6 ? Math.min(((8 * Math.abs(beta2) * 3e-15) / (15 * narrow ** 4)) * length, TAU * 45e12) : 0;
    band += 1.2 * slide;
    late = (beta2 < 0 && order > 0.6 && order < 1.5 ? 0.7 * own : late) + slide / 2; // what a soliton sheds is too weak to matter further out
    if (turn > 8) band = Math.max(band, TAU * 20e12);
  }
  if (beta3 && beta2 < 0 && order > 1.4) band = Math.max(band, Math.min((4.2 * Math.abs(beta2)) / beta3, (16 * order) / T)); // light that a short soliton sheds
  const reach = (sech ? 9 : 4.5) * T + length * (Math.abs(beta2) * late + (Math.abs(beta3) * late * late) / 2);
  const more = fine > 1 ? 2 : 1, wanted = (2 * reach * 1.35 * band) / Math.PI, n = more * Math.min(MOST, Math.max(LEAST, 2 ** Math.ceil(Math.log2(wanted))));
  const dt = Math.max(Math.PI / (1.35 * band), (2 * reach * more) / n); // too few samples for both would rather lose the edge of the band
  // Steps short enough for the Kerr turn, and for the dispersion at the edge of the band to stay below half a turn, or the steps themselves would make new lines.
  const taller = order > 1.2 && beta2 < 0 ? Math.min(order * order, 2 * order) : 1, brink = 0.75 * band;
  const need = gamma ? fine * Math.max(turn * taller * 12, (on.has("raman") ? 8 : 3) * length * Math.abs(beta2) * (own + made) ** 2, (length * (Math.abs(beta2) * brink ** 2 + (Math.abs(beta3) * brink ** 3) / 3)) / 6, 1) : 1;
  const most = fine > 1 ? Infinity : on.has("steep") && gamma ? 1.6e6 : on.has("raman") && gamma ? 2.4e6 : 3.2e6, steps = Math.min(Math.ceil(need / STATIONS), Math.max(1, Math.floor(most / (n * STATIONS))));
  return { n, dt, steps, order, over: fine > 1 ? 0 : Math.max(wanted / MOST, need / STATIONS / steps / 1.5) };
}

export class Pulse {
  t = 0;
  /** `fine` makes the steps that many times shorter than usual and the grid twice as large, for the tests. */
  constructor(params, fine = 1) { this.fine = fine; this.set(params); }
  set(params) {
    const key = JSON.stringify([params.shape, params.fwhm, params.power, params.chirp, params.nm, params.radius, params.aperture, params.long, params.effects, params.loss, Boolean(kernels)]);
    this.params = params;
    if (key !== this.key) this.run(params, key);
    this.scales();
    this.t = Math.min(this.t, this.end);
    return true;
  }
  run(params, key) {
    const on = new Set(chosen(params.effects)), its = glass(params), T = (params.fwhm * 1e-12) / WIDE[params.shape], { power, chirp } = params;
    const beta2 = on.has("dispersion") ? its.beta2 : 0, beta3 = on.has("third") ? its.beta3 : 0, gamma = on.has("kerr") ? its.gamma : 0;
    const loss = on.has("loss") ? (params.loss * Math.LN10) / 10 / 1e3 : 0, acts = { on, T, power, chirp, sech: params.shape === "sech", beta2, beta3, gamma, loss, fine: this.fine };
    // As far as asked, or as far as can be followed finely.
    let length = params.long, it = plan(acts, length);
    while (it.over > 1) it = plan(acts, length *= Math.max(0.3, Math.min(0.93, it.over ** -0.5)));
    const { n, dt, steps, order } = it;
    const options = {
      dt, steps, length: length / STATIONS, beta: [beta2, beta3], gamma, loss,
      ...(gamma && on.has("raman") && { raman: { fraction: 0.18 } }), ...(gamma && on.has("steep") && { shockTime: 1 / its.carrier }),
      ...(kernels && { splitStep: kernels.splitStep, generalisedStep: kernels.generalisedStep }),
    };
    const unit = (n * dt) ** 2 / TAU, size = Math.sqrt(power), re = new Float64Array(n), im = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const s = ((i - n / 2) * dt) / T, a = size * (params.shape === "sech" ? 1 / Math.cosh(s) : Math.exp((-s * s) / 2)), turn = (-chirp * s * s) / 2;
      re[i] = a * Math.cos(turn);
      im[i] = a * Math.sin(turn);
    }
    const all = [];
    let now = { re, im }, edge = 0, high = 0, energy = 0;
    for (let k = 0; k <= STATIONS; k++) {
      now = propagate(now, k ? options : { dt, length: 0, steps: 1, gamma: 0 });
      const sample = now.samples.at(-1), { power } = now.spectrum, band = new Float32Array(n);
      // From the lowest frequency to the highest, in J for each rad/s. The solver's bins run the other way.
      for (let i = 0; i < n; i++) band[i] = power[(n / 2 - i + n) % n] * unit;
      if (!k) energy = sample.energy;
      edge = Math.max(edge, sample.edgeFraction);
      let outer = 0;
      for (let i = 0; i < n / 16; i++) outer += power[n / 2 - i] + power[n / 2 - 1 + i + 1];
      high = Math.max(high, outer / (sample.meanPower || 1));
      all.push({ re: Float32Array.from(now.re), im: Float32Array.from(now.im), band, peak: sample.peakPower, energy: sample.energy, bright: band.reduce((a, b) => Math.max(a, b), 0) });
    }
    Object.assign(this, { key, its, T, length, n, dt, all, order, beta2, gamma, energy, end: length, step: TAU / (n * dt), edge, high, rough: edge > 1e-3 || high > 1e-4 });
  }
  /** What the axes reach to, for the whole way at once, so that they stand still while it runs. */
  scales() {
    const { n, dt, all, step, params } = this, least = params.fwhm * 1.9e-12, round = (v) => 1.2 ** Math.ceil(Math.log(v) / Math.log(1.2) - 1e-9);
    let [early, late, low, top] = [0, 0, 0, 0];
    const floor = params.scale === "dB" ? 1e-3 : 8e-3;
    for (const { re, im, peak, band, bright } of all) {
      for (let i = 0; i < n; i++) {
        if (re[i] * re[i] + im[i] * im[i] > floor * peak) { early = Math.min(early, i - n / 2); late = Math.max(late, i - n / 2); }
        if (band[i] > floor * bright) { low = Math.min(low, i - n / 2); top = Math.max(top, i - n / 2); }
      }
    }
    this.view = {
      time: [-round(Math.max(least, -early * dt * 1.15)), round(Math.max(least, late * dt * 1.15))], shift: [-round(Math.max(-low, 2) * step * 1.15), round(Math.max(top, 2) * step * 1.15)],
      power: Math.max(...all.map(({ peak }) => peak)), bright: Math.max(...all.map(({ bright }) => bright)),
    };
    // One tint for a shift of this size, by the root mean square width of the widest spectrum.
    this.hue = 1.6 * Math.max(...all.map(({ band }) => { let [a, b, c] = [0, 0, 0]; band.forEach((v, i) => { const w = (i - n / 2) * step; a += v; b += v * w; c += v * w * w; }); return Math.sqrt(Math.max(0, c / a - (b / a) ** 2)); }));
  }
  advance(by) { this.seek(this.t + by); }
  seek(t) { this.t = Math.min(this.end, Math.max(0, t)); }
  /** Power and the shift of the frequency against time, and the spectrum, between the two nearest stations. */
  get now() {
    const { n, dt, all } = this, at = (this.t / this.end) * STATIONS, i = Math.min(STATIONS - 1, Math.floor(at)), f = at - i, [a, b] = [all[i], all[i + 1]];
    const power = new Float32Array(n), band = new Float32Array(n), shift = new Float32Array(n), its = f < 0.5 ? a : b;
    for (let k = 0; k < n; k++) {
      power[k] = (a.re[k] ** 2 + a.im[k] ** 2) * (1 - f) + (b.re[k] ** 2 + b.im[k] ** 2) * f;
      band[k] = a.band[k] * (1 - f) + b.band[k] * f;
      shift[k] = slope(its, k, n, dt);
    }
    return { power, band, shift };
  }
  frame() {
    const { t, now, all, n, dt, step, view, hue, order, its, beta2, gamma, T, energy, rough, key, params, length } = this, { power, band } = now, here = Math.round((t / this.end) * STATIONS);
    return {
      t, end: this.end, now, all, n, dt, step, view, hue, order, its, rough, key, length, first: all[0], energy, left: all[here].energy / energy,
      peak: power.reduce((a, b) => Math.max(a, b), 0), width: wide(power) * dt, band: (wide(band) * step) / TAU, start: wide(all[0].band) * step / TAU,
      spreads: beta2 ? (T * T) / Math.abs(beta2) : null, turns: gamma ? 1 / (gamma * params.power) : null,
    };
  }
}
/** Shift of the frequency at one sample, −dφ/dt, in rad/s. */
function slope({ re, im }, k, n, dt) {
  const [a, b] = [Math.max(0, k - 1), Math.min(n - 1, k + 1)];
  return -Math.atan2(im[b] * re[a] - re[b] * im[a], re[b] * re[a] + im[b] * im[a]) / ((b - a) * dt);
}
/** Samples between the outermost places at half the highest. */
function wide(list) {
  let most = 0;
  for (const v of list) most = Math.max(most, v);
  const half = most / 2, n = list.length;
  let [a, b] = [0, n - 1];
  while (a < n - 1 && list[a] < half) a++;
  while (b > 0 && list[b] < half) b--;
  const before = a ? (half - list[a - 1]) / (list[a] - list[a - 1]) : 0, after = b < n - 1 ? (list[b] - half) / (list[b] - list[b + 1]) : 0;
  return b - a + (a ? 1 - before : 0) + after;
}

// --- the picture --------------------------------------------------------------------------------------------------------------
const scale = (units) => (most) => units.find(([size]) => most >= size * 0.999) ?? units.at(-1);
const seconds = scale([[1e-9, "ns"], [1e-12, "ps"], [1e-15, "fs"]]), metres = scale([[1e3, "km"], [1, "m"], [1e-3, "mm"]]);
const watts = scale([[1e3, "kW"], [1, "W"], [1e-3, "mW"], [1e-6, "μW"]]), hertz = scale([[1e12, "THz"], [1e9, "GHz"], [1e6, "MHz"]]), joules = scale([[1e-6, "μJ"], [1e-9, "nJ"], [1e-12, "pJ"], [1e-15, "fJ"]]);
const say = (v, unit) => { const [size, name] = unit(Math.abs(v)); return `${three(v / size)} ${name}`; };

/** Where its four parts stand: a map of the whole way over the pulse as it is now, in time on the left and in frequency on the right. */
export function places({ w, h, room = 0 }) {
  const foot = h - room - (room ? 8 : 4), small = w < 620, left = small ? 40 : 62, gap = small ? 34 : 66, side = (w - left - gap - (small ? 10 : 24)) / 2;
  const top = 40, tall = Math.round((foot - top - 84) * 0.55), low = top + tall + 44, under = Math.max(60, foot - low - 36);
  return { small, maps: [[left, top, side, tall], [left + side + gap, top, side, tall]], plots: [[left, low, side, under], [left + side + gap, low, side, under]] };
}
const DECIBELS = 35; // from the brightest to the darkest that the scale of decibels shows
const level = (v, most, log) => (log ? Math.max(0, 1 + (10 * Math.log10(Math.max(v / most, 1e-12))) / DECIBELS) : Math.min(1, v / most));

const strength = ({ re, im, band }, i, which) => (which ? band[i] : re[i] * re[i] + im[i] * im[i]);
/** The whole way as pixels: time or frequency across, and the distance down. */
function over(data, [columns, rows], { all, n, dt, step, view, hue }, which, log, coloured) {
  const [from, to] = which ? view.shift : view.time, unit = which ? step : dt, wideOne = (to - from) / columns / unit;
  for (let j = 0; j < rows; j++) {
    const place = (j / (rows - 1)) * STATIONS, before = Math.min(STATIONS - 1, Math.floor(place)), past = place - before, [one, two] = [all[before], all[before + 1]], it = past < 0.5 ? one : two;
    const strong = (s) => strength(one, s, which) * (1 - past) + strength(two, s, which) * past;
    for (let i = 0; i < columns; i++) {
      const at = n / 2 + (from + ((to - from) * (i + 0.5)) / columns) / unit, low = Math.floor(at), part = at - low;
      let v = 0, k = Math.round(at);
      if (wideOne < 1) v = low < 0 || low > n - 2 ? 0 : strong(low) * (1 - part) + strong(low + 1) * part;
      else for (let s = Math.max(0, Math.round(at - wideOne / 2)), last = Math.min(n, Math.round(at + wideOne / 2) + 1); s < last; s++) { const u = strong(s); if (u > v) { v = u; k = s; } }
      dot(data, j * columns + i, level(v, which ? view.bright : view.power, log) ** (log ? 1.25 : 0.8), coloured ? Math.max(-1, Math.min(1, (which ? (k - n / 2) * step : slope(it, k, n, dt)) / hue)) : null);
    }
  }
}

function way(c, state, box, which, small) {
  const { frame, params, theme, keep } = state;
  const [x, y, w, h] = box, { key, t, end, length } = frame, log = params.scale === "dB", coloured = params.colour === "tint";
  const size = mesh(state, w, h, 6);
  pixels(c, { width: size[0], height: size[1], at: box, keep: (keep[which ? "right" : "left"] ??= {}), key: `${key}${params.scale}${params.colour}`, fill: (data) => over(data, size, frame, which, log, coloured) });
  const line = y + (h * t) / end;
  c.fillStyle = "#000000";
  c.globalAlpha = 0.62;
  c.fillRect(x, line, w, y + h - line);
  c.globalAlpha = 1;
  polyline(c, [[x, line], [x + w, line]], "#ffffff", 1.5);
  words(c, which ? (small ? "Its spectrum" : "Its spectrum along the way") : small ? "The pulse" : "The pulse along the way", x, y - 12, theme.ink, { size: small ? 11 : 12 });
  if (which) return;
  const [far, unit] = metres(length);
  words(c, "0", x - 7, y + 9, theme.soft, { align: "right" });
  words(c, plain(+(length / far).toPrecision(3)), x - 7, y + h - 12, theme.soft, { align: "right" });
  words(c, unit, x - 7, y + h + 1, theme.soft, { align: "right" });
  if (line > y + 22 && line < y + h - 30) words(c, three(t / far), x - 7, line + 4, theme.ink, { align: "right" });
}

/** Power against time, or energy against frequency, as it is now, with what went in dashed. */
function profile(c, { frame, params, theme, keep, hands }, box, which, small) {
  const { now, n, dt, step, view, hue, first: input, its } = frame, log = params.scale === "dB", coloured = params.colour === "tint";
  const [from, to] = which ? view.shift.map((v) => v / TAU) : view.time, unit = which ? step / TAU : dt, [size, name] = (which ? hertz : seconds)(Math.max(-from, to) * 0.5), most = which ? view.bright : view.power;
  const [strong, watt] = watts(view.power), middle = (its.carrier / TAU / 1e12).toFixed(1);
  const { X, Y, inside, up, across } = axes(c, theme, box, {
    across: { from: from / size, to: to / size, name: which ? (small ? `${name} off ${middle} THz` : `${name} from ${middle} THz, bluer to the right`) : small ? name : `${name}, the front on the left` },
    up: log ? { from: -DECIBELS, to: 0, name: which ? "energy, dB" : "power, dB", marks: [-30, -20, -10, 0] } : which ? { from: 0, to: 1.06, name: small ? "" : "energy for each frequency, against the most", marks: [0, 0.5, 1] } : { from: 0, to: (1.06 * most) / strong, name: watt },
  });
  const high = (v) => (log ? Y(Math.max(-DECIBELS, 10 * Math.log10(Math.max(v / most, 1e-12)))) : which ? Y(v / most) : Y(v / strong));
  const [low, top] = [Math.max(0, Math.floor(n / 2 + from / unit) - 1), Math.min(n - 1, Math.ceil(n / 2 + to / unit) + 1)], at = (i) => X(((i - n / 2) * unit) / size);
  const between = (at(1) - at(0)) / 2.5; // more points than samples where those stand far apart, along a smooth curve
  const curve = (value) => {
    if (between > 1) {
      const all = [], parts = Math.ceil(between), v = (i) => value(Math.min(n - 1, Math.max(0, i)));
      for (let i = low; i < top; i++) for (let k = 0; k < parts; k++) {
        const s = k / parts, [a, b, c, d] = [v(i - 1), v(i), v(i + 1), v(i + 2)];
        all.push([at(i + s), high(Math.max(0, b + (s * (c - a + s * (2 * a - 5 * b + 4 * c - d + s * (3 * (b - c) + d - a)))) / 2))]);
      }
      return all;
    }
    const all = [], skip = Math.max(1, Math.floor((top - low) / 700)); for (let i = low; i <= top; i += skip) { let v = value(i); for (let k = 1; k < skip && i + k <= top; k++) v = Math.max(v, value(i + k)); all.push([at(i), high(v)]); } return all; };
  const live = which ? now.band : now.power, base = box[1] + box[3];
  inside(() => {
    const line = curve((i) => live[i]);
    if (coloured) {
      const parts = Math.min(160, line.length - 1);
      for (let p = 0; p < parts; p++) {
        const a = Math.floor((p * (line.length - 1)) / parts), b = Math.floor(((p + 1) * (line.length - 1)) / parts);
        if (b <= a) continue;
        const i = Math.round(n / 2 + (((line[a][0] + line[b][0]) / 2 - X(0)) * (to - from)) / size / (X(1) - X(0)) / ((to - from) / size) * size / unit);
        const s = which ? (i - n / 2) * step : now.shift[Math.min(n - 1, Math.max(0, i))];
        c.beginPath();
        c.moveTo(line[a][0], base);
        for (let k = a; k <= b; k++) c.lineTo(...line[k]);
        c.lineTo(line[b][0] + 0.8, base);
        c.closePath();
        c.fillStyle = css(tint(Math.max(-1, Math.min(1, s / hue))), theme.light ? 0.8 : 0.75);
        c.fill();
      }
    }
    polyline(c, curve((i) => (which ? input.band[i] : input.re[i] ** 2 + input.im[i] ** 2)), theme.soft, 1.3, [5, 4]);
    polyline(c, line, theme.strong, 2);
  });
  if (which) return;
  const edge = [X((params.fwhm * 0.5e-12) / size), high(params.power / 2)], peak = [X(0), high(params.power)];
  Object.assign(keep, { edge, peak, rise: (y) => (log ? (most * 10 ** (up(y) / 10)) : up(y) * strong), broad: (x) => Math.abs(across(x)) * size * 2e12 });
  if (hands) for (const [[u, v], name] of [[edge, "fwhm"], [peak, "power"]]) disc(c, u, v, keep.held === name ? 7 : 5, theme.apart[1], theme.paper, 1.5);
}

export function draw(c, state) {
  const { small, maps, plots } = places(state);
  for (const which of [0, 1]) { way(c, state, maps[which], which, small); profile(c, state, plots[which], which, small); }
  if (state.params.colour === "tint" && !small) words(c, maps[1][2] > 390 ? "red: lower frequency, blue: higher" : "red lower, blue higher", maps[1][0] + maps[1][2], maps[1][1] - 12, state.theme.soft, { align: "right" });
}

const hand = {
  cursor: "default",
  scroll: "free",
  /** Takes hold of the width or the height of the pulse that goes in, or of the distance. */
  down(p, state, view) {
    const { keep, params } = state, near = p.touch ? 26 : 15, at = (q) => q && Math.hypot(p.x - q[0], p.y - q[1]) < near;
    keep.held = at(keep.edge) ? "fwhm" : at(keep.peak) ? "power" : places(state).maps.some((box) => within(p, box, 4)) ? "time" : null;
    if (!keep.held) return false;
    // The axes follow what is set, so a drag goes by the axes that it began on.
    keep.from = { x: p.x, y: p.y, params, rise: keep.rise, broad: keep.broad, edge: keep.edge, peak: keep.peak };
    return keep.held === "time" ? hand.move(p, state, view) : undefined;
  },
  move(p, state, view) {
    const { keep } = state, { from, held } = keep, { min, max } = view.demo.params[held] ?? {}, to = (v) => view.set({ [held]: +Math.min(Math.max(v, min), max).toPrecision(3) });
    if (held === "fwhm") to(from.broad(from.edge[0] + p.x - from.x));
    else if (held === "power") to(from.rise(from.peak[1] + p.y - from.y));
    else if (held === "time") { const [[, y, , h]] = places(state).maps; view.pause(); view.seek(((p.y - y) / h) * state.frame.end); }
  },
  up(p, { keep }) { keep.held = null; },
  cancel(p, { keep }) { keep.held = null; },
};

const line = { shape: "sech", fwhm: 1, power: 51.1, chirp: 0, nm: 1550, radius: 4.1, aperture: 0.12, long: 120, effects: "dispersion+kerr", loss: 0.2, scale: "linear", colour: "power" };

export default define({
  name: "pulse",
  title: "Pulse in a fibre",
  line: "Send a short flash of light down a glass fibre. It spreads, unless its own power holds it together.",
  backends: ["js"],
  shape: "desk",
  params: {
    fwhm: range("Length of the pulse", [0.03, 50, 0.001], line.fwhm, { exact: true, log: true, unit: "ps", help: "Full width at half of its highest power. Drag the orange dot at its side. A shorter pulse holds more colours and spreads sooner." }),
    power: range("Peak power", [0.001, 1e5, 0.001], 150, { exact: true, log: true, unit: "W", help: "At the top of the pulse that goes in. Drag the orange dot on its top. More power turns the phase more where the light is strong." }),
    long: range("Length of fibre", [0.01, 1e5, 0.01], line.long, { exact: true, log: true, unit: "m", help: "How far the pulse runs while you watch. 1000 m is a kilometre." }),
    effects: several("What acts on it", [["dispersion", "Dispersion"], ["kerr", "Kerr effect"], ["third", "Third-order dispersion"], ["loss", "Loss"], ["raman", "Raman"], ["steep", "Self-steepening"]], line.effects, { help: "Dispersion: colours run at different speeds. Kerr: glass is a little denser where light is strong. The other four are small for long pulses and matter for short ones, or far along." }),
    nm: range("Wavelength", [1000, 1800, 1], line.nm, { exact: true, unit: "nm", help: "In this fibre, light longer than about 1298 nm has the kind of dispersion that the Kerr effect can cancel." }),
    shape: choice("Shape", [["sech", "Soliton (sech²)"], ["gauss", "Gaussian"]], line.shape, { help: "The shape of its power against time. A soliton has the first. A Gaussian is close to what many lasers give." }),
    colour: choice("Colour", [["power", "Power"], ["tint", "Redder or bluer"]], line.colour, { look: true, help: "With the second, each part of the pulse is tinted by how far its frequency is from that of the middle." }),
    scale: choice("Scale", [["linear", "Linear"], ["dB", "Decibels"]], line.scale, { look: true, help: "Decibels show what is a thousand times weaker as well. Each step of 10 is a factor of ten." }),
    chirp: range("Chirp", [-6, 6, 0.1], 0, { advanced: true, note: "Above 0 the front is redder than the back when it goes in.", help: "How the frequency already changes along the pulse that goes in." }),
    radius: range("Radius of the core", [2, 6, 0.05], line.radius, { advanced: true, exact: true, unit: "μm", note: "As in the lab Optical fibre. All of the light is taken to be in LP₀₁.", help: "A narrower core holds the light closer, so the Kerr effect is stronger." }),
    aperture: range("Numerical aperture", [0.08, 0.22, 0.001], line.aperture, { advanced: true, exact: true, help: "How much denser the glass of the core is, as in the lab Optical fibre." }),
    loss: range("Loss", [0.1, 5, 0.01], line.loss, { advanced: true, exact: true, unit: "dB/km", when: (p) => chosen(p.effects).includes("loss"), help: "Good fibre loses 0.2 dB in a kilometre at 1550 nm, which halves the power every 15 km." }),
  },
  presets: {
    "A pulse that breathes": { ...line, power: 204, long: 70 },
    "Soliton": line,
    "Dispersion alone": { ...line, effects: "dispersion", long: 60, colour: "tint" },
    "Kerr effect alone": { ...line, effects: "kerr", power: 300, long: 30, shape: "gauss", colour: "tint" },
    "Both, before 1298 nm": { ...line, nm: 1064, power: 300, long: 30, colour: "tint" },
    "Three solitons in one": { ...line, power: 460, long: 47 },
    "It breaks up": { ...line, fwhm: 0.1, power: 4.6e4, long: 0.15, effects: "dispersion+kerr+third+raman+steep", scale: "dB" },
    "Raman slides it redder": { ...line, fwhm: 0.1, power: 5107, long: 5, effects: "dispersion+kerr+raman" },
    "20 ps over 50 km": { ...line, fwhm: 20, power: 0.1277, long: 5e4, effects: "dispersion+kerr+loss" },
  },
  clock: { unit: "m", along: true, step: 0.05, pace: (p, sim) => sim.end / 11, rest: 1 },
  still: 0.42,
  hint: "Drag the orange dots to make the pulse longer, shorter or stronger.",
  simulate: (params) => new Pulse(params),
  pictures: {
    stage: canvas(draw, { words: true, hand, label: "Two maps with the distance going down, one of the pulse in time and one of its spectrum, and under each the pulse as it is now with what went in dashed. Drag the dots on the pulse to change it, or drag down a map to go to another distance." }),
  },
  /** Buttons that set the power for a soliton of a whole order, with everything else as it is. */
  tools(view, controls) {
    const row = make("div", "orders", controls);
    controls.querySelector('[data-param="power"]')?.closest(".slide")?.after(row);
    const say = make("span", "", row);
    say.textContent = "Make it a soliton:";
    const all = [1, 2, 3].map((order) => {
      const button = make("button", "", row);
      Object.assign(button, { type: "button", textContent: `N = ${order}`, title: `Sets the peak power for a soliton of order ${order}` });
      button.addEventListener("click", () => { const P = solitonPower(view.params) * order * order, { min, max } = view.demo.params.power; view.set({ shape: "sech", chirp: 0, power: +Math.min(max, Math.max(min, P)).toPrecision(4) }); });
      return button;
    });
    let kept = null;
    const show = () => {
      if (kept === view.params) return;
      kept = view.params;
      const P = solitonPower(kept), { min, max } = view.demo.params.power;
      all.forEach((button, i) => { const it = P && P * (i + 1) ** 2; button.disabled = !(it >= min && it <= max); });
      say.textContent = P ? "Make it a soliton:" : "No soliton at this wavelength:";
    };
    view.on("frame", show);
    show();
  },
  readings: ({ t, length, order, its, peak, width, band, left, energy, spreads, turns, n, rough }) => ({
    distance_m: t, length_m: length, order, peak_W: peak, width_ps: width * 1e12, spectrum_THz: band / 1e12, energy_pJ: energy * left * 1e12, energy_left: left,
    dispersion_length_m: spreads, nonlinear_length_m: turns, beta2_ps2_per_km: its.beta2 * 1e27, beta3_ps3_per_km: its.beta3 * 1e39, gamma_per_W_km: its.gamma * 1e3, samples: n, rough: Number(rough),
  }),
  tell({ order, its, peak, width, band, start, left, energy, spreads, turns, rough, length }, p) {
    const on = chosen(p.effects), has = (name) => on.includes(name), more = ["third", "raman", "steep"].filter(has), [disperses, turning] = [has("dispersion"), has("kerr")];
    const against = its.beta2 < 0, one = p.shape === "sech" && Math.abs(p.chirp) < 0.05 && Math.abs(order - 1) < 0.04;
    const whole = Math.abs(order - Math.round(order)) < 0.03 && p.shape === "sech" && Math.abs(p.chirp) < 0.05 && !has("loss");
    const cut = length < p.long * 0.999 ? ` Only the first ${say(length, metres)} are shown: beyond that it takes finer steps than this lab has.` : "";
    const story = (rough ? "This gets wider than the lab can follow finely, so take the picture as a sketch. A shorter fibre helps."
      : !disperses && !turning ? (more.includes("third") ? "Third-order dispersion alone puts ripples on one side of the pulse." : has("loss") ? "With loss alone the pulse keeps its shape and fades." : "Nothing acts on the pulse, so it stays as it is.")
      : !turning ? `The pulse spreads and its spectrum stays the same. ${against ? "Bluer" : "Redder"} light runs ahead here.`
      : !disperses ? "The pulse keeps its shape and its spectrum widens. Its own power makes the front redder and the back bluer."
      : !against ? "Here redder light runs ahead, and the Kerr effect makes the front redder still. So the pulse spreads faster than by dispersion alone."
      : one && !more.length && !has("loss") ? "A soliton. Dispersion would spread the pulse and the Kerr effect holds it together, and the two cancel exactly."
      : order < 0.5 ? "The pulse is too weak to hold itself together, so it spreads."
      : more.includes("raman") && order > 0.5 && order < 1.5 ? "The soliton gives some of its energy to vibrations of the glass. It gets redder, and since redder light is slower here, it falls behind."
      : more.length && order > 1.5 ? "The pulse narrows, and then the small effects break it into solitons of different strength, each with its own colour and speed."
      : has("loss") && one ? "Loss weakens the soliton, so it grows longer to stay in balance, until it is too weak for that."
      : order > 1.5 ? `The Kerr effect is stronger at first, so the pulse narrows. ${whole ? `Then it splits, and after ${say((Math.PI / 2) * spreads, metres)} it is back as it was.` : "Then it splits and draws together, again and again."}`
      : "The pulse settles towards a soliton and sheds the rest as weak light that spreads.") + cut;
    return {
      story,
      figure: [say(width, seconds), "long at half height now"],
      rows: [
        ["Peak power now", say(peak, watts)],
        ["Width of its spectrum", `${say(band, hertz)}, ${three(band / start)}× the start`],
        ["Soliton order N", order && against ? three(order) : null],
        ["Dispersion acts within", spreads ? say(spreads, metres) : null],
        ["The Kerr effect acts within", turns ? say(turns, metres) : null],
        ["Energy", `${say(energy * left, joules)}${left < 0.9995 ? `, ${(100 * left).toFixed(left < 0.1 ? 1 : 0)}% of the start` : ""}`],
        ["β₂ of this fibre", `${three(its.beta2 * 1e27)} ps²/km`],
        ["γ of this fibre", `${three(its.gamma * 1e3)} /(W km)`],
      ],
    };
  },
  explains: {
    "Peak power": "The highest power anywhere in the pulse at this distance.",
    "Width of": "Between the outermost frequencies at half of the highest, and how much wider that is than what went in.",
    "Soliton order": "N² is how many times stronger the Kerr effect is than dispersion at the start. At N = 1 they cancel.",
    "Dispersion acts": "The dispersion length, T₀²/|β₂|: about where a pulse without the Kerr effect has grown by 40%.",
    "The Kerr effect": "The nonlinear length, 1/(γP): where the light at the peak is ahead of weak light by one radian.",
    "Energy": "All the power added up over time.",
    "β₂": "How strongly the glass and the core together spread a pulse at this wavelength. Below 0, bluer light is faster.",
    "γ": "How many radians the phase turns for each watt and kilometre.",
  },
  words: [STORY, "Drag the dots on the pulse that goes in. Drag down either map to go to another distance. The time on the axes runs along with the pulse."],
  notes: [
    ["Why a pulse spreads", "A short pulse is made of many colours, and in glass each has its own speed. So the pulse grows longer while its spectrum stays as it was. β₂ measures it. Above about 1298 nm in this fibre β₂ is below 0, and bluer light comes first. At shorter waves redder light does."],
    ["What its own power does", "Strong light makes the glass a little denser. This is the Kerr effect. The top of the pulse is held up more than its sides, which stretches the waves at the front and squeezes them at the back. The front turns redder and the back bluer, so the spectrum widens while the shape stays."],
    ["How the two cancel", "Where bluer light is faster, the blue that the Kerr effect makes at the back catches up, and the red at the front falls back. At one power for each length the two cancel all the time, and the pulse is a soliton. With N times the field it narrows first, and for a whole N it comes back after π/2 dispersion lengths."],
    ["The smaller effects", "Third-order dispersion skews a very short pulse. The Raman effect passes energy from the blue side to the red through vibrations of the glass, so a short soliton grows redder on the way. Self-steepening makes the strong top lag and the back steep. Together they break a strong pulse up, which is how white light is made from a laser in a fibre. All of them are off at first."],
    ["The colours", "Brightness is power in the left map and energy in the right one. With “Redder or bluer” the tint is the frequency at that moment against the middle one, −dφ/dt. It is not the colour that an eye would see: this light is infrared."],
    ["How it is worked out", "The envelope of the pulse obeys the generalised nonlinear Schrödinger equation, solved by split steps: dispersion exactly in frequency, the Kerr effect exactly in time, in turns. β₂, β₃ and γ come from the fibre's own pattern LP₀₁, the same as in the lab Optical fibre. On a page that can load it the steps run in Rust with SIMD, otherwise in JavaScript, to the same digits."],
    ["What it was checked against", "The exact spreading of a Gaussian pulse, the widened spectrum of the Kerr effect alone, the soliton, the return of the pulse with N = 2, the energy, and a run with four times finer steps. The solver has tests of its own, and the Rust is held against the JavaScript. Lean proves the balance of the soliton."],
    ["What is left out", "Polarisation, noise, other patterns than LP₀₁, and everything that changes across the band beyond β₃. An envelope only makes sense while its spectrum is much narrower than the carrier's frequency, so take the widest ones as a sketch. n₂ of the glass is known to about a tenth, and γ with it."],
  ],
});

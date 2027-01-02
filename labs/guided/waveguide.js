// A rectangular metal guide: which waves it lets through, and how fast. The fields and velocities are js/modes.js, the burst is js/burst.js.
import { burst, guided } from "../../js/burst.js";
import { waveguideMode } from "../../js/modes.js";
import { STORY, choice, define, range } from "../kit/define.js";
import { disc, pixels, polyline } from "../kit/draw.js";
import { canvas } from "../kit/pictures.js";
import { mesh } from "../parts/field.js";
import { lay } from "../parts/sheet.js";
import { SHADES, axes, plain, shades, three, ticks, within, words } from "../parts/plot.js";

const C = 299792458;
const TAU = 2 * Math.PI;
const MODES = [["TE10", "TE₁₀"], ["TE20", "TE₂₀"], ["TE01", "TE₀₁"], ["TE11", "TE₁₁"], ["TM11", "TM₁₁"], ["TM21", "TM₂₁"]];
const named = Object.fromEntries(MODES);
/** Points along the guide for a number of waves there: 32 to a wave, and one more than a multiple of four so that a slow computer can skip some. */
const points = (waves) => 4 * Math.round(Math.min(Math.max(8 * waves, 24), 192)) + 1;
/** How the sheet is cut up on each level of the kit's quality.js: points across half a wave of it, and how many along it are left out between two. */
const SHEET = { lowest: [9, 4], low: [13, 2], medium: [21, 1], high: [33, 1] };
const LONGEST = 24; // wavelengths of the carrier that are drawn at most, or its crests could not be told apart

const parts = (mode) => ({ polarisation: mode.slice(0, 2), m: +mode[2], n: +mode[3] });
/** The mode in SI, from settings in mm and GHz. */
const solve = ({ width, height, fill }, mode, GHz) => waveguideMode({ width: width / 1e3, height: height / 1e3, eps: fill, frequency: GHz * 1e9, ...parts(mode) });
/** Cutoffs in GHz of every mode up to a frequency, the lowest first. */
export function ladder({ width, height, fill }, upTo) {
  const unit = (C / 2 / Math.sqrt(fill)) * 1e-6; // GHz mm
  const all = [];
  for (let m = 0; (unit * m) / width <= upTo; m++) {
    for (let n = 0; unit * Math.hypot(m / width, n / height) <= upTo; n++) {
      if (!m && !n) continue;
      const cutoff = unit * Math.hypot(m / width, n / height);
      all.push({ name: `TE${m}${n}`, cutoff });
      if (m && n) all.push({ name: `TM${m}${n}`, cutoff });
      if (all.length > 400) return all.sort((a, b) => a.cutoff - b.cutoff);
    }
  }
  return all.sort((a, b) => a.cutoff - b.cutoff);
}

/** The electric field across the guide, real and with its largest arrow 1, on a grid of cells. */
function pattern(mode, columns, rows) {
  const { width, height } = mode;
  const all = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) all.push(mode.field((width * (i + 0.5)) / columns, (height * (j + 0.5)) / rows, 0).E);
  let largest = [0, 0];
  for (const [x, y] of all) for (const z of [x, y]) if (Math.hypot(...z) > Math.hypot(...largest)) largest = z;
  const size = Math.hypot(...largest);
  const turn = ([a, b]) => (a * largest[0] + b * largest[1]) / size; // the two parts across the guide keep one phase, whatever it is
  const arrows = all.map(([x, y]) => [turn(x), turn(y)]);
  const most = Math.max(...arrows.map(([x, y]) => Math.hypot(x, y)));
  return { columns, rows, arrows: arrows.map(([x, y]) => [x / most, y / most]) };
}

class Guide {
  t = 0;
  constructor(params) { this.set(params); }
  set(params) {
    const { mode: name, frequency, width, drive } = params;
    const mode = solve(params, name, frequency), ratio = mode.cutoff / (frequency * 1e9);
    const wave = (mode.speed / (frequency * 1e9)) * 1e3; // mm, in the filling without walls
    const length = Math.min(params.long * width, LONGEST * wave), waves = length / wave;
    const going = guided(ratio), crossing = waves / (going.group || 0.35);
    Object.assign(this, { params, mode, ratio, wave, length, waves, going });
    this.cross = pattern(mode, 48, Math.max(8, Math.min(48, Math.round((48 * params.height) / width))));
    const { m, n } = parts(name);
    this.sheet = { upright: m === 0, lobes: m || n };
    if (drive === "burst") {
      const start = 1.9 * params.cycles;
      this.end = Math.min(2 * start + crossing + params.cycles, 260);
      this.burst = burst({ ratio, cycles: params.cycles, span: this.end, start });
      this.count = points(waves);
      this.sent = this.burst.along(waves, this.count);
      const steps = Math.ceil(Math.max(1200, 16 * this.end)), times = Array.from({ length: steps + 1 }, (_, i) => (this.end * i) / steps);
      const [far, near] = [this.burst.at(waves, times), this.burst.at(0, times)];
      this.arrival = times.map((t, i) => [t, far[i][0], Math.hypot(...far[i]), Math.hypot(...near[i])]);
      this.loop = this.end;
    } else {
      this.burst = this.arrival = null;
      this.count = points(going.wavelength ? waves / going.wavelength : 0);
      this.loop = Math.ceil(ratio < 1 ? crossing + 1.5 : waves + 2); // whole periods, so the wave goes on where it was when the race starts again
      this.end = this.loop * Math.ceil(300 / this.loop);
    }
    this.t = Math.min(this.t, this.end);
    return true;
  }
  advance(by) { this.seek(this.t + by); }
  seek(t) { this.t = Math.min(this.end, Math.max(0, t)); }
  /** Real field and envelope of the wave at each place along the guide. */
  get now() {
    const { t, waves, count, going: { wavelength, decay } } = this;
    if (this.burst) {
      const { re, im } = this.sent(t);
      return { field: re, size: re.map((v, i) => Math.hypot(v, im[i])) };
    }
    const size = Float64Array.from({ length: count }, (_, i) => Math.exp((-decay * waves * i) / (count - 1)));
    return { field: size.map((v, i) => v * Math.cos(TAU * (t - (wavelength ? (waves * i) / (count - 1) / wavelength : 0)))), size };
  }
  frame() {
    const { t, params, mode, ratio, wave, length, waves, going, loop, arrival, cross, sheet, burst: sent } = this;
    const since = sent ? t - sent.start : t % loop;
    /** How far each has come since the start, as a part of the guide. */
    const race = { light: since / waves, energy: going.group === null ? null : (since * going.group) / waves, crest: going.phase === null ? null : (since * going.phase) / waves };
    return {
      t, ...this.now, ratio, wave, length, going, race, arrival, cross, sheet, end: this.end, loop,
      cutoff: mode.cutoff / 1e9, beta: mode.beta, above: sent?.above ?? null, through: sent ? Math.max(...arrival.map(([, , size]) => size)) : Math.exp(-going.decay * waves),
      modes: ladder(params, params.frequency), next: ladder(params, Math.max(params.frequency, mode.cutoff / 1e9) * 3),
    };
  }
}

// --- the picture --------------------------------------------------------------------------------------------------------------
/** Where its three parts stand. */
export function places({ w, h, room = 0 }) {
  const foot = h - room - (room ? 8 : 4), small = w < 620;
  const top = Math.round(foot * (small ? 0.44 : 0.52)), low = top + 34, tall = Math.max(60, foot - low - 34);
  const side = Math.round(small ? w * 0.3 : Math.min(w * 0.33, 330));
  return { small, scene: [0, 0, w, top], cross: [small ? 14 : 24, low, side - (small ? 10 : 20), tall], plot: [side + (small ? 50 : 78), low, w - side - (small ? 62 : 100), tall] };
}
/** The cross-section drawn to scale in its box. */
function section([x, y, w, h], { width, height }) {
  const k = Math.min(w / width, h / height);
  return [x + (w - k * width) / 2, y + (h - k * height) / 2, k * width, k * height];
}

/** The field as a smooth sheet. `point(i, j)` is where its points stand in the picture, `most` how far it rises in the box, and `back` says from which ends it is drawn. */
function surface(c, state, { area: [x0, y0, w, tall], field, across, point, most, size: [length, width], back }) {
  const { theme, level, keep } = state;
  const last = field.length - 1, ACROSS = across.length;
  // Light from above and a little to the side shows its shape. The slopes are those of the sheet in the box, along it and across it.
  const light = [-0.42, 0.3, 0.86], [run, over] = [(2 * length) / last, (2 * width) / (ACROSS - 1)];
  const corners = Array.from({ length: (last + 1) * ACROSS }, (_, k) => point(Math.floor(k / ACROSS), k % ACROSS));
  const [left, top] = [0, 1].map((d) => Math.max(d ? y0 : x0, corners.reduce((v, p) => Math.min(v, p[d]), Infinity) - 1)), [right, foot] = [0, 1].map((d) => Math.min(d ? y0 + tall : x0 + w, corners.reduce((v, p) => Math.max(v, p[d]), -Infinity) + 1));
  const [wide, deep] = [right - left, foot - top];
  // On a screen with few pixels it is worked out on twice as many, so that its edges are smooth.
  const size = mesh({ ...state, ratio: Math.max(state.ratio ?? 1, level === "medium" || level === "high" ? 2 : 1) }, wide, deep, 4), [kx, ky] = [size[0] / wide, size[1] / deep];
  const sheets = new Float32Array(5 * corners.length);
  for (let i = 0, k = 0; i <= last; i++) {
    const slope = (field[Math.min(last, i + 1)] - field[Math.max(0, i - 1)]) * most / run * (i && i < last ? 1 : 2);
    for (let j = 0; j < ACROSS; j++, k++) {
      const v = field[i] * across[j], tilt = [-slope * across[j], -field[i] * (across[Math.min(ACROSS - 1, j + 1)] - across[Math.max(0, j - 1)]) * most / over * (j && j < ACROSS - 1 ? 1 : 2)];
      const falls = (tilt[0] * light[0] + tilt[1] * light[1] + light[2]) / Math.hypot(...tilt, 1);
      sheets.set([(corners[k][0] - left) * kx, (corners[k][1] - top) * ky, v, 0.8 + 0.25 * falls, Math.abs(v) < 0.004 ? 0 : 0.3 + 0.65 * Math.min(1, Math.abs(v) * 3)], 5 * k);
    }
  }
  const order = (n, back) => Array.from({ length: n }, (_, i) => (back ? n - 1 - i : i));
  const rows = order(ACROSS - 1, back[1]), columns = order(last, back[0]).reverse();
  const faces = [];
  for (const i of columns) for (const j of rows) {
    const p = i * ACROSS + j;
    if (Math.max(Math.abs(sheets[5 * p + 2]), Math.abs(sheets[5 * p + 7]), Math.abs(sheets[5 * (p + ACROSS) + 2]), Math.abs(sheets[5 * (p + ACROSS) + 7])) >= 0.004) faces.push(p, p + ACROSS, p + ACROSS + 1, p, p + ACROSS + 1, p + 1);
  }
  if (faces.length) pixels(c, { width: size[0], height: size[1], at: [left, top, wide, deep], keep: (keep.sheet ??= {}), fill: (data) => lay(data, ...size, sheets, faces, shades(theme)) });
}

function scene(c, state, [x0, y0, w, tall], small) {
  const { frame, params, theme, angle, level } = state, [half, skip] = SHEET[level] ?? SHEET.medium, ACROSS = (half - 1) * frame.sheet.lobes + 1, thin = (all) => (skip > 1 ? all.filter((_, i) => i % skip === 0) : all);
  const { sheet, race, going, length } = frame, [field, envelope] = [thin(frame.field), thin(frame.size)], last = field.length - 1;
  const aspect = params.height / params.width;
  const box = { long: 5.6, wide: 1.5, high: Math.min(Math.max(1.5 * aspect, 0.35), 1.9) };
  const [cy, sy, cp, sp] = [Math.cos(angle.yaw), Math.sin(angle.yaw), Math.cos(angle.pitch), Math.sin(angle.pitch)];
  const spread = [Math.abs(cy) * box.long + Math.abs(sy) * box.wide, sp * (Math.abs(sy) * box.long + Math.abs(cy) * box.wide) + cp * box.high];
  const k = Math.min((w - (small ? 30 : 90)) / spread[0], (tall - (small ? 66 : 92)) / spread[1]);
  const [mx, my] = [x0 + w / 2, y0 + tall / 2 - 2];
  /** z along the guide from 0 to 1, x across it and y up, each from −½ to ½ of the box. */
  const at = (z, x, y) => {
    const [u, v, r] = [(z - 0.5) * box.long, x * box.wide, y * box.high];
    return [mx + k * (cy * u + sy * v), my + k * (sp * (cy * v - sy * u) - cp * r)];
  };
  const face = (corners, fill) => {
    c.beginPath();
    corners.forEach((p, i) => c[i ? "lineTo" : "moveTo"](...at(...p)));
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  };
  const H = 0.5;
  face([[0, -H, -H], [1, -H, -H], [1, H, -H], [0, H, -H]], theme.veil(0.06));
  const nearX = cy >= 0 ? H : -H, nearZ = sy >= 0 ? 0 : 1; // the sides towards the eye
  face([[0, -nearX, -H], [1, -nearX, -H], [1, -nearX, H], [0, -nearX, H]], theme.veil(0.04));
  const edge = (a, b, style, width = 1) => polyline(c, [at(...a), at(...b)], style, width);
  for (const z of [0, 1]) for (const y of [-H, H]) edge([z, -H, y], [z, H, y], theme.rule, z === nearZ ? 1.4 : 1);
  for (const z of [0, 1]) for (const x of [-H, H]) edge([z, x, -H], [z, x, H], theme.rule, z === nearZ ? 1.4 : 1);
  for (const y of [-H, H]) edge([0, -nearX, y], [1, -nearX, y], theme.rule);

  // The field as a sheet that rises and falls with it, from the far end of the view to the near one.
  const across = Array.from({ length: ACROSS }, (_, i) => Math.sin((Math.PI * sheet.lobes * i) / (ACROSS - 1)));
  const [high, hold] = [0.47, sheet.upright];
  const point = (i, j) => {
    const v = field[i] * across[j], s = j / (ACROSS - 1) - H;
    return hold ? at(i / last, high * v, s) : at(i / last, s, high * v);
  };
  surface(c, state, { area: [x0, y0, w, tall], field, across, point, most: high * (hold ? box.wide : box.high), size: [box.long, hold ? box.high : box.wide], back: [sy < 0, !hold && cy < 0] });
  const middle = Math.round((ACROSS - 1) / (2 * sheet.lobes));
  const fine = frame.field, ridge = across[middle], along = (i, v) => at(i / (fine.length - 1), ...(hold ? [v, middle / (ACROSS - 1) - H] : [middle / (ACROSS - 1) - H, v]));
  polyline(c, Array.from(fine, (v, i) => along(i, high * v * ridge)), theme.strong, 1.3);
  if (params.drive === "burst") {
    for (const sign of [1, -1]) polyline(c, Array.from(envelope, (v, i) => { const s = middle / (ACROSS - 1) - H, it = sign * high * v * across[middle]; return hold ? at(i / last, it, s) : at(i / last, s, it); }), theme.veil(0.5), 1, [4, 4]);
  }
  for (const y of [-H, H]) edge([0, nearX, y], [1, nearX, y], theme.rule, 1.4);
  // Where the cross-section beside the plot is taken.
  const cut = params.cut / 100;
  polyline(c, [[cut, -H, -H], [cut, H, -H], [cut, H, H], [cut, -H, H], [cut, -H, -H]].map((p) => at(...p)), theme.strong, 1.5, [5, 4]);

  // The race, on a rail under the near wall: crests, light with no walls about it, and the energy.
  const [crest, light, energy] = theme.apart;
  const rail = (lane, z) => { const [x, y] = at(z, nearX, -H); return [x, y + 12 + 11 * lane]; };
  const lanes = [["crest", crest, "crests"], ["light", light, "light"], ["energy", energy, "energy"]];
  lanes.forEach(([name, style], lane) => {
    polyline(c, [rail(lane, 0), rail(lane, 1)], theme.line, 1);
    const z = race[name];
    if (z === null || z < 0) return;
    const [x, y] = rail(lane, Math.min(z, 1));
    polyline(c, [rail(lane, 0), [x, y]], style, 2);
    disc(c, x, y, 4, style);
  });
  const flat = small ? 11 : 12, left = at(0, nearX, -H)[0] < at(1, nearX, -H)[0];
  const title = going.group === null ? "Below cutoff the field only fades" : "";
  const ends = lanes.map(([name, style, text], lane) => [text, style, rail(lane, left ? 1 : 0), race[name] === null]);
  for (const [text, style, [x, y], off] of ends) if (!small && !off) words(c, text, x + 9, y + 4, style, { size: flat });
  words(c, title || `${plain(+length.toPrecision(3))} mm of guide`, 16, 22, theme.soft, { size: small ? 12 : 13 });
  if (small) {
    let x = w - 14;
    for (const [text, style, , off] of [...ends].reverse()) if (!off) {
      words(c, text, x, 22, style, { size: 12, align: "right" });
      x -= c.measureText(text).width + 12;
    }
  }
}

function across(c, state, box, small) {
  const { frame, params, theme, hands, keep } = state;
  const [x, y, w, h] = section(box, params), { columns, rows, arrows } = frame.cross;
  const along = (params.cut / 100) * (frame.field.length - 1), i = Math.min(frame.field.length - 2, Math.floor(along)), f = along - i;
  const now = frame.field[i] * (1 - f) + frame.field[i + 1] * f;
  const [dx, dy] = [w / columns, h / rows];
  // Each pixel between the four cells about it. The part that the sheet shows.
  const part = frame.sheet.upright ? 0 : 1, cell = (i, j) => arrows[j * columns + i][part], size = mesh(state, w, h, 2);
  pixels(c, { width: size[0], height: size[1], at: [x, y, w, h], keep: (keep.cross ??= {}), fill: (data) => {
    const shade = shades(theme), [p, q] = size, places = (n, cells) => Array.from({ length: n }, (_, k) => { const s = ((k + 0.5) * cells) / n - 0.5, a = Math.min(cells - 2, Math.max(0, Math.floor(s))); return [a, s - a]; });
    const [ups, sides] = [places(q, rows), places(p, columns)];
    for (let v = 0; v < q; v++) for (let u = 0, k = 4 * v * p; u < p; u++, k += 4) {
      const [j, f] = ups[q - 1 - v], [i, g] = sides[u];
      const it = now * ((cell(i, j) * (1 - g) + cell(i + 1, j) * g) * (1 - f) + (cell(i, j + 1) * (1 - g) + cell(i + 1, j + 1) * g) * f);
      const s = 3 * Math.round(((SHADES - 1) / 2) * (1 + Math.min(Math.max(it, -1), 1)));
      data[k] = shade[s]; data[k + 1] = shade[s + 1]; data[k + 2] = shade[s + 2]; data[k + 3] = 255;
    }
  } });
  const step = small ? 8 : state.level === "lowest" || state.level === "low" ? 6 : 4, most = Math.min(step * dx, step * dy) * 0.48;
  for (let j = Math.floor(step / 2); j < rows; j += step) for (let i = Math.floor(step / 2); i < columns; i += step) {
    const [a, b] = arrows[j * columns + i].map((v) => v * now), size = Math.hypot(a, b);
    if (size < 0.05) continue;
    const [u, v] = [x + (i + 0.5) * dx, y + h - (j + 0.5) * dy], [p, q] = [a * most, -b * most], n = Math.hypot(p, q);
    const [e, g] = [p / n, q / n], head = Math.min(5, n);
    polyline(c, [[u - p, v - q], [u + p, v + q]], theme.ink, 1.3);
    polyline(c, [[u + p - head * (e - 0.55 * g), v + q - head * (g + 0.55 * e)], [u + p, v + q], [u + p - head * (e + 0.55 * g), v + q - head * (g - 0.55 * e)]], theme.ink, 1.3);
  }
  c.strokeStyle = theme.ink;
  c.lineWidth = 2;
  c.strokeRect(x, y, w, h);
  if (hands) for (const [u, v, name] of [[x + w, y + h / 2, "width"], [x + w / 2, y, "height"]]) disc(c, u, v, keep.held === name ? 7 : 5, theme.paper, theme.ink, 2);
  words(c, `${plain(params.width)} × ${plain(params.height)} mm`, x + w / 2, y + h + 17, theme.soft, { align: "center" });
  words(c, "Electric field", small ? box[0] : x, y - 9 - (hands ? 2 : 0), theme.ink, { size: small ? 11 : 12 });
}

/** What the axis of frequency reaches to. It follows the cutoff and not the frequency, so that it stands still while that is dragged. */
const reach = ({ cutoff }, { frequency }) => Math.max(2.6 * cutoff, 1.15 * frequency);
const spectrum = ({ cycles }, f, GHz) => Math.exp(-((TAU * (cycles / 1.665) * (GHz / f - 1)) ** 2) / 2);

function dispersion(c, { frame, params, theme, keep }, box) {
  const top = reach(frame, params), { frequency } = params, unit = TAU / (C * 1e-6) * Math.sqrt(params.fill); // rad/mm for a GHz
  const widest = unit * top, { X, Y, inside, up } = axes(c, theme, box, {
    across: { from: 0, to: widest, name: "phase in a millimetre, β (rad/mm)" }, up: { from: 0, to: top, name: "GHz" },
  });
  keep.frequency = (x, y) => up(y);
  const [, , energy] = theme.apart, at = (cutoff, GHz) => unit * Math.sqrt(Math.max(0, GHz * GHz - cutoff * cutoff));
  const curve = (cutoff) => Array.from({ length: 90 }, (_, i) => { const s = i / 89, GHz = cutoff + (top - cutoff) * s * s; return [X(at(cutoff, GHz)), Y(GHz)]; });
  inside(() => {
    c.fillStyle = theme.veil(0.05);
    c.fillRect(box[0], Y(frame.cutoff), box[2], Y(0) - Y(frame.cutoff));
    for (const { name, cutoff } of frame.next) if (cutoff < top && name !== params.mode) polyline(c, curve(cutoff), theme.line, 1.5);
    polyline(c, [[X(0), Y(0)], [X(widest), Y(top)]], theme.apart[1], 1.3, [6, 5]);
    polyline(c, Array.from({ length: 60 }, (_, i) => { const GHz = (frame.cutoff * i) / 59; return [X(unit * Math.sqrt(frame.cutoff ** 2 - GHz * GHz)), Y(GHz)]; }), theme.soft, 1.2, [2, 4]);
    polyline(c, curve(frame.cutoff), theme.strong, 2.4);
    if (params.drive === "burst") {
      const its = Array.from({ length: 121 }, (_, i) => (top * i) / 120).map((GHz) => [X(0) + 46 * spectrum(params, frequency, GHz), Y(GHz)]);
      c.beginPath();
      its.forEach(([x, y], i) => c[i ? "lineTo" : "moveTo"](x, y));
      c.fillStyle = theme.veil(0.22);
      c.fill();
    }
  });
  const reached = frequency > frame.cutoff ? at(frame.cutoff, frequency) : 0;
  polyline(c, [[box[0], Y(frequency)], [box[0] + box[2], Y(frequency)]], energy, 1.2);
  disc(c, X(reached), Y(frequency), 6, energy, theme.paper, 2);
  words(c, `${named[params.mode]} starts at ${three(frame.cutoff)}`, box[0] + box[2] - 6, Math.abs(Y(frequency) - Y(frame.cutoff) - 10) < 12 ? Y(frame.cutoff) - 6 : Math.min(Y(frame.cutoff) + 15, Y(0) - 5), theme.ink, { align: "right" });
  words(c, "light, no walls", X(widest * 0.5) + 10, Y(top * 0.5) + 16, theme.apart[1]);
}

function speeds(c, { frame, params, theme, keep }, box) {
  const top = reach(frame, params), [crest, light, energy] = theme.apart, { X, Y, inside, across } = axes(c, theme, box, {
    across: { from: 0, to: top, name: "GHz" }, up: { from: 0, to: 2.5, name: params.fill === 1 ? "speed, in c" : "speed, against light in the filling", marks: [0, 0.5, 1, 1.5, 2, 2.5] },
  });
  keep.frequency = (x) => across(x);
  const all = Array.from({ length: 160 }, (_, i) => { const s = (i + 0.5) / 160; return frame.cutoff + (top - frame.cutoff) * s * s; }).map((GHz) => [GHz, guided(frame.cutoff / GHz)]);
  inside(() => {
    c.fillStyle = theme.veil(0.05);
    c.fillRect(box[0], box[1], X(frame.cutoff) - box[0], box[3]);
    polyline(c, [[X(0), Y(1)], [X(top), Y(1)]], light, 1.3, [6, 5]);
    polyline(c, all.map(([GHz, { phase }]) => [X(GHz), Y(phase)]), crest, 2.2);
    polyline(c, all.map(([GHz, { group }]) => [X(GHz), Y(group)]), energy, 2.2);
    polyline(c, [[X(params.frequency), Y(0)], [X(params.frequency), Y(2.5)]], theme.soft, 1.2);
  });
  const { phase, group } = frame.going;
  if (phase !== null) {
    if (phase <= 2.5) disc(c, X(params.frequency), Y(phase), 5.5, crest, theme.paper, 2);
    disc(c, X(params.frequency), Y(group), 5.5, energy, theme.paper, 2);
  }
  words(c, "crests", X(top) - 6, Y(all.at(-1)[1].phase) - 9, crest, { align: "right" });
  words(c, "energy", X(top) - 6, Y(all.at(-1)[1].group) + 17, energy, { align: "right" });
  words(c, "no wave", (X(0) + X(frame.cutoff)) / 2, Y(1.75), theme.soft, { align: "center" });
}

function arrival(c, { frame, params, theme, keep }, box) {
  const ns = 1 / params.frequency, { race, arrival: its } = frame;
  keep.frequency = null;
  if (!its) {
    const { X, Y, inside } = axes(c, theme, box, { across: { from: 0, to: 6 * ns, name: "nanoseconds" }, up: { from: -1.1, to: 1.1, name: "field at the far end, against the start", marks: [-1, 0, 1] } });
    const shift = frame.going.wavelength ? frame.length / frame.wave / frame.going.wavelength : 0;
    inside(() => polyline(c, Array.from({ length: 400 }, (_, i) => { const u = (6 * i) / 399; return [X(u * ns), Y(frame.through * Math.cos(TAU * (frame.t + u - 6 - shift)))]; }), theme.strong, 2));
    return;
  }
  const { X, Y, inside, across } = axes(c, theme, box, { across: { from: 0, to: frame.end * ns, name: "nanoseconds" }, up: { from: -1.1, to: 1.1, name: "field at the far end, against the start", marks: [-1, 0, 1] } });
  keep.time = (x) => across(x) / ns;
  const waves = frame.length / frame.wave, start = frame.t - race.light * waves, [crest, light, energy] = theme.apart;
  inside(() => {
    for (const sign of [1, -1]) polyline(c, its.map(([t, , , sent]) => [X(t * ns), Y(sign * sent)]), theme.soft, 1, [3, 4]);
    for (const [speed, style] of [[frame.going.phase, crest], [1, light], [frame.going.group, energy]]) if (speed) polyline(c, [[X((start + waves / speed) * ns), Y(1.1)], [X((start + waves / speed) * ns), Y(-1.1)]], style, 1.3, [6, 5]);
    polyline(c, its.map(([t, v]) => [X(t * ns), Y(v)]), theme.rule, 1);
    polyline(c, its.filter(([t]) => t <= frame.t).map(([t, v]) => [X(t * ns), Y(v)]), theme.strong, 1.8);
    polyline(c, [[X(frame.t * ns), Y(1.1)], [X(frame.t * ns), Y(-1.1)]], theme.soft, 1.2);
  });
  words(c, "sent", X(start * ns), Y(0.35), theme.soft, { align: "center" });
}
const PLOTS = { dispersion, speeds, arrival };

export function draw(c, state) {
  const all = places(state), { small } = all;
  scene(c, state, all.scene, small);
  across(c, state, all.cross, small);
  PLOTS[state.params.plot](c, state, all.plot);
}

const hand = {
  cursor: "grab",
  scroll: "free",
  /** Takes hold of a wall, of the frequency or of the time. Anywhere else the drag turns the guide. */
  down(p, state, view) {
    const { keep, params } = state, all = places(state), [x, y, w, h] = section(all.cross, params), near = p.touch ? 24 : 14;
    keep.held = Math.abs(p.x - x - w) < near && p.y > y - near && p.y < y + h + near ? "width"
      : Math.abs(p.y - y) < near && p.x > x - near && p.x < x + w + near ? "height"
      : within(p, all.plot, 8) ? (keep.frequency && params.plot !== "arrival" ? "frequency" : params.plot === "arrival" && params.drive === "burst" ? "time" : null) : null;
    if (!keep.held) return false;
    keep.from = { ...p, params, size: w / params.width };
    return keep.held === "frequency" || keep.held === "time" ? hand.move(p, state, view) : undefined;
  },
  move(p, { keep, params }, view) {
    const { from, held } = keep, { min, max } = view.demo.params[held] ?? {};
    const to = (v) => view.set({ [held]: +Math.min(Math.max(v, min), max).toPrecision(3) });
    if (held === "width") to(from.params.width + (2 * (p.x - from.x)) / from.size);
    else if (held === "height") to(from.params.height + (2 * (from.y - p.y)) / from.size);
    else if (held === "frequency") to(keep.frequency(p.x, p.y));
    else if (held === "time") (view.pause(), view.seek(keep.time(p.x)));
  },
  up(p, { keep }) { keep.held = null; },
  cancel(p, { keep }) { keep.held = null; },
};

const dB = (v) => (v > 1e-15 ? `${three(20 * Math.log10(v))} dB` : "nothing");
const usual = { width: 22.86, height: 10.16, fill: 1, mode: "TE10", frequency: 10, drive: "steady", long: 6, cycles: 8, cut: 25, plot: "dispersion" };
const sent = { ...usual, drive: "burst", long: 30, plot: "arrival", cut: 60 };

export default define({
  name: "waveguide",
  title: "Microwave waveguide",
  line: "Send microwaves down a metal pipe. Below one frequency nothing gets through.",
  backends: ["js"],
  shape: "desk",
  params: {
    drive: choice("What is sent in", [["steady", "A steady wave"], ["burst", "A short burst"]], "steady", {
      brings: (v) => (v === "burst" ? { long: 30, cut: 60 } : { long: 6, cut: 25 }),
      help: "A steady wave shows the pattern. A burst shows how long the energy takes, which the crests don't tell.",
    }),
    frequency: range("Frequency", [1, 60, 0.01], usual.frequency, { exact: true, log: true, unit: "GHz", help: "How often the field swings in a second. You can also drag it on the plot." }),
    mode: choice("Pattern (mode)", MODES, "TE10", { help: "How the field is laid across the guide. The two numbers count its half waves across the width and the height. TE has no electric field along the guide, TM no magnetic field." }),
    width: range("Width inside", [5, 150, 0.01], usual.width, { exact: true, log: true, unit: "mm", help: "TE₁₀ starts where half a wavelength fits this width. Drag the right wall in the cross-section." }),
    height: range("Height inside", [2, 80, 0.01], usual.height, { exact: true, log: true, unit: "mm", help: "It doesn't matter to TE₁₀, whose field is the same from floor to ceiling. Drag the top wall in the cross-section." }),
    fill: range("Filling, relative permittivity", [1, 12, 0.05], 1, { exact: true, help: "1 is air. A filling slows light down, so every mode starts at a lower frequency. It is taken as lossless and the same at every frequency." }),
    cycles: range("Length of the burst", [3, 40, 1], usual.cycles, { text: (v) => `${v} periods`, when: (p) => p.drive === "burst", help: "Full width at half maximum of its power. A shorter burst holds a wider band of frequencies, and they don't travel equally fast." }),
    plot: choice("Plot", [["dispersion", "Frequency and β"], ["speeds", "Speeds"], ["arrival", "At the far end"]], "dispersion", { look: true, help: "β says how fast the phase turns along the guide. Its slope is the speed of the energy." }),
    long: range("Length of guide shown", [2, 60, 0.5], usual.long, { advanced: true, text: (v, p) => `${v} widths, ${plain(+(v * p.width).toPrecision(3))} mm`, note: "It is drawn shorter or longer than it is, to fill the picture. At most 24 wavelengths are shown.", help: "How much of the guide the picture holds." }),
    cut: range("Where it is cut across", [0, 100, 1], usual.cut, { look: true, advanced: true, text: (v) => `${v}% along`, note: "The dashed frame in the guide. The cross-section shows the field there.", help: "Moves the dashed frame." }),
  },
  presets: {
    "X-band guide at 10 GHz": usual,
    "Just above cutoff": { ...usual, frequency: 6.8, plot: "speeds" },
    "Below cutoff": { ...usual, frequency: 5.5 },
    "Send a burst": sent,
    "A burst near cutoff": { ...sent, frequency: 7.2, cycles: 12, long: 24 },
    "A burst below cutoff": { ...sent, frequency: 6, cycles: 5, long: 12 },
    "A higher mode": { ...usual, mode: "TE20", frequency: 16 },
    "Filled with plastic": { ...usual, fill: 2.1, frequency: 6 },
  },
  clock: { unit: "periods", step: 0.25, pace: (p, sim) => (p.drive === "burst" ? Math.max(1.5, sim.end / 11) : 0.7), rest: 0.4, real: { unit: "ns", per: (p) => 1 / p.frequency } },
  still: 0.36,
  hint: "Drag the walls of the small picture, or the frequency on the plot.",
  simulate: (params) => new Guide(params),
  pictures: {
    stage: canvas(draw, { words: true,
      home: () => ({ yaw: 0.42, pitch: 0.5 }), low: 0.08, high: 1.45, hand,
      label: "A rectangular metal guide with its electric field as a moving sheet, its cross-section with arrows, and a plot. Drag the guide to turn it, a wall to move it, and the plot to set the frequency.",
    }),
  },
  readings: ({ t, cutoff, going, wave, length, beta, through, modes }, p) => ({
    time_ns: t / p.frequency, cutoff_GHz: cutoff, beta_rad_per_m: beta[0], decay_neper_per_m: Math.max(0, -beta[1]), guide_wavelength_mm: going.wavelength === null ? null : going.wavelength * wave,
    phase_velocity: going.phase, group_velocity: going.group, length_mm: length, through, travelling_modes: modes.length,
  }),
  tell({ cutoff, going, wave, length, through, modes, next, race, above, t }, p) {
    const name = named[p.mode], on = going.group !== null, its = p.fill === 1 ? "c" : "of light in the filling";
    const second = next.find((it) => it.cutoff > next[0].cutoff * (1 + 1e-9));
    const alone = modes.length === 1 || (p.frequency > next[0].cutoff && p.frequency < second?.cutoff);
    const crossed = race.energy !== null && race.energy >= 1;
    const story = p.drive === "burst"
      ? !on ? `The burst is below cutoff, so it fades in the guide. What comes out at the far end is ${through < 1e-4 ? "next to nothing" : `${dB(through)}, mostly its highest frequencies`}.`
        : race.light < 0 ? "The burst is going in."
        : crossed ? `The burst has crossed. Its crests ran through it faster than light, and its energy took ${three(length / (wave * p.frequency * going.group))} ns.`
        : "Crests are born at the back of the burst, run through it and die at the front. The burst itself keeps to the speed of the energy."
      : !on ? `Too slow a swing for this width. The field rises and falls in step everywhere and dies away, by half every ${three((Math.LN2 * wave) / going.decay)} mm.`
        : going.group < 0.35 ? "Only just above cutoff the wave bounces almost straight from wall to wall, so its energy creeps along while its crests race."
        : alone && p.mode === "TE10" ? "Only this pattern can travel at this frequency. That is why guides are used here."
        : `${modes.length} patterns can travel at this frequency. The picture shows ${name} alone.`;
    return {
      story,
      figure: on ? [`${three(going.group)} ${p.fill === 1 ? "c" : "×"}`, `speed of the energy${p.fill === 1 ? "" : ", against light in the filling"}`] : [dB(through), "left at the far end"],
      rows: [
        [`Cutoff of ${name}`, `${three(cutoff)} GHz`],
        ["Speed of the crests", on ? `${three(going.phase)} ${its}` : null],
        ["Wavelength in the guide", on ? `${three(going.wavelength * wave)} mm` : null],
        ["Wavelength without walls", `${three(wave)} mm`],
        ["Fades to half in", on ? null : `${three((Math.LN2 * wave) / going.decay)} mm`],
        ["Patterns that can travel", String(modes.length)],
        ["Only one travels from", second ? `${three(next[0].cutoff)} to ${three(second.cutoff)} GHz` : null],
        ["Energy above cutoff", above === null || above > 0.99999 ? null : `${(100 * above).toFixed(2)}%`],
        ["Time", `${three(t / p.frequency)} ns`],
      ],
    };
  },
  explains: {
    "Cutoff": "The lowest frequency at which this pattern travels.",
    "Speed of the crests": "The phase velocity. Above that of light, and it carries nothing.",
    "Wavelength in the guide": "From crest to crest along the guide. Longer than it would be without walls.",
    "Wavelength without walls": "That of a plane wave of this frequency in the filling.",
    "Fades to half in": "How far the field gets before half of it is left.",
    "Patterns that can travel": "Every TE and TM pattern whose cutoff is below the frequency.",
    "Only one travels from": "Between the two lowest cutoffs a guide has one pattern alone, so a signal can't be smeared over several.",
    "Energy above cutoff": "The share of the burst in frequencies that can travel. The rest fades near the start.",
  },
  words: [STORY, "Drag the walls, drag the frequency on the plot, and turn the guide with a hand. The race under it starts again each time the energy has crossed."],
  notes: [
    ["Why a pipe has a lowest frequency", "The electric field along a metal wall is zero. Across the guide a wave therefore has to fit a whole number of half waves between the walls, m across the width and n across the height. With a the width, b the height and v the speed of light in the filling, the cutoff is f = (v/2) √((m/a)² + (n/b)²). A slower swing would need a longer wave than fits."],
    ["Crests faster than light", "Think of a plane wave that bounces from side to side. Where its crests meet a wall the point runs along faster than light, at v/√(1 − (fc/f)²). Nothing is carried at that speed. The energy goes at v √(1 − (fc/f)²), and the two multiply to v². The burst shows it: its crests overtake it, and it keeps to the energy."],
    ["Below cutoff", "β is imaginary there. The field is in step all along the guide and falls off as exp(−|β|z). This carries no energy on average, and a grid of short wide holes in a microwave oven's door works by it."],
    ["The colours and arrows", "Yellow and blue are the two ways that the field can point, up and down for most of these patterns. The sheet stands for the field at its strongest level, and the arrows show all of it across the guide at the dashed frame. Orange, green and blue in the race only tell the three apart."],
    ["How it is worked out", "Each pattern is the exact solution of Maxwell's equations between perfectly conducting walls, by separation of variables. The burst is the exact sum over some 50 to 200 frequencies, each with its own β, real or imaginary. Nothing is put in about the group velocity: the dashed lines at the far end are the prediction, and the burst is the test of it."],
    ["What it was checked against", "The curl equations at points inside, the walls, SymPy and a second program in Rust for cutoff, guide wavelength and velocities, and published cutoffs of standard guides. Lean proves that the two velocities multiply to v²."],
    ["What is left out", "The walls are perfect conductors, so nothing is lost in them. A real copper guide of this size loses about a tenth of a decibel in a metre. How the wave is launched is left out too: only one pattern is sent in, and the burst has a smooth shape with no sharp front, so it says nothing about how fast a signal's first sign could come. That never beats light."],
  ],
});

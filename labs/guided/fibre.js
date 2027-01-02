// A glass fibre with a step in its index: which patterns of light it holds, and how a spot of light splits over them. The physics is js/fibre.js.
import { dispersion, fibre, first, kerr, launch, lone, patterns, spot, travel } from "../../js/fibre.js";
import { STORY, choice, define, range } from "../kit/define.js";
import { disc, pixels, polyline } from "../kit/draw.js";
import { canvas } from "../kit/pictures.js";
import { paint } from "../parts/field.js";
import { axes, plain, three, within, words } from "../parts/plot.js";

const C = 299792458, TAU = 2 * Math.PI;
const SUB = "₀₁₂₃₄₅₆₇₈₉";
const sub = (n) => [...String(n)].map((d) => SUB[d]).join("");
const title = ({ l, m }) => `LP${sub(l)}${m > 9 || l > 9 ? "," : ""}${sub(m)}`;
const MODES = ["01", "11", "21", "02", "31", "12"].map((it) => [`LP${it}`, `LP${sub(it)}`]);
const STARTS = { LP01: 0, LP11: 2.404825557695773, LP21: 3.8317059702075125, LP02: 3.8317059702075125, LP31: 5.135622301840683, LP12: 5.520078110286311 };
const ONE = STARTS.LP11; // below this V only LP01 is left
const VIEW = 2.4; // core radii from the middle to the edge of the picture
const [ROWS, FACE] = [81, 84];
const TURNS = 60; // turns of phase between the core's glass and the cladding's that the picture holds at most

const glass = ({ radius, aperture, nm }) => fibre({ radius: radius * 1e-6, aperture, wavelength: nm * 1e-9 });

/** ψ of a pattern on a fine grid of radii, for the pictures. */
function table(its, size) {
  const count = 320, step = (VIEW * 1.5) / count, all = Float64Array.from({ length: count + 2 }, (_, i) => its.at(Math.max(i * step, 1e-9)) * size);
  return (R) => { const at = R / step, i = Math.min(count, Math.floor(at)); return all[i] + (all[i + 1] - all[i]) * Math.min(1, at - i); };
}

class Fibre {
  t = 0;
  constructor(params) { this.set(params); }
  set(params) {
    const its = glass(params), all = patterns(its.V), k = its.k;
    const entered = params.light === "spot" ? launch(all, its, { width: params.width * 1e-6, offset: params.offset * 1e-6 }) : all.map(({ name }) => +(name === params.mode));
    const held = entered.reduce((sum, v) => sum + v * v, 0);
    const used = all.map((it, i) => ({ it, amount: entered[i], turn: (travel(it, its).index - its.cladding) * k * 1e-3 })).filter(({ amount }) => Math.abs(amount) > 1e-4);
    const length = Math.min(params.long, (TURNS * params.nm * 1e-6) / (its.core - its.cladding)); // mm
    const turns = ((its.core - its.cladding) * k * 1e-3 * length) / TAU, columns = Math.round(Math.min(720, Math.max(240, 11 * turns)));
    Object.assign(this, { params, its, all, entered, held, used, length, end: length });
    for (const one of used) one.psi = table(one.it, one.amount / Math.sqrt(one.it.norm * (one.it.l ? Math.PI : TAU)));
    // The cut along the fibre through its middle, and the patterns over its end.
    const re = new Float32Array(ROWS * columns), im = new Float32Array(ROWS * columns);
    for (const { it, psi, turn } of used) {
      const column = Float64Array.from({ length: ROWS }, (_, j) => { const y = VIEW * (1 - (2 * j) / (ROWS - 1)); return psi(Math.abs(y)) * (y < 0 && it.l % 2 ? -1 : 1); });
      for (let i = 0; i < columns; i++) {
        const angle = (turn * length * i) / (columns - 1), [c, s] = [Math.cos(angle), -Math.sin(angle)];
        for (let j = 0; j < ROWS; j++) { re[j * columns + i] += c * column[j]; im[j * columns + i] += s * column[j]; }
      }
    }
    let most = 0;
    for (let i = 0; i < re.length; i++) most = Math.max(most, Math.hypot(re[i], im[i]));
    for (const one of used) {
      one.over = new Float32Array(FACE * FACE);
      for (let j = 0; j < FACE; j++) for (let i = 0; i < FACE; i++) {
        const [x, y] = [VIEW * ((2 * i + 1) / FACE - 1), VIEW * (1 - (2 * j + 1) / FACE)];
        one.over[j * FACE + i] = one.psi(Math.hypot(x, y)) * Math.cos(one.it.l * Math.atan2(x, y)); // the spot moves up and down
      }
    }
    this.map = { re, im, columns, most: most || 1, key: JSON.stringify([params.radius, params.aperture, params.nm, params.light, params.mode, params.width, params.offset, params.long]) };
    this.facts = { dispersion: dispersion({ radius: its.radius, aperture: its.aperture, wavelength: its.wavelength }), ...spot(first(its.V), its) };
    this.t = Math.min(this.t, this.end);
    return true;
  }
  advance(by) { this.seek(this.t + by); }
  seek(t) { this.t = Math.min(this.end, Math.max(0, t)); }
  /** The field over the end of the fibre at the distance that the light has reached. */
  get face() {
    const re = new Float32Array(FACE * FACE), im = new Float32Array(FACE * FACE);
    for (const { over, turn } of this.used) {
      const [c, s] = [Math.cos(turn * this.t), -Math.sin(turn * this.t)];
      for (let i = 0; i < re.length; i++) { re[i] += c * over[i]; im[i] += s * over[i]; }
    }
    return { re, im };
  }
  frame() {
    const { t, its, all, entered, held, used, length, map, facts, face, params } = this;
    const shares = all.map((it, i) => ({ name: it.name, l: it.l, m: it.m, b: it.b, share: entered[i] ** 2 }));
    const chosen = params.light === "mode" ? all.find(({ name }) => name === params.mode) ?? null : null;
    return { t, end: this.end, V: its.V, core: its.core, cladding: its.cladding, shares, held, splits: used.filter(({ amount }) => amount ** 2 > 0.01 * held).length, length, map, face, facts, chosen: chosen && { b: chosen.b, inCore: chosen.inCore, index: travel(chosen, its).index } };
  }
}

// --- the picture --------------------------------------------------------------------------------------------------------------
/** Where its three parts stand. */
export function places({ w, h, room = 0 }) {
  const foot = h - room - (room ? 8 : 4), small = w < 620, left = small ? 14 : 24;
  const top = 34, tall = Math.round(foot * (small ? 0.3 : 0.36)), low = top + tall + (small ? 62 : 66);
  const side = Math.round(Math.min(small ? w * 0.34 : w * 0.3, foot - low - 24, 300));
  return { small, map: [left, top, w - 2 * left, tall], face: [left, low, side, side], plot: [left + side + (small ? 46 : 74), low, w - side - 2 * left - (small ? 46 : 78), Math.max(60, foot - low - 34)] };
}
const BLACK = "#000000";

function cut(c, { frame, params, keep, theme }, [x, y, w, h], small) {
  const { map, t, length } = frame, front = x + (w * t) / length, edge = (v) => y + (h / 2) * (1 - v / VIEW);
  pixels(c, { width: map.columns, height: ROWS, at: [x, y, w, h], keep: (keep.cut ??= {}), key: `${map.key}${params.colour}`, fill: (data) => paint(data, map.re, map.im, map.most, params.colour === "phase") });
  c.fillStyle = BLACK;
  c.globalAlpha = 0.72;
  c.fillRect(front, y, x + w - front, h); // where the light has not come yet
  c.globalAlpha = 1;
  for (const v of [1, -1]) polyline(c, [[x, edge(v)], [x + w, edge(v)]], "#ffffff", 1, [7, 5]);
  polyline(c, [[front, y - 5], [front, y + h + 5]], theme.strong, 1.6);
  polyline(c, [[front, y], [front, y + h]], "#ffffff", 1.6);
  words(c, "core", x + 8, edge(-1) - 6, "#ffffff", { size: small ? 11 : 12 });
  words(c, "cladding", x + 8, y + h - 8, "#ffffff", { size: small ? 11 : 12 });
  words(c, small ? "Cut along the fibre" : "The fibre cut along its middle", x, y - 11, theme.ink, { size: small ? 11 : 12 });
  words(c, params.colour === "phase" ? "hue: phase, brightness: power" : "brightness: power", x + w, y - 11, theme.soft, { size: small ? 11 : 12, align: "right" });
  words(c, "0", x, y + h + 17, theme.soft);
  words(c, `${plain(+length.toPrecision(3))} mm`, x + w, y + h + 17, theme.soft, { align: "right" });
  if (front > x + 40 && front < x + w - 90) words(c, `${three(t)} mm`, front, y + h + 17, theme.ink, { align: "center" });
}

function end(c, { frame, params, keep, theme, hands }, [x, y, s], small) {
  const { map, face } = frame, middle = [x + s / 2, y + s / 2], k = s / 2 / VIEW; // points for a core radius
  pixels(c, { width: FACE, height: FACE, at: [x, y, s, s], keep: (keep.end ??= {}), fill: (data) => paint(data, face.re, face.im, map.most, params.colour === "phase") });
  const ring = (cx, cy, r, style, dash, width = 1.4) => polyline(c, Array.from({ length: 73 }, (_, i) => [cx + r * Math.cos((TAU * i) / 72), cy + r * Math.sin((TAU * i) / 72)]), style, width, dash);
  c.save();
  c.beginPath();
  c.rect(x, y, s, s);
  c.clip();
  ring(...middle, k, "#ffffff", [7, 5], 1);
  const at = [middle[0], middle[1] - (k * params.offset) / params.radius];
  if (params.light === "spot") ring(...at, (k * params.width) / params.radius, theme.apart[1], [3, 3]);
  c.restore();
  if (hands) {
    disc(c, middle[0] + k, middle[1], keep.held === "radius" ? 7 : 5, BLACK, "#ffffff", 2);
    if (params.light === "spot") disc(c, ...at, keep.held === "offset" ? 7 : 5, theme.apart[1], BLACK, 1.5);
  }
  words(c, small ? "Across it here" : "Across the fibre, at the line", x, y - 9, theme.ink, { size: small ? 11 : 12 });
  words(c, `core ${plain(2 * params.radius)} μm wide`, x + s / 2, y + s + 17, theme.soft, { align: "center" });
}

const curves = new Map();
/** b of the first patterns that start before V reaches `top`, each from its start on. Kept, since it is the same for every fibre. */
function ladder(top) {
  if (!curves.has(top)) curves.set(top, patterns(top).slice(0, 24).map(({ name, l, m, cutoff }) => {
    const points = [[cutoff, 0]], count = 32;
    for (let i = 1; i <= count; i++) { const V = cutoff + (top - cutoff) * (i / count) ** 1.7; points.push([V, lone(V, l, m).b]); }
    return { name, l, m, points };
  }));
  return curves.get(top);
}
const reach = (V) => [5, 8, 14, 30].find((top) => V < 0.92 * top) ?? 30;

function shapes(c, { frame, params, theme, keep }, box) {
  const top = reach(frame.V), lines = ladder(top), { X, Y, inside, across } = axes(c, theme, box, { across: { from: 0, to: top, name: "V = 2π a NA / λ" }, up: { from: 0, to: 1, name: "b: 0 as in the cladding, 1 as in the core", marks: [0, 0.25, 0.5, 0.75, 1] } });
  keep.pick = (x) => { const V = across(x); return V > 0 ? (TAU * params.radius * 1e3 * params.aperture) / V : null; };
  const live = new Map(frame.shares.map((it) => [it.name, it])), green = theme.apart[2];
  inside(() => {
    c.fillStyle = theme.veil(0.06);
    c.fillRect(X(0), Y(1), X(ONE) - X(0), Y(0) - Y(1));
    for (const { name, points } of lines) {
      const its = live.get(name), lit = its && (params.light === "spot" ? its.share > 0.005 : name === params.mode);
      polyline(c, points.map(([V, b]) => [X(V), Y(b)]), lit || (name === params.mode && params.light === "mode") ? theme.strong : theme.soft, lit ? 2.2 : 1.1);
    }
    polyline(c, [[X(frame.V), Y(0)], [X(frame.V), Y(1)]], green, 1.2);
    for (const it of frame.shares) disc(c, X(frame.V), Y(it.b), (params.light === "spot" ? it.share > 0.005 : it.name === params.mode) ? 5.5 : 2.5, green, theme.paper, 1.5);
  });
  words(c, "one pattern", (X(0) + X(ONE)) / 2, Y(0.93), theme.soft, { align: "center", size: 11 });
  for (const { l, m, points } of lines.slice(0, 6)) { const [V, b] = points.at(-1); if (V >= top * 0.99 && b > 0.05 && top < 10) words(c, title({ l, m }), X(V) - 6, Y(b) + (l === 0 && m > 1 ? 20 : -7), theme.ink, { align: "right", size: 11 }); }
}

const spans = new Map();
/** D in ps/(nm km) of LP01 and of the glass alone over the wavelengths of the plot. */
function spread({ radius, aperture }) {
  const key = `${radius} ${aperture}`;
  if (!spans.has(key)) {
    if (spans.size > 20) spans.clear();
    const at = (um, a) => dispersion({ radius: radius * 1e-6, aperture: a, wavelength: um * 1e-6 }).D * 1e6, all = Array.from({ length: 49 }, (_, i) => 0.7 + (1.3 * i) / 48);
    spans.set(key, { all, guided: all.map((um) => at(um, aperture)), glass: all.map((um) => at(um, 1e-4)) });
  }
  return spans.get(key);
}
function colours(c, { frame, params, theme, keep }, box) {
  const { all, guided, glass: bare } = spread(params), low = Math.min(-120, Math.floor(guided[24] / 50) * 50), { X, Y, inside, across } = axes(c, theme, box, {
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
  const list = frame.shares.map((it, i) => ({ ...it, i })).sort((a, b) => b.share - a.share).slice(0, Math.max(1, Math.min(8, Math.floor(box[2] / 44)))).sort((a, b) => a.i - b.i);
  const rows = [...list.map((it) => [title(it), it.share]), ...(params.light === "spot" ? [["lost", Math.max(0, 1 - frame.held)]] : [])];
  const step = 1 / rows.length, { X, Y } = axes(c, theme, box, { across: { from: 0, to: 1, marks: [] }, title: "share of the light", up: { from: 0, to: 1, marks: [0, 0.25, 0.5, 0.75, 1], text: (v) => `${100 * v}%` } });
  rows.forEach(([name, share], i) => {
    const [a, b] = [X((i + 0.2) * step), X((i + 0.8) * step)];
    c.fillStyle = name === "lost" ? theme.soft : theme.apart[2];
    c.fillRect(a, Y(share), b - a, Y(0) - Y(share));
    words(c, name, (a + b) / 2, Y(0) + 16, theme.ink, { align: "center", size: 11 });
    words(c, share > 0.995 ? "100%" : share < 0.001 ? "0" : `${(100 * share).toFixed(share < 0.1 ? 1 : 0)}%`, (a + b) / 2, Math.max(Y(share) - 6, box[1] + 12), share > 0.93 ? theme.paper : theme.soft, { align: "center", size: 11 });
  });
}
const PLOTS = { shapes, colours, shares };

export function draw(c, state) {
  const all = places(state);
  cut(c, state, all.map, all.small);
  end(c, state, all.face, all.small);
  PLOTS[state.params.plot](c, state, all.plot);
}

const hand = {
  cursor: "default",
  scroll: "free",
  /** Takes hold of the spot, of the edge of the core, of the wavelength on a plot, or of the distance. */
  down(p, state, view) {
    const { keep, params } = state, all = places(state), [x, y, s] = all.face, k = s / 2 / VIEW, near = p.touch ? 24 : 14;
    const middle = [x + s / 2, y + s / 2], close = (u, v) => Math.hypot(p.x - u, p.y - v) < near;
    keep.held = close(middle[0] + k, middle[1]) ? "radius"
      : within(p, all.face) ? (params.light === "spot" ? "offset" : null)
      : within(p, all.plot, 8) && keep.pick ? "nm" : within(p, all.map, 6) ? "time" : null;
    if (!keep.held) return false;
    keep.from = { x: p.x, y: p.y, params, k };
    return keep.held === "radius" ? undefined : hand.move(p, state, view);
  },
  move(p, state, view) {
    const { keep } = state, { from, held } = keep, all = places(state), { min, max } = view.demo.params[held] ?? {};
    const to = (v) => view.set({ [held]: +Math.min(Math.max(v, min), max).toPrecision(3) });
    if (held === "radius") to(from.params.radius * (1 + (p.x - from.x) / from.k));
    else if (held === "offset") { const [, y, s] = all.face, v = ((y + s / 2 - p.y) / from.k) * from.params.radius; to(Math.abs(v) < 0.06 * from.params.radius ? 0 : v); }
    else if (held === "nm") { const v = keep.pick(p.x); if (v) view.set({ nm: Math.round(Math.min(Math.max(v, min), max)) }); }
    else if (held === "time") { view.pause(); view.seek(((p.x - all.map[0]) / all.map[2]) * state.frame.length); }
  },
  up(p, { keep }) { keep.held = null; },
  cancel(p, { keep }) { keep.held = null; },
};

const line = { radius: 4.1, aperture: 0.12, nm: 1550, light: "spot", mode: "LP01", width: 5.2, offset: 0, long: 2, colour: "phase", plot: "shapes" };
const some = { ...line, nm: 850, width: 3.5, offset: 2.2, long: 4, colour: "power" };
const percent = (v) => `${(100 * v).toFixed(v > 0.9995 ? 0 : v > 0.99 || v < 0.1 ? 1 : 0)}%`;

export default define({
  name: "fibre",
  title: "Optical fibre",
  line: "Send light into a thread of glass. How thick it is decides how many patterns fit.",
  backends: ["js"],
  shape: "desk",
  params: {
    light: choice("What is sent in", [["spot", "A round spot"], ["mode", "One pattern (mode)"]], "spot", { brings: (v) => (v === "mode" ? { long: 1, colour: "phase" } : { long: 4, colour: "power" }), help: "A laser makes a round spot, which the fibre splits over its patterns. A pattern sent in alone keeps its shape." }),
    mode: choice("Pattern", MODES, "LP01", { when: (p) => p.light === "mode", help: "The first number counts the lines through the middle where the light is dark, the second its bright rings. LP₀₁ fits into every fibre." }),
    offset: range("Spot off the middle", [-12, 12, 0.1], some.offset, { exact: true, when: (p) => p.light === "spot", unit: "μm", help: "Drag the orange dot. A spot off the middle feeds the lopsided patterns too, and then the light swings from side to side." }),
    width: range("Radius of the spot", [1, 15, 0.1], some.width, { exact: true, when: (p) => p.light === "spot", unit: "μm", help: "Where its power has fallen to 1/e², about 14%. Least is lost where the spot looks like the pattern." }),
    nm: range("Wavelength", [500, 2000, 1], some.nm, { exact: true, unit: "nm", help: "In vacuum. Shorter waves see a fibre as thicker, so more patterns fit. Drag it on the plot." }),
    radius: range("Radius of the core", [1, 10, 0.05], some.radius, { exact: true, unit: "μm", help: "Drag the edge of the core. The cladding around it is taken as endless." }),
    aperture: range("Numerical aperture", [0.08, 0.22, 0.001], some.aperture, { exact: true, help: "√(n₁² − n₂²): how much denser the glass of the core is. It is also the sine of the widest angle at which light is taken in." }),
    plot: choice("Plot", [["shapes", "Which patterns fit"], ["shares", "Share of each"], ["colours", "Dispersion"]], "shapes", { look: true, help: "b tells how much a pattern feels the core. Dispersion is how much later a wavelength arrives that is one nanometre longer." }),
    colour: choice("Colour", [["power", "Power"], ["phase", "Phase too"]], "power", { look: true, help: "With phase, the hue turns once for each wave by which the light falls behind a wave in the cladding." }),
    long: range("Length shown", [0.1, 20, 0.1], some.long, { advanced: true, log: true, unit: "mm", exact: true, note: "It is drawn far shorter than it is: the core is some hundred times thinner than this. At most 60 turns of phase are shown.", help: "How much of the fibre the picture holds." }),
  },
  presets: {
    "Spot off the middle": some,
    "Spot in the middle": { ...some, offset: 0, width: 2.2 },
    "Telecom fibre, 1550 nm": line,
    "The same fibre, 1310 nm": { ...line, nm: 1310, width: 4.6 },
    "Phase of LP₀₁": { ...line, light: "mode", long: 1.5 },
    "LP₁₁": { ...line, light: "mode", mode: "LP11", nm: 850, long: 1 },
    "LP₂₁": { ...line, light: "mode", mode: "LP21", nm: 633, radius: 5, long: 0.6 },
    "Thick core, many patterns": { ...some, radius: 10, aperture: 0.2, nm: 850, offset: 5, width: 3, long: 2 },
    "Where dispersion is zero": { ...line, nm: 1298, plot: "colours" },
  },
  clock: { unit: "mm", along: true, step: 0.005, pace: (p, sim) => sim.end / 12, rest: 0.8 },
  still: 0.62,
  hint: "Drag the orange dot to move the spot, or the edge of the core.",
  simulate: (params) => new Fibre(params),
  pictures: {
    stage: canvas(draw, { hand, label: "A glass fibre cut along its middle with the light in it, the light across it at the place that it has reached, and a plot. Drag the spot, the edge of the core, or the wavelength on the plot." }),
  },
  readings: ({ t, V, core, cladding, shares, held, facts, chosen, length }, p) => ({
    distance_mm: t, length_mm: length, V, core_index: core, cladding_index: cladding, patterns: shares.length, caught: held, index: chosen?.index ?? null, in_core: chosen?.inCore ?? null,
    mode_field_diameter_um: facts.field * 1e6, effective_area_um2: facts.area * 1e12, kerr_per_W_km: kerr(facts.area, p.nm * 1e-9) * 1e3,
    group_index: facts.dispersion.groupIndex, beta2_ps2_per_km: facts.dispersion.beta2 * 1e27, beta3_ps3_per_km: facts.dispersion.beta3 * 1e39, D_ps_per_nm_km: facts.dispersion.D * 1e6,
  }),
  tell({ V, shares, held, splits, facts, chosen, length }, p) {
    const alone = shares.length === 1, longest = (TAU * p.radius * 1e3 * p.aperture) / ONE, name = `LP${sub(p.mode.slice(2))}`, spotted = p.light === "spot";
    const story = !spotted ? (!chosen ? `${name} doesn't fit. It starts at V = ${three(STARTS[p.mode])}, which for this core is light of ${Math.round((TAU * p.radius * 1e3 * p.aperture) / STARTS[p.mode])} nm.`
      : `${name} alone keeps its shape all the way. ${percent(chosen.inCore)} of its power is in the core, and the rest travels in the glass beside it.`)
      : held < 0.3 ? `The spot hardly meets the core. ${percent(1 - held)} of it is lost into the cladding.`
      : alone ? `Only one pattern fits, so the light comes out in the same shape however it goes in. ${percent(1 - held)} of this spot doesn't match it and is lost.`
      : splits < 2 ? `${shares.length} patterns fit, but this spot feeds only one of them.`
      : Math.abs(p.offset) < 0.01 ? `The spot splits over ${splits} round patterns. They travel at different speeds, so the light draws together and spreads again.`
      : `The spot splits over ${splits} patterns. They travel at different speeds, so they fall in and out of step and the light swings from side to side.`;
    return {
      story,
      figure: spotted ? [percent(held), "of the light is caught"] : chosen ? [percent(chosen.inCore), "of the power is in the core"] : ["no light", "travels in this pattern"],
      rows: [
        ["V number", three(V)],
        ["Patterns that fit", String(shares.length)],
        ["Only one fits beyond", `${Math.round(longest)} nm`],
        [`Index of ${name}`, chosen ? chosen.index.toFixed(5) : null],
        ["Width of LP₀₁", V > 1 ? `${three(facts.field * 1e6)} μm` : "wider than the picture"],
        ["Dispersion of LP₀₁", `${three(facts.dispersion.D * 1e6)} ps/(nm km)`],
        ["Time through this piece", `${three((facts.dispersion.groupIndex * length * 1e-3) / C * 1e12)} ps`],
      ],
    };
  },
  explains: {
    "V number": "2π times the core's radius times the aperture, over the wavelength. It alone decides how many patterns fit.",
    "Patterns that fit": "LP patterns with their start below V. Each with lines through the middle fits in two directions, and every one in two polarisations.",
    "Only one fits beyond": "The cutoff of LP₁₁: with longer waves than this, LP₀₁ is the only one left.",
    "Index of": "How much slower its crests run than light in vacuum. It lies between the indices of the cladding and the core.",
    "Width of": "Mode field diameter by Petermann's second definition, as makers of fibre give it.",
    "Dispersion of": "How many picoseconds later a wavelength one nanometre longer arrives after a kilometre. Below zero it arrives earlier.",
    "Time through": "For a short pulse in LP₀₁ over the length shown.",
  },
  words: [STORY, "Drag the spot, the edge of the core, or the wavelength on the plot. Drag along the fibre to look at another place."],
  notes: [
    ["How glass holds light", "The core has a slightly higher index than the cladding around it. Light that meets the edge at a small angle is turned back, all of it. As in a metal pipe only waves that fit across the core can go on, but here they reach a little into the cladding, where they fall off without carrying anything away."],
    ["How many patterns fit", "All of it hangs on V = 2πa NA/λ, with a the radius of the core, NA its numerical aperture and λ the wavelength. Below V = 2.405, the first zero of the Bessel function J₀, only LP₀₁ is left. Fibres for long distances are made so. LP₀₁ itself never stops, unlike the first pattern in a metal pipe, but below V of about 1 it hardly holds to the core."],
    ["Why the light swings", "Each pattern has its own index, between those of the two glasses, so two of them go out of step and come back after λ divided by the difference. What you see is their sum. In a long fibre the patterns also arrive at different times, which smears a signal, and that is the reason to let only one of them in."],
    ["What the colours mean", "Brightness is power. With phase on, the hue is the phase against a wave in the cladding glass, and it turns once for each wavelength that the light falls behind it. Against the light itself the picture would be a blur: there are some thousand waves in a millimetre."],
    ["Dispersion", "Glass slows short waves more than long ones, and the pattern reaches further out for long waves. Together they decide how a pulse spreads. Near 1300 nm the two cancel for a fibre like this one. At 1550 nm, where glass is clearest, about 17 ps for each nanometre and kilometre are left."],
    ["How it is worked out", "The patterns are the LP modes of a step index: Bessel functions inside and outside, joined at the edge, which gives one equation for each, solved to the last digit. The spot is split over them by its overlap with each. The dispersion comes from the wavenumber at seven frequencies with the index of fused silica by Malitson. The glass of the core is taken as the same with the numerical aperture on top, equal at all wavelengths."],
    ["What it was checked against", "SymPy with mpmath and a second program in Rust for the patterns, the exact fundamental wave without the assumption that the two glasses are nearly alike, and the data sheet of a standard telecom fibre: its width at 1310 and 1550 nm and its dispersion. Lean proves the identities that the formulas rest on."],
    ["What is left out", "The two glasses are taken as nearly alike, which changes the index by less than 0.0001 here. Nothing is lost to absorption or to bends, and the cladding has no end. The light that the fibre doesn't catch is not drawn: really it leaves through the cladding over the first millimetres. The glass that makes a core denser also shifts its dispersion a little, so a real fibre of this kind has its zero between 1304 and 1324 nm, and not at 1298."],
  ],
});

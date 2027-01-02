// A beam of any shape on the end of a fibre, dirt in its way, a graded core, and glass that keeps polarisation.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SHAPES, beam, tabulate, take, veil } from "../js/beam.js";
import { dispersion, fibre, first, groupIndex, launch, lone, patterns, pressed, spot, travel } from "../js/fibre.js";
import { run } from "../labs/guided/index.js";

const reference = JSON.parse(readFileSync(new URL("./reference/guided.json", import.meta.url)));
const um = 1e-6, near = (a, b, limit, what = "") => assert.ok(Math.abs(a - b) <= limit, `${what} ${a} and ${b}`), close = (a, b, limit, what) => near(a / b, 1, limit, what);
const sum = (list) => list.reduce((s, v) => s + v, 0), share = ({ c, s }) => c[0] ** 2 + c[1] ** 2 + s[0] ** 2 + s[1] ** 2;

test("every beam has power 1, wherever its focus is", () => {
  for (const shape of SHAPES) for (const focus of [0, 40 * um]) {
    const it = beam({ shape, waist: [3 * um, 2 * um], turn: 0.5, at: [um, -um], tilt: [0.05, -0.02], focus, wavelength: um }), count = 300, d = (2 * it.half) / count, out = [0, 0];
    let power = 0;
    for (let i = 0; i < count; i++) for (let j = 0; j < count; j++) { it.light(um - it.half + (i + 0.5) * d, -um - it.half + (j + 0.5) * d, out); power += (out[0] ** 2 + out[1] ** 2) * d * d; }
    near(power, 1, 2e-7, shape);
  }
  for (const wrong of [{ shape: "star" }, { waist: [0, 1] }, { tilt: [NaN, 0] }]) assert.throws(() => beam({ waist: [um, um], wavelength: um, ...wrong }), RangeError);
});

/** The share of a Gaussian beam that a Gaussian pattern of field radius g takes up, from the integral of a product of two of them, for one of the two directions. */
function overlap({ waist, focus, wavelength, at, tilt }, g) {
  const range = (Math.PI * waist ** 2) / wavelength, w = waist * Math.hypot(1, focus / range), k = (2 * Math.PI) / wavelength;
  const A = [1 / w ** 2, (-k * focus) / (2 * (focus ** 2 + range ** 2))], S = [A[0] + 1 / g ** 2, A[1]], p = k * Math.sin(tilt);
  // exp(−A(x−at)² − ip(x−at) − x²/g²): the exponent at its turning point, (2A·at − ip)²/4S − A·at² + ip·at
  const [a, b] = [2 * A[0] * at, 2 * A[1] * at - p], [c, d] = [a * a - b * b, 2 * a * b], size = S[0] ** 2 + S[1] ** 2;
  return (2 / (w * g) / Math.sqrt(size)) * Math.exp(2 * ((c * S[0] + d * S[1]) / (4 * size) - A[0] * at * at));
}
test("a Gaussian beam that is off, tilted and out of focus couples as the closed form has it", () => {
  const radius = 4 * um, g = 5 * um, glass = { l: 0, norm: g ** 2 / (4 * radius ** 2), at: (R) => Math.exp(-((R * radius) ** 2) / g ** 2) }, table = tabulate([glass], { reach: 6 });
  for (const [a, b, x, y, side, up, focus] of [[5, 5, 0, 0, 0, 0, 0], [5, 5, 2, 0, 0, 0, 0], [5, 5, 0, 0, 0, 0.05, 0], [5, 5, 0, 0, 0, 0, 80], [4, 7, 1, -2, 0.03, -0.04, -60], [3, 3, -3, 1, -0.06, 0.02, 30]]) {
    const at = [x * um, y * um], its = { waist: [a * um, b * um], at, tilt: [side, up], focus: focus * um, wavelength: 1.55 * um };
    const { amounts: [one], passed } = take(table, { radius }, beam(its), { at, cells: 160 });
    const should = [0, 1].map((i) => overlap({ waist: its.waist[i], focus: its.focus, wavelength: its.wavelength, at: at[i], tilt: its.tilt[i] }, g));
    near(share(one), should[0] * should[1], 2e-5, `${[a, b, x, y, side, up, focus]}`);
    assert.equal(passed, 1);
  }
});

test("the grid gives what the integral by rings does, and what mpmath has for a tilt and a focus", () => {
  for (const [radius, aperture, nm, width, offset, limit] of [[4.1, 0.12, 1550, 5.2, 0, 2e-5], [4.1, 0.12, 850, 3.5, 2.2, 2e-5], [10, 0.2, 850, 3, 5, 2e-4]]) {
    const f = fibre({ radius: radius * um, aperture, wavelength: nm * 1e-9 }), all = patterns(f.V), rings = launch(all, f, { width: width * um, offset: offset * um }), at = [0, offset * um];
    const { amounts } = take(tabulate(all, { reach: 3.6 }), f, beam({ waist: [width * um, width * um], at, wavelength: f.wavelength }), { at });
    amounts.forEach(({ c, s }, i) => { near(c[0], rings[i], limit, all[i].name); near(Math.hypot(c[1], ...s), 0, 1e-12, all[i].name); });
  }
  for (const row of reference.beams) {
    const f = fibre({ radius: row.radius * um, aperture: row.aperture, wavelength: row.wavelength * 1e-9 }), all = patterns(f.V), tilt = (row.tilt * Math.PI) / 180;
    const { amounts } = take(tabulate(all, { reach: 9, count: 1600 }), f, beam({ waist: [row.width * um, row.width * um], tilt: [0, tilt], focus: row.focus * um, wavelength: f.wavelength }), { at: [0, 0], cells: 260 });
    for (const { name, power } of row.taken) near(share(amounts[all.findIndex((it) => it.name === name)]), power, 3e-5, `${name} ${row.tilt}° ${row.focus} μm`);
  }
});

test("lobes and a ring feed the patterns that look like them", () => {
  const f = fibre({ radius: 4.1 * um, aperture: 0.12, wavelength: 850e-9 }), all = patterns(f.V), table = tabulate(all, { reach: 3.6 }), i = all.findIndex(({ name }) => name === "LP11");
  const fed = (spec) => take(table, f, beam({ waist: [3 * um, 3 * um], wavelength: f.wavelength, ...spec }), { at: [0, 0] }).amounts;
  const upright = fed({ shape: "lobes", turn: Math.PI / 2 }), level = fed({ shape: "lobes" }), twist = fed({ shape: "ring" });
  assert.ok(share(upright[i]) > 0.9 && share(upright[0]) < 1e-20);
  near(Math.hypot(...upright[i].s), 0, 1e-12);
  near(Math.hypot(...level[i].c), 0, 1e-12);
  near(share(level[i]), share(upright[i]), 1e-12);
  // Its two directions are equally strong and a quarter of a turn apart, so the twist stays.
  const { c, s } = twist[i];
  near(Math.hypot(...c), Math.hypot(...s), 1e-12);
  near(c[0] * s[0] + c[1] * s[1], 0, 1e-12);
});

test("dust stops what falls on it and grease stops nothing", () => {
  const f = fibre({ radius: 4.1 * um, aperture: 0.12, wavelength: 1550e-9 }), table = tabulate(patterns(f.V), { reach: 3.6 }), w = 5 * um, its = beam({ waist: [w, w], wavelength: f.wavelength });
  const clean = take(table, f, its, { at: [0, 0] });
  for (const r of [1, 2.5, 5]) {
    const { passed, amounts } = take(table, f, its, { at: [0, 0], dirt: veil([{ kind: "dust", x: 0, y: 0, r: r * um }], f.wavelength), cells: 240 });
    near(passed, Math.exp((-2 * (r * um) ** 2) / w ** 2), 4e-3, `${r}`);
    assert.ok(share(amounts[0]) < passed);
  }
  const { passed, amounts } = take(table, f, its, { at: [0, 0], dirt: veil([{ kind: "grease", x: um, y: 0, r: 6 * um }], f.wavelength) });
  near(passed, 1, 1e-12);
  assert.ok(share(amounts[0]) < share(clean.amounts[0]) - 0.01);
  assert.equal(veil([], f.wavelength), null);
});

test("the patterns of a graded core agree with mpmath, and so does the time that each takes", () => {
  for (const row of reference.graded) {
    const f = fibre({ radius: row.radius * um, aperture: row.aperture, wavelength: row.wavelength * 1e-9, graded: true }), all = patterns(f.V, true), what = `${row.radius} μm`;
    close(f.V, row.V, 4e-15, what);
    for (const { name, start, u, b, group } of row.patterns) {
      const it = all.find((one) => one.name === name);
      near(it.cutoff, start, 1e-11, name);
      close(it.u, u, 1e-10, name);
      close(it.b, b, 1e-9, name);
      near(groupIndex(it, f), group, 1e-9, name);
      assert.equal(lone(f.V, it.l, it.m, true).u, it.u);
    }
  }
});

test("a graded core brings all patterns in at nearly the same time, and a plain one does not", () => {
  const its = { radius: 25 * um, aperture: 0.2, wavelength: 850e-9 }, late = (graded) => { const f = fibre({ ...its, graded }); return patterns(f.V, graded).map((it) => groupIndex(it, f)); }, [bowl, step] = [late(true), late(false)];
  const width = (list) => Math.max(...list) - Math.min(...list);
  assert.ok(width(step) > 8 * width(bowl));
  close(width(step), its.aperture ** 2 / 2 / fibre(its).cladding, 0.1); // what rays say: n₁ − n₂
  assert.ok(Math.abs(step.length / bowl.length - 2) < 0.03); // half as many fit
  // Well inside, b is that of an endless parabola.
  const f = fibre({ ...its, graded: true });
  for (const { l, m, b } of patterns(f.V, true).slice(0, 10)) near(b, 1 - (2 * (2 * m + l - 1)) / f.V, 1e-7);
});

test("the group index from the pattern is the one from the slope of the wavenumber", () => {
  for (const its of [{ radius: 4.1 * um, aperture: 0.12, wavelength: 1550e-9 }, { radius: 6 * um, aperture: 0.14, wavelength: 1310e-9, graded: true }]) {
    const f = fibre(its);
    near(groupIndex(first(f.V, its.graded), f), dispersion(its).groupIndex, 1e-10);
  }
});

test("the fibres of the lab are like those of the data sheets", () => {
  const at = (kind) => { const it = run("fibre", { kind }); return it.demo.tell(it.frame, it.params) && { ...it.readings, rows: Object.fromEntries(it.demo.tell(it.frame, it.params).rows) }; };
  const panda = at("panda"), red = at("visible");
  near(panda.mode_field_diameter_um, 10.5, 0.5); // Corning PANDA PM 1550, cutoff 1300 to 1440 nm, beat length 3 to 5 mm
  near(parseFloat(panda.rows["Only one fits beyond"]), 1370, 70);
  near(panda.beat_mm, 4, 1);
  near(red.mode_field_diameter_um, 4.5, 0.5); // PM 630: cutoff 520 to 620 nm
  near(parseFloat(red.rows["Only one fits beyond"]), 570, 50);
  assert.equal(at("telecom").beat_mm, null);
  const f = fibre({ radius: 25 * um, aperture: 0.2, wavelength: 850e-9, graded: true }), lp = first(f.V, true);
  assert.ok(travel(lp, f).index < f.core && spot(lp, f).field > 10 * um);
});

test("rods keep the polarisation that lies along them, and a plain fibre under the same pressure does not", () => {
  const stay = (params) => { const it = run("fibre", { light: "mode", plot: "polarisation", long: 100, push: 0.8, ...params }), { state } = it.frame; return Math.min(...Array.from({ length: state.length / 3 }, (_, i) => (1 + sum([0, 1, 2].map((k) => state[3 * i + k] * state[k]))) / 2)); };
  assert.ok(stay({ kind: "panda", pol: 0 }) > 0.98 && stay({ kind: "panda", pol: 90 }) > 0.98);
  assert.ok(stay({ kind: "telecom", pol: 0 }) < 0.5);
  near(stay({ kind: "panda", pol: 45, push: 0 }), 0, 1e-3); // between the two it beats all the way
  near(stay({ kind: "telecom", push: 0 }), 1, 1e-12);
  const it = run("fibre", { light: "mode", kind: "panda", pol: 30, long: 20 }), before = it.frame.now;
  it.seek(4);
  it.frame.now.forEach((v, i) => near(v, before[i], 2e-3)); // one beat on it is as it was
  for (const v of it.frame.state) assert.ok(Math.abs(v) <= 1 + 1e-9);
  near(pressed(1000), 6.84e-5, 1e-7);
});

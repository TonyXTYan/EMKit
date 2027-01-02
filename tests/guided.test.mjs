import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { burst, guided } from "@tonyxtyan/emkit/burst";
import { dispersion, fibre, first, fundamental, kerr, launch, lone, patterns, silica, spot, travel } from "@tonyxtyan/emkit/fibre";
import { waveguideMode } from "@tonyxtyan/emkit/modes";
import { demos, run, still } from "@tonyxtyan/emkit/labs/guided";
import { ladder } from "../labs/guided/waveguide.js";
import { read } from "../labs/kit/given.js";
import { needs } from "../labs/tools/native.mjs";
import { bounded, part } from "../labs/tools/pages/explained.mjs";

const reference = JSON.parse(readFileSync(new URL("reference/guided.json", import.meta.url), "utf8"));
const close = (a, b, limit, what = "") => assert.ok(Math.abs(a - b) <= limit * Math.max(Math.abs(b), 1e-300), `${what} ${a} and ${b}`);
const near = (a, b, limit, what = "") => assert.ok(Math.abs(a - b) <= limit, `${what} ${a} and ${b}`);

test("rectangular guides agree with SymPy in cutoff, wavenumber, wavelength and both velocities", () => {
  for (const { width, height, fill, mode: name, frequency, ...its } of reference.guides) {
    const mode = waveguideMode({ width: width / 1e3, height: height / 1e3, eps: fill, polarisation: name.slice(0, 2), m: +name[2], n: +name[3], frequency: frequency * 1e9 });
    const at = `${name} ${frequency} GHz`, going = guided(mode.cutoff / (frequency * 1e9));
    close(mode.cutoff / 1e9, its.cutoff, 1e-14, at);
    assert.equal(mode.regime === "propagating", its.travels, at);
    close(Math.abs(mode.beta[its.travels ? 0 : 1]), its.beta, 2e-14, at);
    if (!its.travels) {
      assert.deepEqual([going.phase, going.group, going.wavelength], [null, null, null], at);
      close(going.decay / ((mode.speed / (frequency * 1e9))), its.beta, 2e-14, at);
      continue;
    }
    close(mode.groupVelocity / mode.speed, its.group, 2e-14, at);
    close(going.group, its.group, 2e-14, at);
    close(going.phase, its.phase, 2e-14, at);
    close(going.wavelength * (mode.speed / (frequency * 1e9)) * 1e3, its.wavelength, 2e-14, at);
    close(going.group * going.phase, 1, 4e-16, at);
  }
});

test("published cutoffs of standard guides", () => {
  // EIA WR numbers: the inside width in hundredths of an inch. Cutoffs as the makers' tables round them, in GHz.
  for (const [width, height, cutoff] of [[22.86, 10.16, 6.557], [109.22, 54.61, 1.372], [72.136, 34.036, 2.078], [7.112, 3.556, 21.077], [15.799, 7.899, 9.488]])
    near(ladder({ width, height, fill: 1 }, 60)[0].cutoff, cutoff, 6e-4, `${width} mm`);
});

test("a burst agrees with the integral over its frequencies, above, at and below cutoff", () => {
  for (const { ratio, cycles, z, t, re, im } of reference.bursts) {
    const [[a, b]] = burst({ ratio, cycles, span: 60 }).at(z, [t]);
    near(a, re, 1e-11, `ratio ${ratio}`);
    near(b, im, 1e-11, `ratio ${ratio}`);
  }
});

test("a long burst keeps to the group velocity while its crests go at the phase velocity", () => {
  const ratio = 0.8, { group, phase } = guided(ratio), it = burst({ ratio, cycles: 40, span: 260 });
  const times = Array.from({ length: 4001 }, (_, i) => 70 + i / 20), peak = (z) => {
    const size = it.at(z, times).map((v) => Math.hypot(...v)), i = size.indexOf(Math.max(...size));
    const [a, b, c] = [size[i - 1], size[i], size[i + 1]];
    return times[i] + ((a - c) / (2 * (a - 2 * b + c))) / 20;
  };
  close(20 / (peak(30) - peak(10)), group, 2e-3); // what is left is the burst's own width in frequency
  // The phase of the field at the burst's middle, over a hundredth of a wavelength.
  const [[a, b]] = it.at(20, [it.start + 20 / group]), [[c, d]] = it.at(20.01, [it.start + 20 / group]);
  close((2 * Math.PI * 0.01) / (Math.atan2(b, a) - Math.atan2(d, c)), phase, 2e-3);
});

test("a burst goes in as it was asked for, and nothing else is accepted", () => {
  const it = burst({ ratio: 0.5, cycles: 8, span: 40 });
  for (const t of [3, 15.2, 22.7]) {
    const [[a, b]] = it.at(0, [t]), u = t - it.start, size = Math.exp((-u * u) / (2 * it.s ** 2));
    near(a, size * Math.cos(2 * Math.PI * u), 1e-11);
    near(b, size * Math.sin(2 * Math.PI * u), 1e-11);
  }
  near(it.at(0, [it.start + 4])[0][0] ** 2 + it.at(0, [it.start + 4])[0][1] ** 2, 0.5, 1e-11, "half the power at half the width");
  const along = it.along(6, 7)(20);
  it.at(3, [20]).forEach(([a, b]) => { near(along.re[3], a, 1e-14); near(along.im[3], b, 1e-14); });
  assert.ok(burst({ ratio: 1.3, cycles: 10, span: 40 }).above < 1e-6);
  near(burst({ ratio: 1, cycles: 10, span: 40 }).above, 0.5, 1e-9);
  for (const wrong of [{ ratio: -1, cycles: 8, span: 9 }, { ratio: 0.5, cycles: 1, span: 9 }, { ratio: 0.5, cycles: 8, span: 0 }, { ratio: NaN, cycles: 8, span: 9 }]) assert.throws(() => burst(wrong), RangeError);
});

const glass = ({ radius, aperture, wavelength }) => ({ radius: radius * 1e-6, aperture, wavelength: wavelength * 1e-9 });

test("the patterns of a fibre agree with mpmath, and so do the width, the area and the dispersion of the first", () => {
  for (const row of reference.fibres) {
    const at = `${row.radius} μm, ${row.wavelength} nm`, its = glass(row), f = fibre(its), all = patterns(f.V), lp = first(f.V), { field, area } = spot(lp, f), d = dispersion(its);
    close(f.V, row.V, 4e-16, at);
    close(silica(its.wavelength), row.cladding, 4e-16, at);
    assert.equal(all.length, row.patterns.length, at);
    for (const { name, start, u, b } of row.patterns) {
      const it = all.find((one) => one.name === name);
      near(it.cutoff, start, 2e-14, name);
      close(it.u, u, 2e-15, name);
      close(it.b, b, 2e-14, name);
      close(it.u ** 2 + it.w ** 2, f.V ** 2, 1e-15, name);
      const { index } = travel(it, f);
      assert.ok(index > f.cladding && index < f.core, name);
      assert.equal(lone(f.V, it.l, it.m).u, it.u);
    }
    close(fundamental(f).b, row.vector, 1e-14, at);
    near(fundamental(f).index, travel(lp, f).index, 1e-4, at);
    close(lp.inCore, row.inCore, 1e-14, at);
    close(field * 1e6, row.field, 1e-14, at);
    close(area * 1e12, row.area, 1e-10, at);
    close(d.groupIndex, row.groupIndex, 1e-11, at);
    close(d.beta2 * 1e27, row.beta2, 1e-7, at);
    close(d.beta3 * 1e39, row.beta3, 1e-6, at);
  }
});

test("a fibre like the standard one has the width and the dispersion of its data sheet", () => {
  const at = (wavelength) => { const its = glass({ radius: 4.1, aperture: 0.12, wavelength }), f = fibre(its); return { f, ...spot(first(f.V), f), ...dispersion(its) }; };
  near(at(1310).field * 1e6, 9.2, 0.4);
  near(at(1550).field * 1e6, 10.4, 0.5);
  near(at(1550).D * 1e6, 17, 1);
  near(at(1310).groupIndex, 1.4676, 6e-4);
  near(at(1550).groupIndex, 1.4682, 6e-4);
  assert.ok(at(1290).D < 0 && at(1310).D > 0);
  assert.equal(patterns(at(1310).f.V).length, 1); // its cable cutoff is at most 1260 nm, and this one's 1285 nm in theory
  near(kerr(at(1550).area, 1550e-9) * 1e3, 1.3, 0.1); // W⁻¹km⁻¹
});

test("a spot splits over the patterns as mpmath has it, and no fibre catches more than there is", () => {
  for (const { taken, width, offset, ...row } of reference.spots) {
    const f = fibre(glass(row)), all = patterns(f.V), amounts = launch(all, f, { width: width * 1e-6, offset: offset * 1e-6 });
    for (const { name, amount } of taken) near(amounts[all.findIndex((it) => it.name === name)], amount, 1e-13, name);
  }
  const f = fibre(glass({ radius: 10, aperture: 0.22, wavelength: 500 })), all = patterns(f.V);
  for (const [width, offset] of [[2, 5], [1, 0], [1, 9], [15, 12], [3, -2]]) {
    const held = launch(all, f, { width: width * 1e-6, offset: offset * 1e-6 }).reduce((sum, v) => sum + v * v, 0);
    assert.ok(held > 0 && held <= 1 + 1e-12, `${width} ${offset}: ${held}`);
  }
  near(launch(all, f, { width: 2e-6, offset: 5e-6 }).reduce((sum, v) => sum + v * v, 0), 1, 1e-5);
});

test("a fibre takes no nonsense", () => {
  for (const wrong of [{ radius: 0, aperture: 0.1, wavelength: 1e-6 }, { radius: 1e-6, aperture: -1, wavelength: 1e-6 }, { radius: 1e-6, aperture: 0.1, wavelength: 9e-6 }]) assert.throws(() => fibre(wrong), RangeError);
  assert.throws(() => patterns(0), RangeError);
  assert.throws(() => patterns(99), RangeError);
  assert.throws(() => lone(2.4, 1, 1), RangeError);
});

// --- the labs ---------------------------------------------------------------------------------------------------------------
/** Settings at the ends of their ranges and between them, the same ones each time. */
function* anywhere(demo, count) {
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < count; i++) {
    yield Object.fromEntries(Object.entries(demo.params).map(([name, p]) => {
      if (p.kind === "choice") return [name, p.options[Math.floor(random() * p.options.length)][0]];
      if (p.kind === "text") return [name, [p.value, "d12_-34_9~g0_0_80", "d0_0_400"][Math.floor(random() * 3)]];
      if (p.kind === "several") return [name, p.options.map(([one]) => one).filter(() => random() < 0.5).join("+") || "none"];
      const u = Math.min(1, Math.max(0, random() * 1.3 - 0.15));
      return [name, p.log ? p.min * (p.max / p.min) ** u : p.min + u * (p.max - p.min)];
    }));
  }
}
const COSTS = { pulse: 16 }; // a whole pulse is worked out for each
const finite = (value) => (typeof value === "number" ? Number.isFinite(value) : value === null || typeof value !== "object" || Object.values(value).every(finite));

test("each lab explains every setting, says what it leaves out, and has its examples in range", () => {
  for (const demo of demos) {
    for (const [name, p] of Object.entries(demo.params)) assert.ok(p.help?.length > 20, `${demo.name}: ${name} has no help`);
    assert.ok(bounded(demo), demo.name);
    assert.ok(demo.notes.some(([title]) => part(title) === "method"), demo.name);
    assert.ok(demo.hint.length <= 80, demo.name);
    for (const [title, params] of Object.entries(demo.presets)) {
      const { params: its } = run(demo.name, params);
      for (const [name, value] of Object.entries(params)) assert.equal(its[name], value, `${title}: ${name}`);
      for (const [name, p] of Object.entries(demo.params)) if (!(name in params)) assert.ok(p.when || name === "backend", `${title} leaves ${name} as it was`);
    }
    const rows = new Set(Object.values(demo.presets).flatMap((params) => run(demo.name, params)).flatMap((it) => demo.tell(it.frame, it.params).rows).map(([name]) => name));
    for (const name of rows) assert.ok(name === "Time" || Object.keys(demo.explains).some((start) => name.startsWith(start)), `${demo.name}: ${name} is not explained`);
  }
});

test("no setting breaks a lab, its picture or its words", () => {
  for (const demo of demos) for (const params of anywhere(demo, COSTS[demo.name] ?? 60)) {
    const it = run(demo.name, params), what = `${demo.name} ${JSON.stringify(params)}`;
    for (const part of [0, 0.37, 1]) {
      it.seek(part * it.end);
      assert.ok(finite(it.readings), what);
      const { story, figure, rows } = demo.tell(it.frame, it.params);
      assert.doesNotMatch([story, ...figure, ...rows.flat()].join(" "), /NaN|undefined|Infinity/, what);
    }
    const svg = still(demo.name, { params, width: 700, height: 440 }).replace(/base64,[^"]*/g, "");
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/, what);
  }
});

test("a changed setting gives the same picture as a start with it, and the wave goes on where it was", () => {
  for (const demo of demos) for (const params of anywhere(demo, COSTS[demo.name] ? 3 : 12)) {
    const moved = run(demo.name), fresh = run(demo.name, params), at = 0.4 * fresh.end;
    moved.set(params);
    for (const it of [moved, fresh]) it.seek(at);
    assert.deepEqual(moved.frame, fresh.frame, demo.name);
  }
  const it = run("waveguide");
  it.seek(7.3);
  it.set({ frequency: 11 });
  assert.equal(it.t, 7.3);
});

test("a link keeps what it says, and the scripts of a page are all there", () => {
  for (const demo of demos) {
    const { options, wrong } = read(demo, "?time=3&yaw=30&nonsense=1");
    assert.equal(options.time, 3);
    assert.equal(wrong.length, 1);
    assert.ok(needs(`labs/guided/${demo.name}.js`).has("labs/kit/define.js"));
  }
});

test("the walls and the frequency of the waveguide can be taken hold of, and the rest turns it", async () => {
  const { default: demo, places } = await import("../labs/guided/waveguide.js");
  const { hand } = demo.pictures.stage, it = run("waveguide"), size = { w: 1000, h: 720, room: 50 };
  const view = { demo, set: (params) => it.set(params), pause() {}, seek(t) { it.seek(t); } };
  const state = () => ({ frame: it.frame, params: it.params, keep, ...size });
  const keep = { frequency: (x, y) => 20 - y / 50 };
  const { cross: [x, y, w, h], plot, scene } = places(size);
  const k = Math.min(w / it.params.width, h / it.params.height), right = x + (w + k * it.params.width) / 2, middle = y + h / 2;
  assert.notEqual(hand.down({ x: right, y: middle }, state(), view), false);
  hand.move({ x: right - 20, y: middle }, state(), view);
  close(it.params.width, 22.86 - 40 / k, 5e-3);
  hand.up({}, state());
  assert.notEqual(hand.down({ x: plot[0] + 50, y: plot[1] + 60 }, state(), view), false);
  close(it.params.frequency, 20 - (plot[1] + 60) / 50, 5e-3);
  hand.up({}, state());
  assert.equal(hand.down({ x: scene[2] / 2, y: scene[3] / 2 }, state(), view), false);
});

test("the beam, its width, the core, the wavelength and the distance of the fibre can be taken hold of, and dirt dabbed on and wiped off", async () => {
  const { default: demo, places, specksOf } = await import("../labs/guided/fibre.js");
  const { hand } = demo.pictures.stage, it = run("fibre", { view: "cut" }), size = { w: 1000, h: 720, room: 50 }, keep = { pick: (x) => 2 * x };
  let paused = false;
  const view = { demo, set: (params) => it.set(params), pause() { paused = true; }, seek(t) { it.seek(t); } };
  const state = () => ({ frame: it.frame, params: it.params, keep, ...size });
  const { map, face: [x, y, s], plot } = places(state()), k = s / 2 / 2.4, middle = [x + s / 2, y + s / 2], a = it.params.radius;
  hand.down({ x: middle[0] - k, y: middle[1] - k / 2 }, state(), view);
  close(it.params.across, -a, 5e-3);
  close(it.params.offset, a / 2, 5e-3);
  hand.move({ x: middle[0], y: middle[1] + 1 }, state(), view);
  assert.deepEqual([it.params.across, it.params.offset], [0, 0]);
  hand.up({}, state());
  const edge = (k * it.params.width) / a; // the radius of the beam there, before the light comes to its focus it is the one that is set
  hand.down({ x: middle[0] + edge, y: middle[1] }, state(), view);
  hand.move({ x: middle[0] + 1.5 * edge, y: middle[1] }, state(), view);
  close(it.params.width, 5.25, 5e-3);
  hand.up({}, state());
  hand.down({ x: middle[0] + k * Math.SQRT1_2, y: middle[1] + k * Math.SQRT1_2 }, state(), view);
  hand.move({ x: middle[0] + 1.5 * k * Math.SQRT1_2, y: middle[1] + 1.5 * k * Math.SQRT1_2 }, state(), view);
  close(it.params.radius, 6.15, 5e-3);
  hand.up({}, state());
  hand.down({ x: plot[0] + 100, y: plot[1] + 50 }, state(), view);
  assert.equal(it.params.nm, Math.round(2 * (plot[0] + 100)));
  hand.up({}, state());
  hand.down({ x: map[0] + map[2] / 2, y: map[1] + 20 }, state(), view);
  assert.ok(paused);
  close(it.t, it.end / 2, 1e-9);
  hand.up({}, state());
  assert.equal(hand.down({ x: 5, y: 5 }, state(), view), false);
  it.set({ view: "solid" });
  assert.equal(hand.down({ x: map[0] + map[2] / 2, y: map[1] + 20 }, state(), view), false); // in 3D a drag there turns it
  const { face: [left, high, side] } = places(state()), u = left + side / 2, v = high + side / 2;
  it.set({ tool: "dust" });
  const before = it.readings.past_dirt;
  hand.down({ x: u, y: v }, state(), view);
  for (let i = 1; i < 30; i++) hand.move({ x: u + i, y: v }, state(), view);
  hand.up({}, state());
  assert.ok(specksOf(it.params.dirt).length > 2);
  assert.ok(it.readings.past_dirt < before - 0.01);
  it.set({ tool: "wipe" });
  hand.down({ x: u, y: v }, state(), view);
  for (let i = 1; i < 30; i++) hand.move({ x: u + i, y: v }, state(), view);
  assert.equal(it.params.dirt, "none");
});

test("the length and the power of the pulse and the distance can be taken hold of", async () => {
  const { default: demo, places } = await import("../labs/guided/pulse.js");
  const { hand } = demo.pictures.stage, it = run("pulse"), size = { w: 1000, h: 720, room: 50 }, [edge, peak] = [[300, 500], [200, 400]];
  const keep = { edge, peak, rise: (y) => 800 - y, broad: (x) => (x - 200) / 100 };
  const view = { demo, set: (params) => it.set(params), pause() {}, seek(t) { it.seek(t); } }, state = () => ({ frame: it.frame, params: it.params, keep, ...size });
  hand.down({ x: 302, y: 501 }, state(), view);
  hand.move({ x: 352, y: 540 }, state(), view);
  close(it.params.fwhm, 1.5, 1e-9);
  hand.up({}, state());
  hand.down({ x: 200, y: 400 }, state(), view);
  hand.move({ x: 210, y: 300 }, state(), view);
  close(it.params.power, 500, 1e-9);
  hand.up({}, state());
  const [[x, y, w, h]] = places(size).maps;
  hand.down({ x: x + w / 2, y: y + h / 4 }, state(), view);
  close(it.t, it.end / 4, 1e-9);
  hand.up({}, state());
  assert.equal(hand.down({ x: 2, y: 700 }, state(), view), false);
});

test("a sheet of triangles has no seams, keeps its colour, and lets what lies behind show through", async () => {
  const { lay } = await import("../labs/parts/sheet.js");
  const shade = Float32Array.from({ length: 3 * 101 }, (_, i) => [2 * Math.floor(i / 3), 40, 90][i % 3]), [w, h] = [40, 30], rgba = new Uint8ClampedArray(4 * w * h);
  const at = (x, y, v, own = 1) => [x, y, v, 1, own], read = (x, y) => [...rgba.subarray(4 * (y * w + x), 4 * (y * w + x) + 4)];
  // Two triangles that share a slanted edge, with the value rising from left to right.
  lay(rgba, w, h, Float32Array.from([at(5, 5, -1), at(35, 5, 1), at(35, 25, 1), at(5, 25, -1)].flat()), [0, 1, 2, 0, 2, 3], shade);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) assert.equal(read(x, y)[3], x >= 5 && x < 35 && y >= 5 && y < 25 ? 255 : 0, `${x}, ${y}`);
  for (let x = 5; x < 35; x++) near(read(x, 12)[0], (200 * (x + 0.5 - 5)) / 30, 1.5);
  // A half clear one in front of a full one.
  lay(rgba, w, h, Float32Array.from([at(0, 0, 1), at(80, 0, 1), at(0, 80, 1), at(0, 0, -1, 0.5), at(80, 0, -1, 0.5), at(0, 80, -1, 0.5)].flat()), [0, 1, 2, 3, 4, 5], shade);
  assert.deepEqual(read(10, 10), [100, 40, 90, 255]);
});

test("the guide has at least 24 points to a wave, so that its sheet and its curves are smooth", async () => {
  const { default: demo } = await import("../labs/guided/waveguide.js");
  for (const [name, preset] of Object.entries(demo.presets)) {
    const all = { ...Object.fromEntries(Object.entries(demo.params).map(([key, { value }]) => [key, value])), ...preset }, its = demo.simulate(all).frame();
    const waves = its.length / its.wave / (all.drive === "burst" ? 1 : its.going.wavelength ?? Infinity);
    assert.ok((its.field.length - 1) / Math.max(waves, 1) >= 24, `${name}: ${its.field.length} points for ${waves} waves`);
  }
});

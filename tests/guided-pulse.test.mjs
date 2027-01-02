// The pulse of labs/guided/pulse.js against what is known in closed form, and against finer grids and steps.
import assert from "node:assert/strict";
import test from "node:test";
import { demos } from "@tonyxtyan/emkit/labs/guided";
import { Pulse, glass as glassOf, solitonPower } from "../labs/guided/pulse.js";
import { defaults } from "../labs/kit/define.js";

const close = (a, b, limit, what = "") => assert.ok(Math.abs(a - b) <= limit * Math.max(Math.abs(b), 1e-300), `${what} ${a} and ${b}`);
const near = (a, b, limit, what = "") => assert.ok(Math.abs(a - b) <= limit, `${what} ${a} and ${b}`);
const pulse = (params, fine) => new Pulse({ ...defaults(demos.find(({ name }) => name === "pulse")), ...params }, fine);
const shape = (it, k = it.all.length - 1) => Array.from(it.all[k].re, (v, i) => v * v + it.all[k].im[i] ** 2);
const rms = (list, unit, middle = 0) => { let [a, b] = [0, 0]; list.forEach((v, i) => { a += v; b += v * ((i - list.length / 2) * unit - middle) ** 2; }); return Math.sqrt(b / a); };
const mean = (list, unit) => { let [a, b] = [0, 0]; list.forEach((v, i) => { a += v; b += v * (i - list.length / 2) * unit; }); return b / a; };

test("dispersion alone spreads a Gaussian pulse as the formula says, with a chirp and without", () => {
  for (const chirp of [0, 2, -2]) for (const nm of [1550, 1064]) {
    const it = pulse({ shape: "gauss", effects: "dispersion", chirp, nm, long: 40 }), { beta2 } = glassOf(it.params), x = (beta2 * 40) / it.T ** 2;
    close(rms(shape(it), it.dt), (it.T / Math.SQRT2) * Math.hypot(1 + chirp * x, x), 1e-6, `${nm} nm, chirp ${chirp}`);
    close(rms(it.all.at(-1).band, it.step), rms(it.all[0].band, it.step), 1e-6, "the spectrum stays");
  }
});

test("the Kerr effect alone keeps the shape and shifts the front down and the back up as the formula says", () => {
  const it = pulse({ shape: "gauss", effects: "kerr", power: 300, long: 30 }), { gamma } = glassOf(it.params), phi = gamma * 300 * 30;
  shape(it).forEach((v, i) => near(v, shape(it, 0)[i], 1e-3));
  it.seek(it.end);
  const { shift } = it.now, top = Math.max(...shift.slice(it.n / 2, it.n / 2 + Math.round((2 * it.T) / it.dt)));
  close(top, (Math.SQRT2 * Math.exp(-0.5) * phi) / it.T, 0.02); // −dφ/dt at its largest, at t = T₀/√2
  // The mean square width of the spectrum is exact for a Gaussian: 1/2 + 2φ²/(3√3), over T₀².
  close(rms(it.all.at(-1).band, it.step), Math.sqrt(0.5 + (2 * phi * phi) / (3 * Math.sqrt(3))) / it.T, 1e-5);
});

test("a soliton keeps its shape, and one of order 2 comes back after half π dispersion lengths", () => {
  const one = solitonPower({ ...pulse({}).params }), it = pulse({ power: one, long: 150 });
  near(it.order, 1, 1e-12);
  const [start, end] = [shape(it, 0), shape(it)];
  start.forEach((v, i) => near(end[i], v, 2e-3 * one));
  const period = ((Math.PI / 2) * it.T ** 2) / Math.abs(it.beta2), two = pulse({ power: 4 * one, long: period }), narrow = shape(two, 120);
  shape(two).forEach((v, i) => near(v, shape(two, 0)[i], 6e-3 * 4 * one));
  close(Math.max(...narrow), 16 * one, 5e-3); // four times the peak, halfway
  assert.equal(solitonPower({ ...it.params, nm: 1064 }), null);
});

test("Raman slides a soliton down in frequency as Gordon's formula says, and loss takes what it should", () => {
  const power = solitonPower({ ...pulse({ fwhm: 0.3 }).params }), it = pulse({ fwhm: 0.3, power, long: 60, effects: "dispersion+kerr+raman" }), { beta2 } = glassOf(it.params);
  const delay = 0.18 * ((2 * 12.2 ** 2 * 32) / (12.2 ** 2 + 32 ** 2)) * 1e-15, slide = (-8 * Math.abs(beta2) * delay * 60) / (15 * it.T ** 4);
  close(mean(it.all.at(-1).band, it.step), slide, 0.06);
  const lost = pulse({ effects: "dispersion+kerr+loss", fwhm: 20, power: 0.1277, long: 5e4 });
  close(lost.all.at(-1).energy / lost.energy, 0.1, 1e-9);
});

test("the steps and the grid of a pulse are fine enough in every example", () => {
  for (const [title, params] of Object.entries(demos.find(({ name }) => name === "pulse").presets)) {
    const [a, b] = [pulse(params), pulse(params, title === "It breaks up" ? 2 : 3)], fine = shape(b);
    assert.ok(!a.rough, title);
    let [off, all] = [0, 0];
    shape(a).forEach((v, i) => {
      const x = ((i - a.n / 2) * a.dt) / b.dt + b.n / 2, k = Math.floor(x), f = x - k, [p, q, r, s] = [-1, 0, 1, 2].map((j) => fine[k + j] ?? 0);
      const there = q + (f * (r - p + f * (2 * p - 5 * q + 4 * r - s + f * (3 * (q - r) + s - p)))) / 2;
      off += (v - there) ** 2;
      all += there ** 2;
    });
    assert.ok(Math.sqrt(off / all) < 1e-2, `${title}: ${Math.sqrt(off / all)}`);
  }
});

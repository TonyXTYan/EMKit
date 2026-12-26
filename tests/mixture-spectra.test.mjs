import assert from "node:assert/strict";
import test from "node:test";
import { spectrum } from "../js/spectrum.js";
import { samples } from "../labs/parts/samples.js";

const pairs = samples.flatMap((a, i) => samples.slice(i + 1).map(b => [a, b]));
const combined = (a, b) => [...a.groups, ...b.groups].sort((x, y) => y.ppm - x.ppm);

// These teaching shifts have 0.01 ppm steps, J has 0.1 Hz steps and the
// fields are multiples of 100 MHz. Enumerate neighbour orientations in
// exact 0.05 Hz units. Equal-frequency lines contribute to the same bin.
function reference(groups, mhz) {
  const bins = new Map();
  for (const { ppm, h, n, j } of groups) {
    let offsets = [Math.round(100 * ppm) * (mhz / 5)];
    const half = Math.round(10 * j);
    for (let k = 0; k < n; k++) offsets = offsets.flatMap(v => [v - half, v + half]);
    for (const v of offsets) bins.set(v, (bins.get(v) ?? 0) + h / offsets.length);
  }
  return bins;
}

test("every equimolar pair gives a distinct spectrum after coincident lines merge", t => {
  let hz = 0, area = 0;
  for (const mhz of [200, 400, 600]) {
    const seen = new Map();
    for (const [a, b] of pairs) {
      const name = `${a.id} + ${b.id}`;
      const groups = combined(a, b);
      const model = spectrum(groups, mhz);
      const bins = new Map();
      for (const line of model.lines) {
        const key = Math.round(line.ppm * mhz * 20);
        hz = Math.max(hz, Math.abs(line.ppm * mhz - key / 20));
        bins.set(key, (bins.get(key) ?? 0) + line.area);
      }
      assert.deepEqual(bins, reference(groups, mhz), name);
      const total = groups.reduce((n, g) => n + g.h, 0);
      area = Math.max(area, Math.abs(model.integral(-Infinity) - total));
      // Neither the identities of the contributors nor absolute gain are observable.
      const signature = JSON.stringify([...bins].map(([key, h]) => [key, h / total]));
      assert.ok(!seen.has(signature), `${name} matches ${seen.get(signature)} at ${mhz} MHz`);
      seen.set(signature, name);
    }
    assert.equal(seen.size, 378);
  }
  assert.ok(hz < 1e-10);
  assert.ok(area < 1e-12);
  t.diagnostic(`Largest frequency residual ${hz} Hz, total area residual ${area} H`);
});

test("mixture intensity and cumulative area match a sum of separate pure spectra", t => {
  const worst = { intensity: 0, integral: 0 };
  const where = {};
  let count = 0;
  for (const mhz of [200, 400, 600]) {
    for (const [a, b] of pairs) {
      const left = spectrum(a.groups, mhz);
      const right = spectrum(b.groups, mhz);
      const both = spectrum(combined(a, b), mhz);
      for (const line of both.lines) for (const offset of [-0.6, 0, 0.6]) {
        count++;
        const ppm = line.ppm + offset / mhz;
        for (const key of ["intensity", "integral"]) {
          const difference = Math.abs(both[key](ppm) - (left[key](ppm) + right[key](ppm)));
          assert.ok(difference < (key === "intensity" ? 1e-10 : 1e-12));
          if (difference > worst[key]) {
            worst[key] = difference;
            where[key] = `${a.id} + ${b.id}, ${mhz} MHz, ${ppm} ppm`;
          }
        }
      }
    }
  }
  t.diagnostic(`${count} evaluations of each quantity`);
  for (const key of Object.keys(worst)) t.diagnostic(`${key} maximum ${worst[key]} at ${where[key]}`);
});

// Two overlapping triplets and, separately, a singlet on the middle line of a triplet.
test("shared lines contribute the sum of their individual areas", () => {
  const bank = new Map(samples.map(s => [s.id, s]));
  function areas(a, b, centre) {
    const bins = new Map();
    for (const { ppm, area } of spectrum(combined(bank.get(a), bank.get(b))).lines) {
      if (Math.abs(ppm - centre) < 0.02) bins.set(ppm, (bins.get(ppm) ?? 0) + area);
    }
    return [...bins.values()];
  }
  assert.deepEqual(areas("ethyl-acetate", "ethyl-propanoate", 1.26), [1.5, 3, 1.5]);
  assert.deepEqual(areas("mtbe", "methoxyethane", 1.19), [0.75, 10.5, 0.75]);
});

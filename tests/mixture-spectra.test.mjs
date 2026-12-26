import assert from "node:assert/strict";
import test from "node:test";
import { spectrum } from "../js/spectrum.js";
import { samples } from "../labs/parts/samples.js";
import { ratios, weightedGroups } from "../labs/parts/ratios.js";

const pairs = samples.flatMap((a, i) => samples.slice(i + 1).map(b => [a, b]));
const combined = (a, b, m, n) =>
  [...weightedGroups(a, m), ...weightedGroups(b, n)].sort((x, y) => y.ppm - x.ppm);
const fields = [200, 400, 600];

test("molar parts change each group's area while preserving its proton count", () => {
  assert.deepEqual(ratios, [[1, 4], [1, 3], [1, 2], [2, 3], [1, 1], [3, 2], [2, 1], [3, 1], [4, 1]]);
  for (const sample of samples) {
    for (const m of [1, 2, 3, 4]) {
      const groups = weightedGroups(sample, m);
      assert.deepEqual(groups.map(g => g.h), sample.groups.map(g => g.h));
      assert.ok(groups.every(g => g.weight === m));
      const areas = Array(groups.length).fill(0);
      for (const { group, area } of spectrum(groups).lines) areas[group] += area;
      assert.deepEqual(areas, sample.groups.map(g => m * g.h));
    }
  }
});

// For the tabulated shifts and couplings a unit of 0.05 Hz represents
// each frequency exactly. Count the orientations of up to six neighbours
// in units of 1/64 H, independently of the model's binomial expansion.
function reference({ groups }, mhz) {
  const bins = new Map();
  for (const { ppm, h, n, j } of groups) {
    assert.equal(Math.round(100 * ppm) / 100, ppm);
    assert.equal(Math.round(10 * j) / 10, j);
    let offsets = [Math.round(100 * ppm) * (mhz / 5)];
    const half = Math.round(10 * j);
    for (let k = 0; k < n; k++) offsets = offsets.flatMap(v => [v - half, v + half]);
    for (const v of offsets) bins.set(v, (bins.get(v) ?? 0) + h * 64 / offsets.length);
  }
  return bins;
}

// Remove all overall scale factors exactly, even when two groups coincide.
const gcd = (a, b) => b ? gcd(b, a % b) : a;
function signature(bins) {
  const gain = [...bins.values()].reduce(gcd);
  return JSON.stringify([...bins].sort(([a], [b]) => a - b).map(([hz, area]) => [hz, area / gain]));
}

function check(t, label, limit) {
  let largest = -1, where;
  t.after(() => t.diagnostic(`${label} maximum ${largest} at ${where}`));
  return (error, name, ppm) => {
    if (!(error < limit)) assert.fail(`${label} error ${error} for ${name}`);
    if (error > largest) {
      largest = error;
      where = ppm === undefined ? name : `${name}, ${ppm} ppm`;
    }
  };
}

test("every pair and proportion remains distinct after merging lines and removing gain", t => {
  const frequency = check(t, "Frequency (Hz)", 1e-10);
  const area = check(t, "Total area (H)", 1e-12);
  for (const mhz of fields) {
    const pure = new Map(samples.map(s => [s, reference(s, mhz)]));
    const seen = new Map();
    for (const [a, b] of pairs) {
      for (const [m, n] of ratios) {
        const name = `${m} ${a.id} + ${n} ${b.id}, ${mhz} MHz`;
        const expected = new Map();
        for (const [sample, parts] of [[a, m], [b, n]]) {
          for (const [v, h] of pure.get(sample)) expected.set(v, (expected.get(v) ?? 0) + parts * h);
        }
        const model = spectrum(combined(a, b, m, n), mhz);
        const bins = new Map();
        for (const line of model.lines) {
          const key = Math.round(line.ppm * mhz * 20);
          frequency(Math.abs(line.ppm * mhz - key / 20), name, line.ppm);
          bins.set(key, (bins.get(key) ?? 0) + line.area * 64);
        }
        assert.deepEqual(bins, expected, name);
        const total = [...expected.values()].reduce((sum, value) => sum + value, 0) / 64;
        area(Math.abs(model.integral(-Infinity) - total), name);
        const id = signature(bins);
        if (seen.has(id)) assert.fail(`${name} matches ${seen.get(id)}`);
        seen.set(id, name);
      }
    }
    assert.equal(seen.size, pairs.length * ratios.length);
    t.diagnostic(`${seen.size} distinct spectra at ${mhz} MHz`);
  }
});

test("mixture intensity and cumulative area match weighted sums of separate pure spectra", t => {
  const intensity = check(t, "Intensity (H/ppm)", 1e-10);
  const integral = check(t, "Cumulative area (H)", 1e-12);
  let count = 0;
  for (const mhz of fields) {
    const pure = new Map(samples.map(s => [s, spectrum(s.groups, mhz)]));
    for (const [a, b] of pairs) {
      const left = pure.get(a), right = pure.get(b);
      // All ratios have the same component positions. Reuse the pure spectra
      // at each centre and at half the 1.2 Hz linewidth on either side.
      const probes = [];
      for (const line of [...left.lines, ...right.lines]) {
        for (const offset of [-0.6, 0, 0.6]) {
          const ppm = line.ppm + offset / mhz;
          probes.push({ ppm, x: left.intensity(ppm), y: right.intensity(ppm), u: left.integral(ppm), v: right.integral(ppm) });
        }
      }
      for (const [m, n] of ratios) {
        const name = `${m} ${a.id} + ${n} ${b.id}, ${mhz} MHz`;
        const both = spectrum(combined(a, b, m, n), mhz);
        for (const { ppm, x, y, u, v } of probes) {
          count++;
          intensity(Math.abs(both.intensity(ppm) - (m * x + n * y)), name, ppm);
          integral(Math.abs(both.integral(ppm) - (m * u + n * v)), name, ppm);
        }
      }
    }
  }
  t.diagnostic(`${count} evaluations of each quantity`);
});

// Two overlapping triplets and, separately, a singlet on the middle line of a triplet.
test("shared lines contribute the sum of their individual areas", () => {
  const bank = new Map(samples.map(s => [s.id, s]));
  function areas(a, b, centre, m, n) {
    const bins = new Map();
    for (const { ppm, area } of spectrum(combined(bank.get(a), bank.get(b), m, n)).lines) {
      if (Math.abs(ppm - centre) < 0.02) bins.set(ppm, (bins.get(ppm) ?? 0) + area);
    }
    return [...bins.values()];
  }
  assert.deepEqual(areas("ethyl-acetate", "ethyl-propanoate", 1.26, 1, 1), [1.5, 3, 1.5]);
  assert.deepEqual(areas("mtbe", "methoxyethane", 1.19, 1, 1), [0.75, 10.5, 0.75]);
  assert.deepEqual(areas("mtbe", "methoxyethane", 1.19, 2, 3), [2.25, 22.5, 2.25]);
});

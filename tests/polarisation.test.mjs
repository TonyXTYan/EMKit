// Independent analyser comparisons adapted from QMKit f33b0c1, tests/js/demos/polarisers.test.mjs.
// Copyright (c) 2026 Tony Yan. MIT licence.
import assert from "node:assert/strict";
import { test } from "node:test";
import { light, filter, split, plate, stages, share, degree, stokes, field, through } from "../js/polarisation.js";

const near = (x, y, tol = 1e-13) => assert.ok(Math.abs(x - y) <= tol, `${x} differs from ${y}`);
function alike(x, y, tol) {
  assert.equal(x.length, y.length);
  x.forEach((v, i) => near(v, y[i], tol));
}

const rad = a => Math.PI * a / 180;
const h = Math.SQRT1_2;
const mul = ([a, b], [c, d]) => [a * c - b * d, a * d + b * c];
const add = ([a, b], [c, d]) => [a + c, b + d];
const by = (m, v) => m.map(row => row.map((z, i) => mul(z, v[i])).reduce(add));
const axis = a => [[Math.cos(rad(a)), 0], [Math.sin(rad(a)), 0]];
// Projectors u u† assembled independently of EMKit's coordinate rotations.
const onto = (u, z) => u.map(p => u.map(([a, b]) => mul(z, mul(p, [a, -b]))));
const power = v => v.reduce((s, [a, b]) => s + a * a + b * b, 0);
const seen = (u, v) => power(by(onto(u, [1, 0]), v));
const measured = v => [
  power(v),
  seen(axis(0), v) - seen(axis(90), v),
  seen(axis(45), v) - seen(axis(135), v),
  seen([[h, 0], [0, h]], v) - seen([[h, 0], [0, -h]], v),
];
function matrix({ angle, delay, passes, leaks }) {
  const retarder = delay !== undefined;
  const a = onto(axis(angle), retarder ? [1, 0] : [Math.sqrt(passes), 0]);
  const b = onto(axis(angle + 90), retarder ? [Math.cos(rad(delay)), Math.sin(rad(delay))] : [Math.sqrt(leaks), 0]);
  return a.map((row, i) => row.map((z, j) => add(z, b[i][j])));
}

test("Stokes propagation and coherent fields agree with six analysers for pure and mixed beams", t => {
  let seed = 7;
  const largest = { stokes: 0, jones: 0 };
  function compare(kind, actual, reference) {
    alike(actual, reference);
    largest[kind] = Math.max(largest[kind], ...actual.map((v, i) => Math.abs(v - reference[i])));
  }
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32);
  const mean = vs => vs[0].map((_, i) => vs.reduce((s, v) => s + v[i], 0) / vs.length);
  for (let k = 0; k < 200; ++k) {
    let fields = Array.from({ length: 1 + (k % 3) }, () => [0, 1].map(() => [random() - 0.5, random() - 0.5]));
    const start = mean(fields.map(measured));
    fields.forEach(j => compare("stokes", stokes(j), measured(j)));
    const pieces = Array.from({ length: 5 }, () => random() < 0.5
      ? { angle: 180 * random(), passes: random(), leaks: random() }
      : { angle: 180 * random(), delay: 360 * random() });
    const all = stages(start, pieces);
    for (const [i, piece] of pieces.entries()) {
      const m = matrix(piece);
      fields = fields.map(j => {
        const out = by(m, j);
        compare("jones", through(j, piece).flat(), out.flat());
        return out;
      });
      compare("stokes", all[i + 1], mean(fields.map(measured)));
      assert.ok(all[i + 1][0] <= all[i][0] + 1e-14);
    }
  }
  t.diagnostic("Largest absolute polarisation differences " + JSON.stringify(largest));
});

test("Malus's law, crossed polarisers and both splitter ports", () => {
  for (let angle = 0; angle <= 180; angle += 7.5) {
    const [a, b] = split(light("linear", 20), angle);
    near(a[0], Math.cos(rad(angle - 20)) ** 2);
    near(a[0] + b[0], 1);
    near(share(light("plain"), [{ angle: 0 }, { angle }, { angle: 90 }]), Math.sin(rad(2 * angle)) ** 2 / 8);
  }
  const mixed = filter(light("plain"), { angle: 0, passes: 0.8, leaks: 0.02 });
  near(degree(mixed), 0.78 / 0.82);
  alike(stokes(field(mixed)), [0.39, 0.39, 0, 0]);
});

test("slow-axis sign fixes the handedness and a half-wave plate reflects the linear angle", () => {
  for (const phi of [0, 27, 103]) {
    const input = light("linear", phi);
    alike(plate(input, { angle: phi + 45, delay: 90 }), light("right"));
    alike(plate(input, { angle: phi - 45, delay: 90 }), light("left"));
    alike(plate(input, { angle: 31, delay: 180 }), light("linear", 62 - phi));
  }
  alike(field(light("left")).flat(), [h, 0, 0, h]);
  alike(field(light("plain")).flat(), [0, 0, 0, 0]);
  for (const j of [[[1, 0], [1e-12, 0]], [[0, 1e-13], [0.5, -0.5]], [[0, 0], [0, 1]]]) {
    alike(stokes(field(stokes(j))), stokes(j), 1e-15);
  }
});

test("distinguish darkness from malformed states, filters and amplitudes", () => {
  const dark = [0, 0, 0, 0];
  assert.equal(degree(dark), 0);
  assert.throws(() => share(dark, []), RangeError);
  for (const s of [[1, 1, 1, 0], [1, NaN, 0, 0], [-1, 0, 0, 0], [0]]) {
    assert.throws(() => filter(s, { angle: 0 }), RangeError);
  }
  assert.throws(() => filter(light("plain"), { angle: 0, leaks: -0.1 }), RangeError);
  assert.throws(() => through([[1, 0], [0, 0]], { angle: 0, passes: 2 }), RangeError);
  assert.throws(() => plate(light("plain"), { angle: 0, delay: Infinity }), RangeError);
  assert.throws(() => stokes([[1, 0], [2]]), RangeError);
  assert.throws(() => light("other"), RangeError);
});

test("nearly crossed filters preserve the tiny transmitted field and its coherence", () => {
  const crossed = { angle: 90 + 1e-6, leaks: 1e-15 };
  const output = filter(light("linear"), crossed);
  const epsilon = rad(crossed.angle - 90);
  near(output[0], Math.sin(epsilon) ** 2 + crossed.leaks * Math.cos(epsilon) ** 2, 1e-29);
  near(degree(output), 1);
  alike(output, stokes(through([[1, 0], [0, 0]], crossed)), 1e-29);
  assert.equal(share(light("linear"), [{ angle: 90 }]), 0);
  near(degree(filter(light("linear", 30), { ...crossed, angle: 120 + 1e-6 })), 1);
});

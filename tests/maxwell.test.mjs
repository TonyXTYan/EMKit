import assert from "node:assert/strict";
import { test } from "node:test";
import { fieldTensor, kerrNewman, maxwellStress } from "../js/maxwell.js";

const point = { mass: 1, spin: 0.6, charge: 0.5, r: 3, theta: 0.7 };
const indices = [0, 1, 2, 3];
const diagonal = (...values) => indices.map(i => indices.map(j => i === j ? values[i] : 0));
const flat = diagonal(-1, 1, 1, 1);
const zero = diagonal(0, 0, 0, 0);

function close(actual, expected, tolerance = 2e-13) {
  assert.ok(Math.abs(actual - expected) <= tolerance,
    `${actual} differs from ${expected} by more than ${tolerance}`);
}

function checkMatrix(actual, expected) {
  for (const i of indices) {
    for (const j of indices) close(actual[i][j], expected[i][j]);
  }
}

test("dA uses the derivative index first and discards a symmetric gauge Hessian", () => {
  const derivatives = [[0, 2, 1, 0], [5, 0, 4, 0], [0, 4, 0, 2], [0, 0, -3, 0]];
  const expected = [[0, -3, 1, 0], [3, 0, 0, 0], [-1, 0, 0, 5], [0, 0, -5, 0]];
  assert.deepEqual(fieldTensor(derivatives), expected);
  assert.deepEqual(fieldTensor(derivatives.map((row, i) => row.map((x, j) => x + i + j))), expected);
});

test("pure electric and magnetic fields along x have equal stress and opposite invariant", () => {
  const u = 9 / (8 * Math.PI);
  for (const [i, j, sign] of [[1, 0, -1], [2, 3, 1]]) {
    const field = diagonal(0, 0, 0, 0);
    field[i][j] = 3;
    field[j][i] = -3;
    const { stress, invariant } = maxwellStress(field, flat, flat);
    close(invariant, sign * 18);
    checkMatrix(stress, diagonal(u, -u, u, u));
  }
});

test("plane wave with E along +y and B along +z has positive contravariant flux along x", () => {
  const field = [[0, 0, -2, 0], [0, 0, 2, 0], [2, -2, 0, 0], [0, 0, 0, 0]];
  const { stress, invariant } = maxwellStress(field, flat, flat);
  const u = 1 / Math.PI;
  close(invariant, 0);
  checkMatrix(stress, [[u, -u, 0, 0], [-u, u, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
});

test("Reissner–Nordström recovers the radial field and diagonal mixed stress", () => {
  const { r, charge, mass, theta } = point;
  const { potential, metric, field, inverse, stress } = kerrNewman({ ...point, spin: 0 });
  const lapse = 1 - 2 * mass / r + charge ** 2 / r ** 2;
  checkMatrix(metric, diagonal(-lapse, 1 / lapse, r ** 2, (r * Math.sin(theta)) ** 2));
  assert.deepEqual(potential, [-charge / r, 0, 0, 0]);
  const e = charge / r ** 2;
  checkMatrix(field, [[0, -e, 0, 0], [e, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
  const mixed = stress.map((row, i) => row.map(x => 8 * Math.PI * inverse[i][i] * x));
  const density = e ** 2;
  checkMatrix(mixed, diagonal(-density, -density, density, density));
});

test("a fourth-order difference of the potential recovers the signed rotating field", t => {
  let worst = 0;
  for (const spin of [-0.6, 0.6]) {
    const { field } = kerrNewman({ ...point, spin });
    for (const [coordinate, i] of [["r", 1], ["theta", 2]]) {
      const h = 0.001;
      for (const j of [0, 3]) {
        const a = k => kerrNewman({ ...point, spin, [coordinate]: point[coordinate] + k * h }).potential[j];
        const derivative = (a(-2) - 8 * a(-1) + 8 * a(1) - a(2)) / (12 * h);
        close(field[i][j], derivative, 2e-12);
        worst = Math.max(worst, Math.abs(field[i][j] - derivative));
      }
    }
  }
  t.diagnostic(`Largest absolute field difference ${worst}`);
});

test("metric inverse, field invariant and traceless stress across regular chart points", t => {
  const worst = { inverse: 0, scaledInvariant: 0, scaledTrace: 0 };
  // Exterior, between horizons, inside the inner horizon, stationary limit and horizonless.
  for (const [spin, r, theta] of [
    [0.6, 3, 0.7], [-0.6, 1, 1.2], [0.6, 0.2, 0.5],
    [0.6, 1 + Math.sqrt(0.75), Math.PI / 2], [1.3, 8, 2.6],
  ]) {
    const { field, metric, inverse, invariant, stress } = kerrNewman({ ...point, spin, r, theta });
    const b = spin * Math.cos(theta);
    const sigma = r ** 2 + b ** 2;
    const scale = 2 * point.charge ** 2 / sigma ** 2;
    const expected = -(r ** 4 - 6 * r ** 2 * b ** 2 + b ** 4) / sigma ** 2;
    close(invariant / scale, expected);
    worst.scaledInvariant = Math.max(worst.scaledInvariant, Math.abs(invariant / scale - expected));
    let trace = 0;
    for (const i of indices) {
      for (const j of indices) {
        const entry = indices.reduce((v, k) => v + metric[i][k] * inverse[k][j], 0);
        close(entry, Number(i === j));
        worst.inverse = Math.max(worst.inverse, Math.abs(entry - Number(i === j)));
        assert.ok(field[i][j] === -field[j][i]);
        assert.equal(stress[i][j], stress[j][i]);
        trace += inverse[i][j] * stress[i][j];
      }
    }
    close(trace * 8 * Math.PI / scale, 0);
    worst.scaledTrace = Math.max(worst.scaledTrace, Math.abs(trace * 8 * Math.PI / scale));
  }
  t.diagnostic("Largest absolute residuals " + JSON.stringify(worst));
});

test("the field invariant and covariant T_tt scale as inverse length squared", () => {
  const reference = kerrNewman(point);
  for (const length of [1e-9, 1e-7, 1e7, 1e9]) {
    const sample = kerrNewman({
      mass: length, spin: point.spin * length, charge: point.charge * length,
      r: point.r * length, theta: point.theta,
    });
    close(length ** 2 * sample.invariant / reference.invariant, 1);
    close(length ** 2 * sample.stress[0][0] / reference.stress[0][0], 1);
    const wrong = sample.inverse.map(row => row.slice());
    wrong[0][3] = wrong[3][0] *= 1.000001;
    assert.throws(() => maxwellStress(sample.field, sample.metric, wrong), /inverse/);
  }
});

test("reversing charge reverses the potential and field, leaving stress unchanged", () => {
  const positive = kerrNewman(point);
  const negative = kerrNewman({ ...point, charge: -point.charge });
  for (const i of indices) {
    close(positive.potential[i], -negative.potential[i]);
    for (const j of indices) close(positive.field[i][j], -negative.field[i][j]);
  }
  assert.deepEqual(positive.stress, negative.stress);
  assert.equal(positive.invariant, negative.invariant);
  const uncharged = kerrNewman({ ...point, charge: 0 });
  assert.deepEqual(uncharged.potential, [0, 0, 0, 0]);
  assert.deepEqual(uncharged.field, zero);
  assert.deepEqual(uncharged.stress, zero);
  assert.equal(uncharged.invariant, 0);
});

test("reject invalid numbers, both horizons, the degenerate horizon and the polar axis", () => {
  for (const key of Object.keys(point)) {
    for (const value of [undefined, NaN, Infinity, "1"]) {
      assert.throws(() => kerrNewman({ ...point, [key]: value }), TypeError);
    }
  }
  const root = Math.sqrt(1 - point.spin ** 2 - point.charge ** 2);
  for (const change of [
    { mass: -1 }, { r: -1 }, { r: 0 }, { theta: 0 }, { theta: Math.PI }, { theta: 4 },
    { r: 1 + root }, { r: 1 - root }, { spin: 0, charge: 1, r: 1 }, { r: Number.MAX_VALUE },
  ]) {
    assert.throws(() => kerrNewman({ ...point, ...change }), RangeError);
  }
});

test("reject malformed arrays, invalid symmetries, inconsistent inverses and overflow", () => {
  for (const invalid of [null, [], Array(4), [[], ...zero.slice(1)], diagonal(0, 0, NaN, 0)]) {
    assert.throws(() => fieldTensor(invalid), TypeError);
    assert.throws(() => maxwellStress(invalid, flat, flat), TypeError);
    assert.throws(() => maxwellStress(zero, invalid, flat), TypeError);
    assert.throws(() => maxwellStress(zero, flat, invalid), TypeError);
  }
  const asymmetric = flat.map(row => row.slice());
  asymmetric[0][2] = 2;
  assert.throws(() => maxwellStress(flat, flat, flat), /antisymmetric/);
  assert.throws(() => maxwellStress(zero, asymmetric, flat), /symmetric/);
  assert.throws(() => maxwellStress(zero, flat, zero), /inverse/);
  asymmetric[0][2] = Number.MAX_VALUE;
  assert.throws(() => maxwellStress(fieldTensor(asymmetric), flat, flat), RangeError);
  asymmetric[2][0] = -Number.MAX_VALUE;
  assert.throws(() => fieldTensor(asymmetric), RangeError);
});

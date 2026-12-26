import test from "node:test";
import assert from "node:assert/strict";
import { larmorMHz, sample, spins } from "../js/nmr.js";

const experiment = { flip: 90, tau: 80, echo: true, offset: 5, spread: 4, t1: 600, t2: 240 };

function near(actual, expected, tolerance = 1e-14) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} vs ${expected}`);
}

test("free proton frequency agrees with the CODATA angular value", () => {
  assert.equal(larmorMHz(0), 0);
  for (const field of [1, 1.5, 3, 7, 100]) {
    near(larmorMHz(field) * 2 * Math.PI * 1e6 / field, 267522187.08, 0.01);
  }
});

test("cardinal excitation angles and signed quarter turns", () => {
  for (const [flip, x, z] of [[0, 0, 1], [90, 1, 0], [180, 0, -1]]) {
    assert.deepEqual(sample({ ...experiment, flip }, 0), { x, y: 0, z, transverse: x });
  }
  for (const offset of [-5, 5]) {
    const m = sample({ ...experiment, offset, spread: 0 }, 50);
    near(m.x, 0);
    near(m.y, -Math.sign(offset) * Math.exp(-50 / experiment.t2));
  }
});

test("the half-turn flips y and z instantly, then static offsets cancel at 2τ", () => {
  const { tau, t2 } = experiment;
  const before = sample({ ...experiment, echo: false }, tau);
  const after = sample(experiment, tau);
  near(after.x, before.x);
  near(after.y, -before.y);
  near(after.z, -before.z);
  const echo = sample(experiment, 2 * tau);
  near(echo.x, Math.exp(-2 * tau / t2));
  assert.equal(echo.y, 0);
  assert.equal(echo.transverse, echo.x);
  for (const spin of spins(experiment, 2 * tau)) {
    assert.deepEqual(spin, { x: echo.x, y: 0, z: echo.z });
  }
});

// Independent check. Integrate individual packets over a normal density.
// Rotate each Cartesian vector in separate time intervals on either side
// of a pulse, without a signed phase clock or an analytic dephasing factor.
function reference(s, timeMs) {
  const n = 4096;
  const sum = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < n; i++) {
    const q = (i + 0.5) * 18 / n - 9;
    const weight = Math.exp(-q * q / 2) * 18 / n / Math.sqrt(2 * Math.PI);
    const omega = (s.offset + q * s.spread) * 2 * Math.PI / 1000;
    let x = Math.sin(s.flip * Math.PI / 180);
    let y = 0;
    let z = Math.cos(s.flip * Math.PI / 180);
    function advance(dt) {
      const c = Math.cos(omega * dt) * Math.exp(-dt / s.t2);
      const d = Math.sin(omega * dt) * Math.exp(-dt / s.t2);
      [x, y] = [c * x + d * y, c * y - d * x];
      z = 1 + (z - 1) * Math.exp(-dt / s.t1);
    }
    if (s.echo && timeMs >= s.tau) {
      advance(s.tau);
      y *= -1;
      z *= -1;
      advance(timeMs - s.tau);
    } else {
      advance(timeMs);
    }
    sum.x += weight * x;
    sum.y += weight * y;
    sum.z += weight * z;
  }
  return { ...sum, transverse: Math.hypot(sum.x, sum.y) };
}

test("ensemble against direct frequency quadrature", t => {
  const cases = [
    experiment,
    { flip: 42, tau: 25, echo: false, offset: -50, spread: 30, t1: 300, t2: 600 },
    { flip: 133, tau: 250, echo: true, offset: 50, spread: 30, t1: 2000, t2: 50 },
    { flip: 170, tau: 150, echo: true, offset: -11, spread: 0.5, t1: 1200, t2: 540 },
  ];
  let worst = 0;
  let where;
  for (const s of cases) {
    const tau = s.tau;
    for (const ms of [0, 1, tau - 0.001, tau, tau + 0.001, 1.5 * tau, 2 * tau, 2 * tau + 1, 1000]) {
      const actual = sample(s, ms);
      const expected = reference(s, ms);
      for (const key of Object.keys(expected)) {
        const error = Math.abs(actual[key] - expected[key]);
        if (error > worst) {
          worst = error;
          where = `${key}, flip ${s.flip}°, t = ${ms} ms`;
        }
        near(actual[key], expected[key], 5e-14);
      }
    }
  }
  t.diagnostic(`Largest absolute difference ${worst} (${where})`);
});

test("illustrative packets follow symmetric normal quantiles, including at maximum count", () => {
  const s = { ...experiment, spread: 1, offset: 0 };
  // Independent outer quantiles from Python statistics.NormalDist().inv_cdf(1 - 0.5/count).
  for (const [count, outer] of [[2, 0.6744897501960817], [1024, 3.2971933456919635], [1, 0]]) {
    const packets = spins(s, 50, count);
    const q = packets.map(v => -Math.atan2(v.y, v.x) / (0.1 * Math.PI));
    assert.equal(q.length, count);
    near(q.at(-1), outer, 1e-12);
    for (let i = 0; i < count; i++) {
      near(q[i], -q[count - 1 - i]);
      if (i) assert.ok(q[i] > q[i - 1]);
    }
  }
});

test("invalid inputs fail explicitly, while zero spread and offset are regular", () => {
  const s = { ...experiment, spread: 0, offset: 0 };
  near(sample(s, 1000).transverse, Math.exp(-1000 / s.t2));
  for (const patch of [{ t1: 0 }, { t2: 0 }, { spread: -1 }, { flip: 181 }, { tau: NaN }, { offset: Infinity }]) {
    assert.throws(() => sample({ ...s, ...patch }, 0), RangeError);
  }
  assert.throws(() => sample({ ...s, echo: 1 }, 0), TypeError);
  for (const ms of [-1, 1001]) assert.throws(() => sample(s, ms), RangeError);
  for (const n of [0, 1.1, 1025]) assert.throws(() => spins(s, 0, n), RangeError);
  assert.throws(() => larmorMHz(-1), RangeError);
});

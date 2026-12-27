import assert from "node:assert/strict";
import { test } from "node:test";
import { rectangleSolidAngle as omega } from "../js/solid-angle.js";

test("A cube centre sees 4π/6 steradians per face from subnormal to maximal lengths", () => {
  for (const r of [Number.MIN_VALUE, 1e-250, 1, 1e250, Number.MAX_VALUE]) {
    const value = omega(r, -r, r, -r, r);
    assert.ok(Math.abs(value - 2 * Math.PI / 3) < 2e-15);
    assert.equal(omega(-r, -r, r, -r, r), -value);
  }
});

test("Face, edge and corner have different one-sided limits and no value on the face", () => {
  for (const [a, b, c, e, limit] of [
    [-1, 2, -3, 4, 2 * Math.PI], [0, 2, -3, 4, Math.PI], [-2, 0, -3, 0, Math.PI / 2]
  ]) {
    for (const sign of [-1, 1]) {
      assert.throws(() => omega(sign * 0, a, b, c, e), RangeError);
      assert.ok(Math.abs(omega(sign * 1e-30, a, b, c, e) - sign * limit) < 3e-15);
    }
  }
  assert.equal(omega(0, Number.MIN_VALUE, 1, -1, 1), 0);
  assert.equal(omega(-0, -1, 0, -2, -1), 0);
  // The positive-u strip can underflow without invalidating the negative-u half.
  assert.equal(omega(1, -1, Number.MIN_VALUE, 0, 1), omega(1, -1, 0, 0, 1));
});

// Independent signed rectangular antiderivative. The binary64 inputs below
// are exact dyadics. Generate the reference values with mpmath 1.3.0:
// mp.mp.dps = 150
// d,a,b,c,e = map(mp.mpf, case)
// def F(u,v): return mp.atan(u*v/(d*mp.sqrt(u*u+v*v+d*d)))
// print(mp.nstr(F(b,e)-F(a,e)-F(b,c)+F(a,c), 20))
test("Signed rectangle agrees with high precision corners for thin, grazing and distant faces", t => {
  const fixtures = [
    [[2, -4, 3, -.5, 2.25], 1.8252044131423740529],
    [[-.75, .125, 1.25, -4, 2], -1.6177717258761546299],
    [[2**-150, 1, 3, -.25, 2], 4.3885132580265583831e-46],
    [[-(2**-120), 2**-121, 1, 2**-119, 1], -0.41151684606748801938],
    [[2**-60, -(2**-60), .25, -.75, 2], 4.7123889803846898505],
    [[1, 2**50, 2**50+1, -(2**51), 3-2**51], 1.8800391737978154524e-46],
    [[-(2**40), 2**42, 2**42+4, 2**45, 2**45+1], -9.8510890273916350148e-29],
    [[.25, 1, 1+Number.EPSILON, -3, 7], 1.0109893796165280642e-16],
    [[2**-80, 2**50, 2**50+1, 2**48, 2**48+1], 5.2918507773269588485e-70]
  ];
  let worst = 0, where;
  for (const [i, [args, expected]] of fixtures.entries()) {
    for (const power of [-800, 0, 800]) {
      const actual = omega(...args.map(x => x * 2**power));
      const error = Math.abs((actual - expected) / expected);
      if (error > worst) { worst = error; where = [i, power]; }
      assert.ok(error < 5e-15, `fixture ${i} at scale 2^${power}, error ${error}`);
    }
  }
  t.diagnostic(`Largest relative error ${worst} at [fixture, scale power] = [${where}]`);
});

// Composite Simpson integration in each coordinate, independent of solid-angle
// identities. Use smooth integrands with no point on or close to the face.
function integrate([d, u0, u1, v0, v1], n) {
  const du = (u1 - u0) / n, dv = (v1 - v0) / n;
  const weight = i => i === 0 || i === n ? 1 : i % 2 ? 4 : 2;
  let sum = 0;
  for (let i = 0; i <= n; i++) {
    const u = u0 + i * du;
    let row = 0;
    for (let j = 0; j <= n; j++) {
      const v = v0 + j * dv;
      row += weight(j) * d / (d*d + u*u + v*v)**1.5;
    }
    sum += weight(i) * row;
  }
  return sum * du * dv / 9;
}

test("Solid angle agrees with direct integration of signed unit Coulomb flux", t => {
  let worst = 0;
  for (const args of [[1.75, -.625, .5, -1.25, 1.5], [-.25, 1, 3, -.375, 1]]) {
    const value = omega(...args);
    const coarse = integrate(args, 256), fine = integrate(args, 512);
    const error = Math.abs(value - fine);
    assert.ok(error < Math.abs(value - coarse) / 12);
    assert.ok(error < 1e-10);
    worst = Math.max(worst, error);
  }
  t.diagnostic(`Largest absolute error against 512-panel Simpson quadrature ${worst} sr`);
});

test("Non-finite, degenerate and unrepresentably small inputs are not physical zeros", () => {
  for (const x of [NaN, Infinity, -Infinity, null, "1"]) {
    assert.throws(() => omega(x, 0, 1, 0, 1), TypeError);
    assert.throws(() => omega(1, 0, 1, 0, x), TypeError);
  }
  assert.throws(() => omega(1, 0, 0, 1, 2), RangeError);
  assert.throws(() => omega(0, 1, 2, 1, 0), RangeError);
  // A unit square at distance 2^537 subtends 2^-1074 sr to binary64 precision.
  // Each of its eight triangles, rounded in isolation, would give zero.
  assert.equal(omega(2**537, -.5, .5, -.5, .5), Number.MIN_VALUE);
  assert.equal(omega(-(2**537), -.5, .5, -.5, .5), -Number.MIN_VALUE);
  assert.throws(() => omega(1e300, 0, 1, 0, 1), RangeError);
});

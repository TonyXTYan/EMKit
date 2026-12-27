import test from "node:test";
import assert from "node:assert/strict";
import { sample, spins } from "../js/nmr.js";

// Compare the code's single time interval for transverse decay and two
// expm1 updates for recovery with the equal-delay identities in Echo.lean.
// Time in ms, flip in degrees, offset and spread in Hz, M in units of M₀.
test("Static offsets cancel at the echo while both relaxation factors survive", t => {
  const tolerance = 2e-14;
  let worst = 0, where, comparisons = 0;
  for (const flip of [0, 17, 90, 131, 180])
    for (const tau of [25, 37.5, 250])
      for (const [t1, t2] of [[300, 50], [300, 600], [2000, 50], [2000, 600]])
        for (const [offset, spread] of [[-50, 30], [0, 0], [50, 0], [7.5, 20]]) {
          const p = { flip, tau, t1, t2, offset, spread, echo: true };
          const a = flip * Math.PI / 180;
          const d = Math.exp(-tau / t1);
          const x = Math.sin(a) * Math.exp(-tau / t2) ** 2;
          const z = (1 - d) ** 2 - Math.cos(a) * d ** 2;
          const mean = sample(p, 2 * tau);
          for (const [i, v] of [mean, ...spins(p, 2 * tau, 9)].entries()) {
            assert.equal(v.y, 0);
            for (const [axis, expected] of [["x", x], ["z", z]]) {
              const error = Math.abs(v[axis] - expected);
              comparisons++;
              if (error > worst) {
                worst = error;
                where = { ...p, i, axis };
              }
              assert.ok(error <= tolerance, JSON.stringify({ p, i, axis, error }));
            }
          }
          assert.equal(mean.x, mean.transverse);
        }
  t.diagnostic(`${comparisons} x and z checks, largest absolute error ${worst} at ${JSON.stringify(where)}`);
});

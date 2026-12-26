import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kerrNewman } from "../js/maxwell.js";

const rows = JSON.parse(readFileSync(new URL("./reference/grkit.json", import.meta.url), "utf8"));

test("analytic Kerr–Newman fields agree with GRKit dual derivatives and Ricci curvature", t => {
  assert.equal(rows.length, 8);
  const worst = { potential: 0, field: 0, metric: 0, inverse: 0, ricci: 0 };
  for (const [i, point] of rows.entries()) {
    const actual = kerrNewman(point);
    for (const key of Object.keys(worst)) {
      // GRKit differentiates the metric to compute R_μν. The EM calculation never sees R_μν.
      const values = key === "ricci" ? actual.stress.flat().map(v => 8 * Math.PI * v) : actual[key].flat();
      const expected = point[key].flat();
      assert.equal(values.length, key === "potential" ? 4 : 16);
      assert.equal(expected.length, values.length);
      values.forEach((v, j) => {
        const diff = Math.abs(v - expected[j]);
        worst[key] = Math.max(worst[key], diff);
        assert.ok(diff <= 1e-13, `row ${i} ${key}[${j}] gave ${v}, expected ${expected[j]}`);
      });
    }
  }
  t.diagnostic("Largest absolute differences " + JSON.stringify(worst));
});

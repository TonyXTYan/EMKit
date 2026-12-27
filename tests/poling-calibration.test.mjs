import test from "node:test";
import assert from "node:assert/strict";
import {alternating, medium, simulate} from "@tonyxtyan/emkit/poling";

test("KTP · compare one change at a time at the same pitch and length", t => {
  const laser = {crystal:"ktp", nm:1064, temperature:40};
  const p = {...laser, period:medium(laser).period, chirp:0, width:100,
    intensity:1.1, signs:alternating(64)};
  const cases = {
    matched:{},
    noDelay:{walk:false},
    uniform:{signs:"+".repeat(128)},
    defect:{signs:alternating(32) + "-+".repeat(32)}
  };
  const output = {};
  for (const [name, changes] of Object.entries(cases)) {
    const spec = {...p,...changes};
    const coarse = simulate(spec);
    const fine = simulate(spec, {samples:512, refinement:4});
    assert.ok(Math.abs(coarse.length-575.83828) < 1e-5);
    assert.ok(Math.abs(coarse.slip - (name === "noDelay" ? 0 : 360.35261)) < 1e-5);
    const a = coarse.frames.at(-1).harmonic, b = fine.frames.at(-1).harmonic;
    t.diagnostic(JSON.stringify({name,a,b,change:Math.abs(a-b)}));
    assert.ok(Math.abs(a-b) < 2e-5);
    output[name] = b;
  }
  assert.ok(output.uniform < .0001 && output.defect > .1);
  assert.ok(output.defect < output.matched && output.matched < output.noDelay);
});

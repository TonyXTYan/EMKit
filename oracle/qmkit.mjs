// Optional comparison with the original JS. This executes only the two pinned QMKit modules.
// Independent physics checks are in tests/ and run without Git or QMKit.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { polarisation as P, crystals as X } from "../js/emkit.js";

const repo = process.argv[2];
if (!repo) throw new Error("Usage: node oracle/qmkit.mjs path/to/QMKit");
const revision = "f33b0c1b81ca7e1accac5d2112fbfa56886a59ac";
function original(file) {
  const body = execFileSync("git", ["--no-replace-objects", "-C", repo, "show", revision + ":" + file]);
  return import("data:text/javascript;base64," + body.toString("base64"));
}
const Q = await original("demos/parts/polarisers.js");
const C = await original("js/crystals.js");

let count = 0, worst = 0;
function check(name, actual, expected) {
  if (Array.isArray(expected)) {
    assert.equal(actual.length, expected.length, name);
    expected.forEach((v, i) => check(name + "[" + i + "]", actual[i], v));
    return;
  }
  assert.ok(Number.isFinite(expected) && Number.isFinite(actual), name);
  const error = Math.abs(actual - expected) / Math.max(1, Math.abs(expected));
  assert.ok(error <= 2e-12, `${name}: ${actual} vs ${expected}`);
  worst = Math.max(worst, error);
  count++;
}

for (const angle of [-23, 0, 45, 84.5, 137]) {
  const train = [{ angle, passes: 0.86, leaks: 0.03 }, { angle: -12, delay: 95 }, { angle: 8 }];
  for (const kind of ["plain", "linear", "left", "right"]) {
    const start = P.light(kind, angle);
    check("source", start, Q.light(kind, angle));
    const outputs = P.stages(start, train);
    const refs = Q.stages(start, train);
    check("train", outputs, refs);
    check("split", P.split(outputs[2], angle), Q.split(refs[2], angle));
    check("degree", P.degree(outputs[1]), Q.degree(refs[1]));
    check("share", P.share(start, train), Q.share(start, train));
  }
  const jones = [[0.1, 0.2], [-0.6, 0.35]];
  check("coherent train", train.reduce(P.through, jones), train.reduce(Q.through, jones));
}

const cases = JSON.parse(readFileSync(new URL("../tests/reference/crystals.json", import.meta.url)));
for (const [crystal, mode, wavelength, t] of cases.index) {
  check(crystal, X.index(crystal, mode, wavelength, t), C.index(crystal, mode, wavelength, t));
}
for (const [crystal, type, pump] of cases.angles) {
  check("angle", X.matchAngle({ crystal, type }, { pump }), C.matchAngle({ crystal, type }, { pump }));
}
for (const [crystal, type, pump, temperature] of cases.periods) {
  const opts = { crystal, type, temperature };
  check("period", X.matchPeriod(opts, { pump }), C.matchPeriod(opts, { pump }));
}
for (const [crystal, mode, wavelength, temperature, angle, x, y] of cases.waves) {
  const type = { bbo: "I", kdp: "II", ktp: "II", mgln: "0" }[crystal];
  function propagate(lib) {
    const cut = lib.cut({ crystal, type, temperature, angle });
    return [cut.wave(mode, lib.turn(wavelength))(x, y), cut.groupIndex(mode, wavelength), cut.walkOff(mode, wavelength)];
  }
  check("propagation", propagate(X), propagate(C));
}
function doubling(lib) {
  const opts = { crystal: "mgln", type: "0" };
  const sample = lib.cut({ ...opts, period: lib.matchPeriod(opts, { pump: 0.775 }) });
  const beam = { fundamental: 1.55, length: 10000 };
  const focused = lib.doubleBeam(sample, { ...beam, waist: 50, power: 2 });
  return [lib.double(sample, { ...beam, intensity: 1e5 }), focused.weak, focused.share, focused.inside];
}
check("doubling", doubling(X), doubling(C));
console.log(`${count} values compared with QMKit ${revision.slice(0, 7)}. Maximum scaled error ${worst.toExponential(3)}`);

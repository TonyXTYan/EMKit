// Adapted from TonyXTYan/QMKit at f33b0c1, tests/js/crystals.test.mjs and
// tests/js/demos/laser-doubling.test.mjs. Copyright (c) 2026 Tony Yan, MIT licence.
// docs/crystals.md records the independent origin and units of the reference values.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as X from "../js/crystals.js";
import { integrateDoubling } from "../js/doubling-amplitudes.js";

const kept = JSON.parse(readFileSync(new URL("./reference/crystals.json", import.meta.url), "utf8"));
const near = (a, b, by, words = "") => assert.ok(Math.abs(a - b) <= by, `${words} got ${a}, wanted ${b} to ${by}`);
const share = (a, b, by, words) => near(a / b, 1, by, words);
const { turn } = X;

test("indices, wave vectors, matching angles, periods and group indices agree with independent fixtures", () => {
  for (const [crystal, p, l, t, n] of kept.index) share(X.index(crystal, p, l, t), n, 1e-12, `${crystal} ${p}`);
  for (const [crystal, p, l, t, angle, x, y, kz] of kept.waves) {
    const type = { bbo: "I", kdp: "II", ktp: "II", mgln: "0" }[crystal];
    share(X.cut({ crystal, type, angle, temperature: t }).wave(p, turn(l))(x, y), kz, 1e-8, `${crystal} ${p}`);
  }
  for (const [crystal, type, pump, angle] of kept.angles) near(X.matchAngle({ crystal, type }, { pump }), angle, 1e-9, crystal);
  for (const [crystal, type, pump, temperature, period] of kept.periods) {
    share(X.matchPeriod({ crystal, type, temperature }, { pump }), period, 1e-10, crystal);
    near(X.matchTemperature({ crystal, type, period }, { pump }), temperature, 1e-6, crystal);
  }
  for (const [crystal, type, p, l, angle, temperature, n] of kept.groups) share(X.cut({ crystal, type, temperature, angle: angle ?? Math.PI / 2 }).groupIndex(p, l), n, 1e-7, crystal);
});

const kdp = () => X.cut({ crystal: "kdp", type: "II", angle: X.matchAngle({ crystal: "kdp", type: "II" }, { pump: 0.415 }) });

test("second-harmonic power against midpoint integration, perfect matching and the weak limit", () => {
  const pump = 0.775;
  const it = X.cut({ crystal: "mgln", type: "0", period: X.matchPeriod({ crystal: "mgln", type: "0" }, { pump }) });
  const [length, fundamental] = [1e4, 1.55];
  // Invert the SI coupling formula for the input intensity (W/cm²) at unit strength.
  const n1 = it.index("e", fundamental);
  const n2 = it.index("e", pump);
  const unit = 8.8541878128e-12 * 299792458 * n1 ** 2 * n2 * (fundamental * 1e-6) ** 2
    / (8 * Math.PI ** 2 * (2 / Math.PI * 25e-12 * 0.01) ** 2 * 1e4);
  for (const g of [0.3, 1, 2.2]) near(X.double(it, { fundamental, length, intensity: unit * g * g }), Math.tanh(g) ** 2, 2e-6);
  for (const [off, strength, v] of kept.doubles) {
    // A period that leaves this mismatch over the length
    const shifted = X.cut({ crystal: "mgln", type: "0", period: (2 * Math.PI) / (it.grating - off / length) });
    near(X.double(shifted, { fundamental, length, intensity: unit * strength ** 2 }), v, 2e-5, `${off} ${strength}`);
    near(X.double(shifted, { fundamental, length, intensity: unit * 1e-6 }) * 1e6, X.matching(off / 2) ** 2, 1e-5);
  }
  assert.throws(() => X.double(kdp(), { fundamental: 0.83, length: 1000, intensity: 1 }));
  assert.throws(() => X.double(X.cut({ crystal: "bbo", type: "I", angle: 0.5 }), { fundamental: 0.81, length: 1000, intensity: 1 }), /d in pm/);
});

test("weak second-harmonic amplitude has the exp(i(kz − ωt)) phase", () => {
  // With a₁≈1, a₂ = i g ∫₀¹ exp(−i Δu) du. A power-only check
  // cannot distinguish the two signs of the mismatch.
  const strength = 1e-4;
  for (const missing of [-7, -2, 0, 2, 7]) {
    const [, , real, imag] = integrateDoubling(strength, missing, Math.ceil(60 + 12 * (strength + Math.abs(missing))));
    const expectedReal = missing === 0 ? 0 : (1 - Math.cos(missing)) / missing;
    const expectedImag = missing === 0 ? 1 : Math.sin(missing) / missing;
    near(real / strength, expectedReal, 2e-7, `real amplitude at ${missing}`);
    near(imag / strength, expectedImag, 2e-7, `imaginary amplitude at ${missing}`);
  }
});

test("walk-off from the slope of the extraordinary-wave surface", () => {
  const bbo = X.cut({ crystal: "bbo", type: "I", angle: 0.5 });
  const [n, o, e] = [bbo.index("e", 0.405), X.index("bbo", "o", 0.405), X.index("bbo", "e", 0.405)];
  near(Math.tan(bbo.walkOff("e", 0.405)), n * n * (1 / (o * o) - 1 / (e * e)) * Math.sin(0.5) * Math.cos(0.5), 1e-6);
  near(bbo.walkOff("o", 0.405), 0, 1e-12);
  // A separate first derivative of the group index gives the dispersion.
  const w = turn(0.405);
  const h = w * 1e-4;
  const ng = (omega) => bbo.groupIndex("e", turn(omega));
  share(bbo.dispersion("e", 0.405), (ng(w + h) - ng(w - h)) / (2 * h * X.LIGHT), 1e-6);
});

test("unknown materials, types and modes are distinct from an unsuccessful search", () => {
  assert.throws(() => X.cut({ crystal: "glass", type: "I" }), /not one of/);
  assert.throws(() => X.cut({ crystal: "ktp", type: "I" }), /types/);
  assert.throws(() => X.cut({ crystal: "ktp", type: "0", period: 0 }), /above 0/);
  assert.throws(() => X.index("bbo", "z", 0.5), /polarisations/);
  assert.equal(X.matchTemperature({ crystal: "bbo", type: "I" }, { pump: 0.405 }), null);
  assert.equal(X.matchAngle({ crystal: "kdp", type: "II" }, { pump: 0.24 }), null);
});

test("model domain reports extrapolation, lab ranges and unavailable input", () => {
  for (const [name, record] of Object.entries(X.crystals)) {
    const domain = (wavelengths, temperature) => X.modelDomain(name, { wavelengths, temperature });
    const within = domain([record.from, record.to], 25);
    assert.equal(within.wavelength, "within", name);
    assert.deepEqual(within.wavelengthRange, [record.from, record.to]);
    assert.equal(within.source, record.source);
    assert.equal(within.temperatureFit, "unknown");
    assert.equal(within.uncertainty, null);
    assert.equal(domain([record.from - 1e-6]).wavelength, "outside");
    assert.equal(domain([record.to + 1e-6]).wavelength, "outside");
    assert.equal(domain([record.from, NaN]).wavelength, "unavailable");
    assert.equal(domain([Infinity]).wavelength, "unavailable");
    assert.equal(domain([0]).wavelength, "unavailable");
    assert.equal(domain([]).wavelength, "unknown");
    assert.equal(domain([], Infinity).temperature, "unavailable");
    if (record.coldest === undefined) {
      assert.equal(within.temperature, "unknown");
      assert.equal(within.temperatureRange, null);
    } else {
      assert.deepEqual(within.temperatureRange, [record.coldest, record.hottest]);
      assert.equal(domain([], record.coldest).temperature, "within-lab");
      assert.equal(domain([], record.hottest).temperature, "within-lab");
      assert.equal(domain([], record.hottest + 1).temperature, "outside-lab");
      assert.equal(domain([], record.coldest - 1).temperature, "outside-lab");
    }
  }
});

test("the drop in longitudinal wave number agrees with direct subtraction away from the axis", () => {
  for (const [crystal, p, l, t, angle, x, y] of kept.waves) {
    const type = { bbo: "I", kdp: "II", ktp: "II", mgln: "0" }[crystal];
    const it = X.cut({ crystal, type, angle, temperature: t });
    const wave = it.wave(p, turn(l));
    const coefficients = it.fall(p, turn(l));
    const drop = wave(0, 0) - wave(x, y);
    near(X.fallBy(coefficients, x, y), drop, 1e-11, crystal);
    near(X.fallBy(X.scaled(coefficients, -2), -x / 2, -y / 2), drop, 1e-11, crystal);
  }
  // At this angle the ordinary-wave difference vanishes in a direct subtraction.
  const it = X.cut({ crystal: "bbo", type: "I" });
  const omega = turn(0.81);
  const q = 1e-10;
  share(X.fallBy(it.fall("o", omega), q, 0), q ** 2 / (2 * it.k("o", omega)), 1e-12);
});

test("a nondegenerate type-II pair can reverse the required poling order", () => {
  const options = { crystal: "ktp", type: "II" };
  const pair = { pump: 0.5, signal: 1.5 }; // idler wavelength 0.75 µm
  const period = X.matchPeriod(options, pair);
  const it = X.cut({ ...options, period });
  const kz = (mode, wavelength) => 2 * Math.PI * X.index("ktp", mode, wavelength) / wavelength;
  const bare = kz("y", 0.5) - kz("y", 1.5) - kz("z", 0.75);
  assert.equal(it.order(pair.pump), 1);
  assert.equal(it.order(pair.pump, pair.signal), -1);
  near(bare + 2 * Math.PI / period, 0, 1e-13);
  near(it.mismatch(turn(pair.pump), turn(pair.signal)), 0, 1e-13);
  near(X.matchTemperature({ ...options, period }, pair), 25, 1e-6);

  // Here the preferred order switches signs on warming, but neither sign can match.
  const poled = { ...options, period: 10 };
  assert.equal(X.cut({ ...poled, temperature: 20 }).order(0.539), -1);
  assert.equal(X.cut({ ...poled, temperature: 150 }).order(0.539), 1);
  assert.equal(X.matchTemperature(poled, { pump: 0.539 }), null);
});

test("frequency conversion, transverse components and the sign of the mismatch", () => {
  const it = X.cut({ crystal: "bbo", type: "II", angle: 0.72 });
  const p = turn(0.405);
  const s = turn(0.81);
  near(turn(s), 0.81, 1e-15);
  near(X.outside(X.sideways(-0.2, s), s), -0.2, 1e-15);
  assert.ok(Number.isNaN(X.outside(2 * s / X.LIGHT, s)));
  assert.ok(Number.isNaN(it.wave("o", s)(100, 0)));
  near(it.mismatch(p, s, [0.2, 0.1]), it.k("e", p) - it.wave("e", s)(0.2, 0.1)
    - it.wave("o", s)(-0.2, -0.1), 1e-12);
  assert.equal(X.matching(0), 1);
  near(X.matching(1.3, "gauss"), Math.exp(-(1.3 ** 2) / 6), 1e-15);
  assert.throws(() => X.matching(1, "typo"), RangeError);
});

test("Boyd and Kleinman focusing agrees with direct integration on the original coordinate", () => {
  // Midpoint quadrature of the real part on [0, sharp]. The other half is its conjugate.
  for (const [sharp, miss] of [[0.01, 0], [0.5, 0.3], [1.22, 0.818], [2.84, 0.573],
    [2.84, -1.5], [8, 0.4], [30, 0.2], [0.05, 40]]) {
    const h = sharp / 40000;
    let sum = 0;
    for (let i = 0; i < 40000; i++) {
      const t = h * (i + 0.5);
      sum += (Math.cos(miss * t) + t * Math.sin(miss * t)) / (1 + t * t);
    }
    share(X.focusing(sharp, miss), (h * sum) ** 2 / sharp, 3e-5, [sharp, miss]);
  }
  near(X.focusing(2.84, 0.573), 1.068, 1e-3);
  near(X.focusing(1e-10, 2e10) / 1e-10, (Math.sin(2) / 2) ** 2, 1e-6);
});

test("wide Gaussian beam against the coupled equations integrated in concentric rings", () => {
  const options = { crystal: "ktp", type: "0" };
  const it = X.cut({ ...options, period: X.matchPeriod(options, { pump: 0.532 }) });
  const [length, waist, power, fundamental] = [5000, 400, 4e4, 1.064];
  const peak = (2 * power) / (Math.PI * (waist * 1e-4) ** 2);
  let sum = 0;
  for (let i = 0; i < 200; i++) {
    sum += X.double(it, { fundamental, length, intensity: (i + 0.5) * peak / 200 }) / 200;
  }
  const beam = X.doubleBeam(it, { fundamental, length, waist, power });
  share(beam.share, sum, 1e-3);
  share(beam.inside, peak, 1e-14);
  assert.ok(beam.share > 0.2 && beam.share < beam.weak);
  near(X.given(0.0009999), X.given(0.0010001), 3e-7);
  assert.ok(X.given(1e4) < 1 && X.given(1e4) > 0.98);
});

test("zero conversion is distinct from invalid inputs and excessive integration costs", () => {
  const options = { crystal: "ktp", type: "0" };
  const it = X.cut({ ...options, period: 9 });
  const wave = { fundamental: 1.064, length: 8000, intensity: 1 };
  const beam = { fundamental: 1.064, length: 8000, waist: 40, power: 3 };
  assert.equal(X.double(it, { ...wave, intensity: 0 }), 0);
  assert.equal(X.doubleBeam(it, { ...beam, power: 0 }).share, 0);
  assert.equal(X.doubleBeam(it, { ...beam, length: 0 }).share, 0);
  assert.equal(X.focusing(0), 0);
  assert.equal(X.given(Number.MAX_VALUE), 1);
  for (const invalid of [0, -1, NaN, Infinity, "1"]) {
    assert.throws(() => X.turn(invalid), RangeError);
    assert.throws(() => X.index("ktp", "x", invalid), RangeError);
    assert.throws(() => X.double(it, { ...wave, fundamental: invalid }), RangeError);
    assert.throws(() => X.doubleBeam(it, { ...beam, waist: invalid }), RangeError);
  }
  for (const invalid of [-1, NaN, Infinity, "1"]) {
    assert.throws(() => X.double(it, { ...wave, intensity: invalid }), RangeError);
    assert.throws(() => X.doubleBeam(it, { ...beam, power: invalid }), RangeError);
    assert.throws(() => X.given(invalid), RangeError);
    assert.throws(() => X.focusing(invalid), RangeError);
  }
  assert.throws(() => X.cut({ ...options, temperature: NaN }), RangeError);
  assert.throws(() => X.index("ktp", "constructor", 1.064), RangeError);
  assert.throws(() => it.wave("x", turn(1.064)), RangeError);
  assert.throws(() => it.fall("o", turn(1.064)), RangeError);
  assert.throws(() => it.k("e", turn(1.064)), RangeError);
  assert.throws(() => it.order(1, 0.5), RangeError);
  assert.throws(() => X.focusing(1, Infinity), RangeError);
  assert.throws(() => X.focusing(1, 1e8), /step count/);
  assert.throws(() => X.double(it, { ...wave, intensity: 1e30 }), /step count/);
});

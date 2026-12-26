import test from "node:test";
import assert from "node:assert/strict";
import { lines, multiplet, spectrum } from "../js/spectrum.js";

const singlet = { ppm: 0, h: 6, n: 0, j: 0 };

test("each multiplet counts all equally likely neighbour orientations", () => {
  const names = ["singlet", "doublet", "triplet", "quartet", "quintet", "sextet", "septet"];
  for (const [n, name] of names.entries()) {
    assert.equal(multiplet(n), name);
    const counts = new Map();
    for (let mask = 0; mask < 2 ** n; mask++) {
      let hz = 0;
      for (let i = 0; i < n; i++) hz += mask & (1 << i) ? 4 : -4;
      counts.set(hz, (counts.get(hz) ?? 0) + 1);
    }
    const result = lines([{ ppm: 0, h: 3, n, j: n ? 8 : 0 }]);
    assert.equal(result.length, n + 1);
    for (const [i, line] of result.entries()) {
      const hz = 4 * n - 8 * i;
      assert.equal(line.ppm, hz / 400);
      assert.equal(line.area, 3 * counts.get(hz) / 2 ** n);
    }
  }
});

test("splitting is fixed in Hz, retaining group indices and lines beyond the window", () => {
  const groups = [{ ppm: -1, h: 3, n: 2, j: 7.2 }, { ppm: 15, h: 2, n: 3, j: 7.2 }];
  for (const mhz of [60, 400, 800]) {
    const result = lines(groups, mhz);
    assert.deepEqual(result.map(l => l.group), [1, 1, 1, 1, 0, 0, 0]);
    assert.deepEqual(result.map(l => l.area), [0.25, 0.75, 0.75, 0.25, 0.75, 1.5, 0.75]);
    assert.ok(result[0].ppm > 15 && result.at(-1).ppm < -1);
    for (const i of [1, 2, 3, 5, 6]) {
      assert.ok(Math.abs((result[i - 1].ppm - result[i].ppm) * mhz - 7.2) < 3e-12);
    }
  }
});

test("coincident lines add, with the requested full width and total area", () => {
  const s = spectrum([singlet, singlet]);
  const half = 0.6 / 400;
  for (const sign of [-1, 1]) assert.equal(s.intensity(sign * half), s.intensity(0) / 2);
  assert.equal(s.integral(Infinity), 0);
  assert.equal(s.integral(0), 6);
  assert.equal(s.integral(-Infinity), 12);
  assert.ok(s.integral(1e16) > 0);
  assert.equal(s.intensity(-Infinity), 0);
});

// Direct time-domain check with no component list or Lorentzian formulas.
// Four-point Gauss–Legendre integration over 4,096 panels in u = π widthHz t.
function transform({ ppm, n, j }, mhz, widthHz, query) {
  const frequency = 2 * (query - ppm) * mhz / widthHz;
  const step = 40 / 4096;
  let intensity = 0;
  let integral = 0.5;
  for (const side of [-1, 1]) {
    const root = Math.sqrt((3 + side * 2 * Math.sqrt(6 / 5)) / 7);
    const weight = step * (18 - side * Math.sqrt(30)) / 72;
    for (const node of [-root, root]) {
      for (let i = 0; i < 4096; i++) {
        const u = step * (i + (1 + node) / 2);
        const signal = weight * Math.exp(-u) * Math.cos(j * u / widthHz) ** n;
        intensity += signal * Math.cos(frequency * u);
        integral -= signal * Math.sin(frequency * u) / (Math.PI * u);
      }
    }
  }
  return { intensity, integral };
}

test("line shapes and integrals agree with the Fourier transform of the free decay", t => {
  let worst = 0;
  let where;
  for (let n = 0; n <= 6; n++) {
    const g = { ppm: 4.2, h: 3, n, j: n ? 7.2 : 0 };
    const mhz = [60, 400, 800][n % 3];
    const width = [0.2, 1.2, 4, 8, 4, 8, 4][n];
    const s = spectrum([g], mhz, width);
    for (const offset of [-1.75, 0, 2.5]) {
      const query = g.ppm + offset * width / mhz;
      const expected = transform(g, mhz, width, query);
      const actual = {
        intensity: s.intensity(query) * Math.PI * width / (2 * mhz * g.h),
        integral: s.integral(query) / g.h,
      };
      for (const key of ["intensity", "integral"]) {
        const error = Math.abs(actual[key] - expected[key]);
        assert.ok(error < 2e-12, `${key} at n = ${n}, offset = ${offset}`);
        if (error > worst) {
          worst = error;
          where = `${key}, n = ${n}, offset = ${offset} widths`;
        }
      }
    }
  }
  t.diagnostic(`Largest normalised difference ${worst} (${where})`);
});

test("an empty spectrum is zero and unsupported inputs fail explicitly", () => {
  assert.equal(spectrum([]).intensity(0), 0);
  assert.equal(spectrum([]).integral(0), 0);
  for (const patch of [{ ppm: 16 }, { h: 0 }, { n: 7 }, { n: 1.5 }, { j: 7 }, { n: 2, j: 0 }]) {
    assert.throws(() => lines([{ ...singlet, ...patch }]), RangeError);
  }
  for (const weight of [0, -1, 0.5, "2", NaN, Infinity, Number.MAX_SAFE_INTEGER]) {
    assert.throws(() => lines([{ ...singlet, h: 3, weight }]), RangeError);
  }
  for (const mhz of [59, 801, NaN]) assert.throws(() => spectrum([], mhz), RangeError);
  for (const w of [0, 8.1, Infinity]) assert.throws(() => spectrum([], 400, w), RangeError);
  assert.throws(() => spectrum([]).integral(NaN), RangeError);
});

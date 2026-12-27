import test from "node:test";
import assert from "node:assert/strict";
import { waves, slab, metasurface, poling } from "@tonyxtyan/emkit";
import { fft, propagate, frequencyBin } from "@tonyxtyan/emkit/waves";

const energy = (re, im) => re.reduce((sum, x, j) => sum + x*x + im[j]*im[j], 0);

test("Wave engine · all three public modules use the package entry points", async () => {
  for (const [id, api] of Object.entries({ waves, slab, metasurface, poling }))
    assert.equal(await import("@tonyxtyan/emkit/" + id), api);
});

test("Wave engine · branch cut, zero limits and extreme scales", t => {
  assert.deepEqual(waves.sqrt([0, 0]), [0, 0]);
  assert.deepEqual(waves.sqrt([-4, -0]), [0, 2]);
  assert.deepEqual(waves.sqrt([-3, -4]), [1, -2]);
  assert.deepEqual(waves.div([1e308, 1e308], [1, 1]), [1e308, 0]);
  assert.deepEqual(waves.div([1e-305, -1e-305], [1e-305, 1e-305]), [0, -1]);
  assert.throws(() => waves.div([1, 1], [0, 0]), RangeError);
  assert.equal(waves.sinc(0), 1);
  let worst = 0;
  for (const m of [1e-300, 1, 1e300]) {
    for (const s of [-1, 1]) {
      const z = waves.sqrt([-3*m, 4*m*s]);
      worst = Math.max(worst, Math.hypot(z[0]/Math.sqrt(m)-1, z[1]/Math.sqrt(m)-2*s));
    }
  }
  t.diagnostic("Largest scaled square-root error " + worst);
  assert.ok(worst < 2e-15);
});

test("Wave engine · explicit complex Fourier sum, energy and inverse", t => {
  let direct = 0, balance = 0, inverse = 0;
  for (const n of [1, 2, 4, 8, 32, 64, 256, 1024, 2048, 4096]) {
    const a = Float64Array.from({length:n}, (_, j) => Math.cos(.13*j*j) + .1);
    const b = a.map((_, j) => Math.sin(.3*j) - .25);
    const re = a.slice(), im = b.slice();
    fft(re, im);
    if (n <= 64) for (let k = 0; k < n; k++) {
      let x = 0, y = 0;
      for (let j = 0; j < n; j++) {
        const phase = 2*Math.PI*((k*j)%n)/n;
        x += a[j]*Math.cos(phase) + b[j]*Math.sin(phase);
        y += b[j]*Math.cos(phase) - a[j]*Math.sin(phase);
      }
      direct = Math.max(direct, Math.hypot(re[k]-x, im[k]-y));
    }
    balance = Math.max(balance, Math.abs(energy(re,im)/(n*energy(a,b)) - 1));
    fft(re, im, true);
    for (let j = 0; j < n; j++) inverse = Math.max(inverse, Math.hypot(re[j]-a[j],im[j]-b[j]));
  }
  t.diagnostic(JSON.stringify({direct, balance, inverse}));
  assert.ok(direct < 1e-13 && balance < 2e-14 && inverse < 5e-15);
});

test("Wave engine · signed bins and an attenuated circular delay", t => {
  assert.deepEqual([0,1,2,3].map(k => frequencyBin(k,4,.5)), [0, Math.PI, -2*Math.PI, -Math.PI]);
  const n = 256, spacing = .25;
  const a = Float64Array.from({length:n}, (_, j) => j === n-3 ? 1 : 0);
  const b = a.map(x => -.5*x);
  const phase = a.map((_, j) => -frequencyBin(j,n,spacing)*7*spacing);
  const hr = phase.map(x => .4*Math.cos(x)), hi = phase.map(x => .4*Math.sin(x));
  const gains = [hr.slice(), hi.slice()];
  propagate(a,b,hr,hi);
  assert.deepEqual([hr,hi], gains);
  let worst = 0;
  for (let j = 0; j < n; ++j)
    worst = Math.max(worst, Math.hypot(a[j]-(j === 4 ? .4 : 0), b[j]+(j === 4 ? .2 : 0)));
  t.diagnostic("Largest absolute delay error " + worst);
  assert.ok(worst < 2e-15);
});

test("Wave engine · reject bad lengths, aliasing and invalid bin requests before mutation", () => {
  const x = Float64Array.of(1,2,3,4,5,6,7,8);
  const a = x.subarray(0,4), b = x.subarray(4), overlap = x.subarray(2,6);
  const original = x.slice();
  for (const run of [
    () => fft([],[]), () => fft([1,2,3],[1,2,3]), () => fft(a,[0]),
    () => fft(a,a), () => fft(a,overlap), () => propagate(a,b,overlap,b.slice()),
    () => propagate(a,b,[1],b.slice()), () => frequencyBin(1,1,1),
    () => frequencyBin(0,4,0), () => frequencyBin(-1,4,1)
  ]) assert.throws(run, RangeError);
  assert.deepEqual(x, original);
  fft(a,b);
  fft(a,b,true);
  assert.deepEqual(x, original);
});

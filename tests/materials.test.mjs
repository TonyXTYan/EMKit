import test from "node:test";
import assert from "node:assert/strict";
import { impulseResponse, permittivity, poles, sweepPermittivity, validateMaterial } from "../js/materials.js";

const w = 2*Math.PI*1e9;
const oscillator = (omega0, gamma, strength) =>
  ({ omega0: omega0*w, gamma: gamma*w, strength: strength*w*w });
const medium = (...oscillators) => ({ epsilonInf: 1.5, oscillators });

test("Causal Lorentz kernels agree with the complex frequency response in all damping regimes", t => {
  // Integrate in scaled time u = ωref t with a Simpson rule. The slowest
  // exponential in the tests is exp(−u/4). End the integral at u=160.
  let worst = 0, where;
  for (const gamma of [.5,2,3]) {
    const m = medium(oscillator(1,gamma,.75));
    assert.equal(impulseResponse(m,-1/w),0);
    assert.equal(impulseResponse(m,0),0);
    for (const f of [.35,1,1.7]) {
      const n = 32768, h = 160/n;
      let re = m.epsilonInf, im = 0;
      for (let i=0; i<=n; i++) {
        const u = i*h;
        const weight = (i===0 || i===n ? 1 : i%2 ? 4 : 2)*h/3;
        const p = weight*impulseResponse(m,u/w)/w;
        re += p*Math.cos(f*u);
        im -= p*Math.sin(f*u);
      }
      const [r,s] = permittivity(m,f*w);
      const error = Math.hypot(r-re,s-im);
      if (error > worst) { worst = error; where = { gamma,f }; }
      assert.ok(error < 1e-9);
      assert.ok(s < 0);
    }
  }
  t.diagnostic("Maximum complex discrepancy " + worst + " at " + JSON.stringify(where));
});

test("Drude response, pole locations and a mixed frequency sweep", t => {
  const drude = oscillator(0,.2,2);
  const m = medium(drude,oscillator(2,.5,3));
  const frequencies = Float64Array.from([.001,.8,1,1.1,2,3,8],f => f*w);
  const sweep = sweepPermittivity(m,frequencies);
  let worst = 0;
  for (const [i,omega] of frequencies.entries()) {
    const f = omega/w;
    const lorentz = (4-f*f)**2 + (.5*f)**2;
    const re = 1.5 - 2/(f*f+.04) + 3*(4-f*f)/lorentz;
    const im = -.4/(f*(f*f+.04)) - 1.5*f/lorentz;
    const error = Math.hypot(re-sweep[2*i],im-sweep[2*i+1])/Math.hypot(re,im);
    worst = Math.max(worst,error);
    assert.ok(error < 3e-15);
  }
  t.diagnostic("Maximum mixed relative error " + worst);
  assert.ok(Math.abs(impulseResponse(medium(drude),5/w)/w - 10*(1-Math.exp(-1))) < 1e-14);
  assert.deepEqual(poles(drude)[0],[0,0]);
  for (const gamma of [0,.2,2,3,1e12]) {
    const [a,b] = poles(oscillator(1,gamma,2));
    assert.ok(a[1] >= 0 && b[1] >= 0);
    assert.ok(Math.abs((a[0]*b[0]-a[1]*b[1])/(w*w)+1) < 1e-14);
    assert.ok(Math.abs((a[1]+b[1])/w - gamma) <= 1e-14*(1+gamma));
  }
});

test("Background, a lossless zero and an unresolved pole remain distinct", () => {
  assert.deepEqual(permittivity({epsilonInf:2},w),[2,0]);
  assert.equal(permittivity({epsilonInf:1,oscillators:[oscillator(0,0,1)]},w)[0],0);
  assert.throws(() => permittivity(medium(oscillator(1,0,1)),w),RangeError);
  for (const omega of [-1,0,NaN,Infinity]) assert.throws(() => permittivity(medium(),omega),RangeError);
  for (const x of [oscillator(-1,1,1),oscillator(0,-1,1),oscillator(1,1,0),undefined])
    assert.throws(() => validateMaterial(medium(x)),RangeError);
  assert.throws(() => validateMaterial({epsilonInf:0}),RangeError);
  assert.throws(() => impulseResponse(medium(),NaN),RangeError);
});

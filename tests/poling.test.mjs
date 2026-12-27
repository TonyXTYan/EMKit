import test from "node:test";
import assert from "node:assert/strict";
import { alternating, exchange, medium, simulate } from "../js/poling.js";

const ktp = { crystal: "ktp", nm: 1064, width: 100, intensity: 1.1,
  temperature: 40, walk: true, gvd: true, chirp: 0, signs: alternating(64) };
ktp.period = medium(ktp).period;

test("Matched plane wave depletes as tanh² and returns under reversed coupling", t => {
  let worst = 0;
  for (const strength of [0, 0.5, 1.5, 3]) {
    const a = [1], b = [0], u = [0], v = [0];
    for (let j = 0; j < 1000; j++) exchange(a,b,u,v,strength/1000,0);
    const error = Math.abs(v[0]**2 - Math.tanh(strength)**2);
    worst = Math.max(worst, error);
    assert.ok(error < 1e-6);
    for (let j = 0; j < 1000; j++) exchange(a,b,u,v,-strength/1000,0);
    assert.ok(Math.hypot(a[0]-1,b[0],u[0],v[0]) < 1e-12);
  }
  t.diagnostic("Worst matched power error " + worst);
});

test("Low-power complex harmonic agrees with a signed-domain endpoint integral", t => {
  // At the centre of the incident pulse A=1. With no linear propagation,
  // integrate i g d(z) exp(−i Δk z) by endpoint differences in each domain.
  let worst = 0;
  for (const signs of ["++", "+-", "+--+++--", "+-".repeat(16)]) {
    const p = { ...ktp, signs, intensity: 1e-9, walk: false, gvd: false, chirp: 8 };
    const s = simulate(p);
    const k = s.mismatch, g = s.g * Math.sqrt(p.intensity);
    let re = 0, im = 0;
    for (let i = 0; i < signs.length; i++) {
      const x = k*s.frames[i].z, y = k*s.frames[i+1].z;
      const c = (signs[i] === "+" ? g : -g) / k;
      re += c * (Math.cos(x) - Math.cos(y));
      im += c * (Math.sin(y) - Math.sin(x));
    }
    const end = s.frames.at(-1);
    const error = Math.hypot(end.u[128]-re,end.v[128]-im);
    worst = Math.max(worst, error);
    assert.ok(error < 1e-13);
  }
  t.diagnostic("Worst complex harmonic error " + worst);
});

test("An unconverted Gaussian broadens with the analytical GVD width", t => {
  // Zero coupling is the normalised incident-profile limit as intensity → 0.
  const s = simulate({ ...ktp, width: 60, intensity: 0, signs: alternating(128) });
  const f = s.frames.at(-1);
  const initialVariance = 60**2/(8*Math.LN2);
  const expected = initialVariance + (s.beta1*s.length)**2/(4*initialVariance);
  const mean = f.a.reduce((sum,x,i) => sum + (x*x + f.b[i]**2),0);
  const variance = f.a.reduce((sum,x,i) => sum + (x*x + f.b[i]**2)*(s.t0+i*s.dt)**2,0)/mean;
  t.diagnostic("Relative variance error " + Math.abs(variance/expected-1));
  assert.ok(Math.abs(variance/expected-1) < 2e-10);
  assert.equal(f.harmonic,0);
});

test("Pulse energy is conserved and SH conversion converges under refinement", t => {
  for (const spec of [ktp, { ...ktp, crystal: "mgln", nm: 1550, width: 180, chirp: 6 }]) {
    const p = { ...spec, period: medium(spec).period };
    const base = simulate(p);
    const fine = simulate(p,{ samples: 512, refinement: 4 });
    const delta = Math.abs(base.frames.at(-1).harmonic - fine.frames.at(-1).harmonic);
    t.diagnostic([p.crystal,base.slip,base.frames.at(-1).harmonic,delta,base.error,fine.error].join(" "));
    assert.ok(Math.max(base.error,fine.error) < 5e-12);
    assert.ok(delta < 0.002);
    if (p.crystal === "ktp") {
      assert.ok(Math.abs(base.delay-0.62578786) < 1e-6);
      const matched = simulate({ ...p, walk: false });
      assert.ok(matched.frames.at(-1).harmonic > base.frames.at(-1).harmonic);
      // Positive delay sends the harmonic towards larger retarded time.
      const f = base.frames.at(-1);
      assert.ok(f.u.reduce((s,x,i) => s + (x*x+f.v[i]**2)*(base.t0+i*base.dt),0) > 0);
    }
  }
});

test("Malformed gratings and unsupported material and pulse inputs are rejected", () => {
  for (const invalid of [{ signs: "+-+" }, { signs: "+?" }, { crystal: "bbo" },
    { width: 0 }, { temperature: NaN }, { nm: 940 }, { walk: 1 }, { period: Infinity }])
    assert.throws(() => simulate({ ...ktp, ...invalid }), RangeError);
  assert.throws(() => simulate(ktp, { samples: 255 }), RangeError);
  assert.throws(() => alternating(0), RangeError);
});

if (process.env.EMKIT_POLING_STUDY === "1") {
  test("High-intensity endpoint study against refined pulse propagation", t => {
    let worst = 0, where;
    for (const crystal of ["ktp","mgln"]) for (const nm of [1050,1600])
      for (const width of [60,1000]) for (const chirped of [false,true]) {
        const p = { crystal,nm,width,temperature:150,intensity:3,
          chirp:chirped ? 20 : 0, signs:alternating(128) };
        p.period = chirped ? 30 : medium(p).period;
        const coarse = simulate(p);
        const fine = simulate(p, { samples:512, refinement:4 });
        const error = Math.abs(coarse.frames.at(-1).harmonic - fine.frames.at(-1).harmonic);
        if (error > worst) {
          worst = error;
          where = { crystal,nm,width,chirped };
        }
        assert.ok(error < 0.001);
        assert.ok(Math.max(coarse.error,fine.error) < 5e-12);
      }
    t.diagnostic("Worst conversion change " + worst + " at " + JSON.stringify(where));
  });
}

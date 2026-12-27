import test from "node:test";
import assert from "node:assert/strict";
import {createHysteresis,gaussianRelays,harmonics,relaySweep} from "../js/hysteresis.js";

const mu0 = 1/(8.8541878128e-12*299792458**2);
const relays = [
  {down:-2,up:2,weight:3},
  {down:-1,up:1,weight:2},
  {down:0,up:3,weight:1}
];
const near = (a,b,tol=1e-13) => assert.ok(Math.abs(a-b)<=tol,a+" vs "+b);

test("Minor-loop closure, weighted populations and heat at exact threshold crossings", () => {
  const model = createHysteresis({relays,initialField:-4});
  assert.equal(model.saturation,6);
  const a=model.trace([2,0]);
  assert.deepEqual([...a.M],[4,4]);
  const turn = model.snapshot();
  assert.equal(turn.upCount,2);
  assert.equal(turn.upFraction,5/6);
  const b=model.trace([-1,2]);
  assert.deepEqual([...b.M],[0,4]);
  assert.deepEqual(model.snapshot().state,turn.state);
  const c=model.trace([3,-4]);
  assert.deepEqual([...c.M],[6,-6]);
  const heat=[...a.lost,...b.lost,...c.lost];
  const expected=[16,0,4,4,3,19];
  for (const [i,v] of heat.entries()) near(v/mu0,expected[i]);
  // A full major loop plus a second cycle of the narrow relay.
  near((a.work+b.work+c.work)/mu0,2*(3*4 + 2*2 + 1*3 + 2*2));
  const state = model.snapshot();
  state.state.fill(1);
  assert.equal(model.snapshot().upCount,0);
});

test("Open path work uses switch fields, independent of intermediate samples", t => {
  const coarse=createHysteresis({relays,initialField:-4});
  const fine=createHysteresis({relays,initialField:-4});
  const a=coarse.trace([4,-.5]), b=fine.trace([-2,0,1,2,3,4,1,0,-.5]);
  // H dB integral. The return from +4 crosses only the last down threshold.
  const work=mu0*((.5**2-4**2)/2 + 2*(3*2 + 2*1 + 1*3 - 1*0));
  t.diagnostic("Absolute work error "+Math.abs(a.work-work)+" J/m³");
  near(a.work,work,1e-18);
  near(a.loss,b.loss,1e-18);
  assert.deepEqual(coarse.snapshot(),fine.snapshot());
});

test("A periodic relay generates the predicted odd harmonics with the correct lag", t => {
  const level=1200, amplitude=100, threshold=35;
  const model=createHysteresis({relays:[{down:-threshold,up:threshold,weight:level}]});
  const lag=Math.asin(threshold/amplitude);
  const samples=8192, r=model.cycle({amplitude,samples,order:15});
  // For H = −A cos θ the relay is −level sign(cos(θ−lag)).
  // Each of the two discrete jumps can lag by one bin. Replacing a
  // step by its left-end hold gives an O(1/N) harmonic error.
  near(r.loss/(4*mu0*level*threshold),1);
  near(r.work,r.loss);
  near(r.spectrum.dc,0);
  let even=0,odd=0;
  for (const [i,[x,y]] of r.spectrum.peaks.entries()) {
    const k=i+1;
    if (k%2===0) even=Math.max(even,Math.hypot(x,y)/level);
    else {
      const weight = -4*(-1)**((k-1)/2)/(Math.PI*k);
      odd=Math.max(odd,Math.hypot(x/level-weight*Math.cos(k*lag),y/level+weight*Math.sin(k*lag)));
    }
  }
  t.diagnostic("Maximum scaled even magnitude "+even+", odd phasor error "+odd);
  assert.ok(even<1e-13 && odd<8/samples);
});

test("Reversible saturation stores the integral of H dB and returns it on reversal", t => {
  const ms=5000,scale=25;
  const model=createHysteresis({relays:[{down:-200,up:200,weight:1}],reversible:{ms,scale}});
  const a=model.trace([100]);
  let work=0;
  const n=32768, h=100/n;
  for (let i=0; i<n; i++) {
    const H=(i+.5)*h;
    work+=mu0*H*(1+ms/scale/Math.cosh(H/scale)**2)*h;
  }
  t.diagnostic("Relative reversible work error "+Math.abs(a.work/work-1));
  assert.ok(Math.abs(a.work/work-1)<2e-9);
  near(model.trace([0]).work,-a.work);
  assert.equal(a.loss,0);
});

test("Symmetric Gaussian relay populations saturate and cancel even harmonics", t => {
  const ms=1e5, coercivity=60;
  const population=gaussianRelays({ms,coercivity,coercivitySpread:10,biasSpread:5});
  let calls=0;
  const model=createHysteresis({relays:population,relaySweep(...args) {
    calls++;
    return relaySweep(...args);
  }});
  const loop=model.cycle({amplitude:180});
  assert.equal(calls,2);
  assert.equal(population.length,225);
  near(Math.min(...loop.M)/ms,-1);
  near(Math.max(...loop.M)/ms,1);
  const even = loop.spectrum.peaks.filter((_,i)=>i%2).map(z=>Math.hypot(...z)/ms);
  const error = Math.abs(loop.loss/(4*mu0*ms*coercivity)-1);
  t.diagnostic("Relative saturated cycle error "+error+", peak scaled even term "+Math.max(...even));
  assert.ok(error<1e-13 && Math.max(...even)<1e-13);
});

test("No failed sweep mutates memory, invalid states and underresolved harmonics are rejected", () => {
  const model=createHysteresis({relays,initialField:-4});
  const old=model.snapshot();
  assert.throws(()=>model.trace([4,NaN]),RangeError);
  assert.throws(()=>model.cycle({amplitude:4,samples:8,order:4}),RangeError);
  assert.deepEqual(model.snapshot(),old);
  assert.throws(()=>createHysteresis({relays,initialField:-4,initialState:[1,-1,1]}),RangeError);
  assert.throws(()=>createHysteresis({relays:[{down:1,up:1,weight:1}]}),RangeError);
  assert.throws(()=>gaussianRelays({ms:0}),RangeError);
  assert.throws(()=>harmonics([1,2,3],1),RangeError);
  const a=new Float64Array([1]);
  assert.throws(()=>relaySweep(a,a.slice(),a.slice(),a.slice(),a),RangeError);
});

test("A failed cycle rolls back the conditioning excursion and preserves relay signs", () => {
  let calls=0;
  const model=createHysteresis({relays,initialField:6,relaySweep(...args) {
    if (++calls===2) throw new RangeError("Sweep outside configured batch size");
    return relaySweep(...args);
  }});
  const before=model.snapshot();
  assert.throws(()=>model.cycle({amplitude:4}),RangeError);
  assert.equal(calls,2);
  assert.deepEqual(model.snapshot(),before);
});

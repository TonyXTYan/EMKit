import test from "node:test";
import assert from "node:assert/strict";
import {branches,evolve,sideband} from "../js/resonator.js";

function seed(n,epsilon) {
  const im = Float64Array.from({length:n},(_,j)=>epsilon*Math.cos(4*Math.PI*j/n));
  return {re:im.map(x=>Math.SQRT2+x),im};
}

test("Kerr ring · bistability, exact folds, cusp and zero pump",t=>{
  const detuning = 3, drive = Math.sqrt(5);
  const states = branches({drive,detuning});
  // F² = 5 factors the cubic into (I−1)(I²−5I+5).
  const expected = [1,(5-Math.sqrt(5))/2,(5+Math.sqrt(5))/2];
  assert.deepEqual(states.map(s=>s.stability),["stable","unstable","stable"]);
  let worst = 0;
  for (const [index,{re,im,intensity,slope}] of states.entries()) {
    const d = detuning-re*re-im*im;
    worst = Math.max(worst,Math.abs(intensity-expected[index]),Math.abs(d*im-re+drive),
      Math.abs(-im-d*re),Math.abs(re*re+im*im-intensity));
    assert.equal(slope<0,index===1);
  }
  assert.ok(worst<5e-14);
  const fold = branches({drive:Math.SQRT2,detuning:2});
  assert.deepEqual(fold.map(s=>s.stability),["marginal","stable"]);
  assert.ok(Math.abs(fold[0].intensity-1)<1e-14 && Math.abs(fold[1].intensity-2)<1e-14);
  const cusp = branches({detuning:Math.sqrt(3),drive:Math.sqrt(8/(3*Math.sqrt(3)))});
  assert.deepEqual(cusp.map(s=>s.stability),["marginal"]);
  assert.equal(branches({detuning:-4,drive:3}).length,1);
  assert.equal(branches({detuning:1,drive:0})[0].intensity,0);
  t.diagnostic("Worst absolute cubic root, intensity or quadrature residual "+worst);
});

test("Kerr ring · exact unforced travelling harmonic with loss and nonlinear phase",t=>{
  const n = 32, duration = .8, detuning = -.4, dispersion = -.2, m = -3, amplitude = .8;
  const angles = Float64Array.from({length:n},(_,j)=>2*Math.PI*m*j/n);
  const initial = {re:angles.map(x=>amplitude*Math.cos(x)),im:angles.map(x=>amplitude*Math.sin(x))};
  const decay = amplitude*Math.exp(-duration);
  const phase = -(detuning+dispersion*m*m/2)*duration+amplitude**2*(1-Math.exp(-2*duration))/2;
  const errors = [32,64,128].map(steps=>{
    const out = evolve(initial,{duration,detuning,dispersion,drive:0,steps});
    assert.equal(out.spectrum.mode[n+m],m);
    assert.ok(Math.abs(out.combPower-decay**2)<2e-14);
    return Math.max(...angles.map((x,j)=>Math.hypot(out.re[j]-decay*Math.cos(x+phase),
      out.im[j]-decay*Math.sin(x+phase))/decay));
  });
  t.diagnostic("Worst relative harmonic field error "+errors);
  assert.ok(errors[2]<5e-6 && errors[0]/errors[1]>3.9 && errors[1]/errors[2]>3.9);
});

// Independent integration of the two driven quadratures without operator splitting.
function referenceCW(detuning,drive,duration) {
  const f = ([x,y])=>[drive-x+(detuning-x*x-y*y)*y,-y-(detuning-x*x-y*y)*x];
  const h = duration/4096;
  let v = [0,0];
  const next = (k,scale)=>v.map((x,j)=>x+scale*k[j]);
  for (let i=0; i<4096; ++i) {
    const a = f(v), b = f(next(a,h/2)), c = f(next(b,h/2)), d = f(next(c,h));
    v = v.map((x,j)=>x+h*(a[j]+2*b[j]+2*c[j]+d[j])/6);
  }
  return v;
}

test("Kerr ring · turn-on transient from vacuum versus independent RK4",t=>{
  const initial = {re:new Float64Array(8),im:new Float64Array(8)};
  const detuning = 2.7, drive = 2.2, duration = 1.5;
  const [x,y] = referenceCW(detuning,drive,duration);
  const errors = [128,256,512].map(steps=>{
    const out = evolve(initial,{duration,detuning,dispersion:.01,drive,steps,sampleEvery:37});
    assert.equal(out.samples.at(-1).time,duration);
    assert.equal(out.combPower,0);
    return Math.hypot(out.re[0]-x,out.im[0]-y)/Math.hypot(x,y);
  });
  t.diagnostic("Relative driven transient errors "+errors);
  assert.ok(errors[2]<2e-5 && errors[0]/errors[1]>3.9 && errors[1]/errors[2]>3.9);
  assert.equal(initial.re[0],0);
});

test("Kerr ring · mode two grows on a homogeneously stable branch",t=>{
  const detuning = 2, drive = Math.SQRT2, dispersion = 1, duration = .5;
  const options = {intensity:2,detuning,dispersion};
  assert.equal(sideband({...options,mode:0}).stability,"stable");
  assert.equal(sideband({...options,mode:3}).stability,"stable");
  assert.equal(sideband({...options,mode:65536}).stability,"stable");
  assert.equal(sideband({...options,mode:1}).stability,"unstable");
  const pair = sideband({...options,mode:2});
  assert.deepEqual(sideband({...options,mode:-2}),pair);
  assert.equal(pair.growth,1);
  const epsilon = 1e-5;
  const out = evolve(seed(64,epsilon),{duration,detuning,drive,dispersion,steps:512});
  const measured = Math.log(2*out.spectrum.power[2]/epsilon**2)/(2*duration);
  assert.ok(Math.abs(measured-pair.growth)<2e-6);
  t.diagnostic("Predicted and measured mode-two growth "+[pair.growth,measured]);
});

test("Kerr ring · saturation transfers power into higher even modes",t=>{
  const run = (n,steps)=>evolve(seed(n,.01),{duration:6,steps,detuning:2,drive:Math.SQRT2,
    dispersion:1,sampleEvery:steps/8});
  const coarse = run(128,2000), fine = run(128,4000), wide = run(256,4000);
  const {power} = fine.spectrum;
  assert.ok(fine.combPower>.3 && power[2]>.15 && power[4]>.005 && power[6]>.0002);
  assert.ok(Math.abs(power[2]-power.at(-2))<1e-12 && power[3]<1e-18);
  const change = Math.abs(coarse.combPower/fine.combPower-1);
  const grid = Math.abs(fine.combPower/wide.combPower-1);
  const energy = Math.abs(fine.combPower+power[0]-fine.samples.at(-1).meanPower);
  assert.ok(change<1e-4 && grid<1e-10 && energy<1e-12);
  assert.ok(fine.samples.every(s=>s.highFraction<1e-12));
  t.diagnostic("Off-pump power "+fine.combPower+", relative step and grid changes "+[change,grid]+
    ", absolute Parseval residual "+energy);
});

test("Kerr ring · fail explicitly on invalid parameters or fields",()=>{
  for (const bad of [{drive:-1},{detuning:Infinity},{drive:1e200}])
    assert.throws(()=>branches({drive:0,detuning:0,...bad}),RangeError);
  for (const bad of [{intensity:-1},{mode:1.5},{dispersion:NaN}])
    assert.throws(()=>sideband({mode:0,detuning:0,intensity:0,dispersion:0,...bad}),RangeError);
  for (const bad of [{steps:0},{duration:-1},{sampleEvery:1.5},{dispersion:NaN}])
    assert.throws(()=>evolve(seed(32,.1),{duration:1,steps:8,detuning:0,dispersion:1,drive:1,...bad}),RangeError);
  const x = new Float64Array(8);
  assert.throws(()=>evolve({re:x,im:x},{duration:1,steps:1,detuning:0,dispersion:1,drive:1}),RangeError);
});

test("Kerr ring · two unresolved folds cannot both be double roots",()=>{
  function centralDrive(delta) {
    const detuning = Math.sqrt(3)+delta, centre = 2*detuning/3;
    // The intensity cubic has no quadratic term about its inflection.
    const drive = Math.sqrt(centre*(1+(detuning-centre)**2));
    return branches({detuning,drive}).map(s=>s.stability);
  }
  assert.deepEqual(centralDrive(0),["marginal"]);
  assert.throws(()=>centralDrive(1e-11),/distinguish the two folds/);
  assert.deepEqual(centralDrive(1e-7),["stable","unstable","stable"]);
  assert.deepEqual(centralDrive(-1e-7),["stable"]);
});

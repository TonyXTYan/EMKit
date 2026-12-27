import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  kernels, threeWave, kerr, nlse, nonlinearMaxwell, resonator, hysteresis
} from "@tonyxtyan/emkit";
import {compareDoubling,compareSidebands,compareKerr} from "../examples/nonlinear.mjs";

const module = new WebAssembly.Module(readFileSync(new URL(import.meta.resolve("@tonyxtyan/emkit/fields-simd.wasm"))));
const fast = kernels.createKernels(module);
const vec = (n,f=()=>0) => Float64Array.from({length:n},(_,j)=>f(j));
function maxError(a,b) {
  assert.equal(a.length,b.length);
  let d=0;
  for (let i=0;i<a.length;i++) d=Math.max(d,Math.abs(a[i]-b[i]));
  return d;
}
const fieldError = (a,b) => Math.max(maxError(a.re,b.re),maxError(a.im,b.im));

test("Two lower modes reduce to the existing second-harmonic exchange", t => {
  for (const backend of [{},fast]) {
    const d=compareDoubling(backend);
    t.diagnostic(JSON.stringify(d));
    assert.ok(d.converted>.1 && d.fundamentalError<1e-12 && d.harmonicError<1e-12);
  }
});

test("A weak four-wave seed converges to the resolved optical sidebands", t => {
  for (const backend of [{},fast]) {
    let prior=Infinity;
    for (const steps of [32,64,128,256]) {
      const d=compareSidebands(steps,backend);
      const error=Math.max(d.signalError,d.idlerError);
      assert.ok(d.gain>1.2 && error<prior/3);
      prior=error;
    }
    t.diagnostic("Largest sideband error in seed units at 256 steps "+prior);
    assert.ok(prior<2e-7);
  }
});

test("Weak cubic Maxwell slab reproduces Kerr phase and third-harmonic generation", t => {
  for (const backend of [{},fast]) {
    let prev={phaseRelativeError:Infinity,thirdRelativeError:Infinity};
    for (const n of [32,64,128]) {
      const d=compareKerr(n,backend);
      assert.ok(d.phaseRelativeError<prev.phaseRelativeError/3);
      assert.ok(d.thirdRelativeError<prev.thirdRelativeError/3);
      prev=d;
    }
    t.diagnostic(JSON.stringify(prev));
    assert.ok(prev.phaseRelativeError<1e-4 && prev.thirdRelativeError<.005);
  }
});

test("Pair tails, domain changes, coherent signs and arbitrary Kerr rotations", t => {
  let worst=0;
  for (const n of [1,2,3,16,31]) {
    const input=vec(6*n,i=>.3*Math.sin(i+1));
    const opts={input,frequencies:[9e13,11e13,2e14],length:.93,coupling:1.2,
      mismatch:-4.2,domains:"+-+-++-",steps:167};
    const sfg=threeWave.threeWave({...opts,mix:fast.mix3});
    worst=Math.max(worst,maxError(sfg.output,threeWave.threeWave(opts).output));
    assert.ok(sfg.maxError<1e-12);
    for (const degenerate of [false,true]) {
      const settings={input:vec(n*(degenerate?6:8),i=>.4*Math.cos(i*2)),
        frequencies:degenerate?[2e14,1.6e14,2.4e14]:[1.8e14,2.2e14,1.6e14,2.4e14],
        length:1.2,gamma:.75,mismatch:2.3,steps:129,degenerate};
      const fwm=kerr.fourWave({...settings,mix:fast.mix4});
      worst=Math.max(worst,maxError(fwm.output,kerr.fourWave(settings).output));
      assert.ok(fwm.maxError<1e-12);
    }
    const a=vec(n,i=>Math.cos(i)),b=vec(n,i=>Math.sin(.32*i));
    const r=a.slice(),s=b.slice();
    for (const q of [0,.03,-.05,.5,3]) {
      fast.phase(a,b,q,.01);
      kerr.phase(r,s,q,.01);
      worst=Math.max(worst,maxError(a,r),maxError(b,s));
    }
  }
  t.diagnostic("Largest quadrature difference across mixing batches "+worst);
  assert.ok(worst<2e-12);
});

test("Affine FFT steps survive memory growth, plan resizing and a periodic shift",t=>{
  const k=kernels.createKernels(module);
  let worst=0;
  for (const n of [1,2,8,32768,16]) {
    const re=vec(n,i=>+(i===0)),im=vec(n);
    const hr=vec(n,i=>Math.cos(2*Math.PI*i/n)),hi=vec(n,i=>-Math.sin(2*Math.PI*i/n));
    k.linear(re,im,hr,hi,.2,-.1);
    for (let j=0;j<n;j++) {
      worst=Math.max(worst,Math.abs(re[j]-(.2+Number(j===1%n))),Math.abs(im[j]+.1));
    }
  }
  t.diagnostic("Worst delayed pulse and drive error "+worst);
  assert.ok(worst<3e-14);
});

test("Fibre split steps, delayed response and shock terms match JS in all four regimes", t => {
  const dt=2e-15,beta2=-20e-27,gamma=.1,carrierOmega=2*Math.PI*299792458/800e-9;
  const pulse=nlse.soliton({samples:512,dt,width:40e-15,beta2,gamma,order:3.5});
  let worst=0;
  for (const fraction of [0,.18]) for (const shockTime of [0,1/carrierOmega]) {
    const params={dt,length:.012,steps:128,beta:[beta2,.08e-39],gamma,carrierOmega,
      raman:{fraction},shockTime,sampleEvery:31};
    const a=nlse.propagate(pulse,params),b=nlse.propagate(pulse,{...params,...fast});
    const d=fieldError(a,b)/Math.sqrt(a.samples.at(-1).peakPower);
    worst=Math.max(worst,d);
    assert.equal(b.samples.at(-1).outsideFraction,0);
    assert.ok(b.samples.at(-1).highFraction<1e-6);
  }
  t.diagnostic("Largest peak-scaled error across fibre cases "+worst);
  assert.ok(worst<1e-11);
});

test("Cavity drive and dispersion generate the same off-pump lines", t=>{
  const n=128, perturb=i=>.01*Math.cos(4*Math.PI*i/n);
  const input={re:vec(n,i=>Math.SQRT2+perturb(i)),im:vec(n,perturb)};
  const params={drive:Math.SQRT2,detuning:2,dispersion:1,duration:6,steps:2000,sampleEvery:277};
  const a=resonator.evolve(input,params),b=resonator.evolve(input,{...params,...fast});
  t.diagnostic("Comb power "+b.combPower+", maximum field difference "+fieldError(a,b));
  assert.ok(b.combPower>.3 && fieldError(a,b)<1e-10);
  assert.ok(maxError(a.spectrum.power,b.spectrum.power)<1e-10);
});

test("Nonlinear inverse resolves mixed cubic, linear and saturable lanes",t=>{
  const n=513;
  const e=vec(n,i=> i===0 ? 0 : (-1)**i * 10**(12*i/n-4));
  const eps=vec(n,i=>1+i/n),chi=vec(n,i=>i%3===1?0:1e-10),beta=vec(n,i=>i%3===0?0:2e-10);
  const d=e.map((x,i)=>nonlinearMaxwell.constitutive(x,{eps:eps[i],chi3:chi[i],beta:beta[i]}).d);
  const a=vec(n),b=vec(n);
  nonlinearMaxwell.invertD(d,eps,chi,beta,a);
  fast.invertD(d,eps,chi,beta,b);
  let worst=0;
  for (let i=0;i<n;i++) worst=Math.max(worst,Math.abs(e[i]-b[i])/(Math.abs(e[i])||1));
  t.diagnostic("Worst relative inverse error "+worst);
  assert.ok(worst<5e-15);
  assert.equal(maxError(a,b),0);
});

test("Magnetic relay history crosses exact thresholds and closes a minor loop",t=>{
  const relays=hysteresis.gaussianRelays({ms:1e5,coercivity:60,coercivitySpread:10,biasSpread:5});
  const js=hysteresis.createHysteresis({relays});
  const simd=hysteresis.createHysteresis({relays,relaySweep:fast.relaySweep});
  const a=js.cycle({amplitude:180}),b=simd.cycle({amplitude:180});
  const err=maxError(a.M,b.M)/js.saturation;
  t.diagnostic("Worst scaled magnetisation error "+err+", loss "+b.loss+" J/m³");
  assert.ok(err<1e-13 && Math.abs(a.loss-b.loss)<1e-11);
  const {up,down}=relays[0];
  const path=[up,down,up,0,30,-30,30,0];
  const expected=js.trace(path), actual=simd.trace(path);
  assert.ok(maxError(expected.lost,actual.lost)<1e-12);
  assert.deepEqual(simd.snapshot().state,js.snapshot().state);
});

test("Invalid inputs, overflow and failed midpoint steps do not commit partial writes",()=>{
  const a=Float64Array.of(1,2,3),b=vec(3),saved=a.slice();
  assert.throws(()=>fast.phase(a,a,.2));
  assert.throws(()=>fast.linear(a,b,vec(3),vec(3)),RangeError);
  assert.throws(()=>fast.splitStep(a,b,vec(3),vec(3),-1,.3));
  assert.throws(()=>fast.generalisedStep(a,b,vec(3),vec(3),1,.2,vec(3)));
  assert.throws(()=>fast.invertD(b,vec(3,()=>1),b.slice(),a,a));
  assert.throws(()=>fast.invertD(b,Float64Array.of(1,1,-1),vec(3),vec(3),a));
  assert.deepEqual(a,saved);
  const rows=Float64Array.of(1,0,0,0,0,0, 1,0,0,0,0,0, 1,0,1,0,0,0);
  const copy=rows.slice();
  assert.throws(()=>fast.mix3(rows,.5,2,0),/converge/);
  assert.deepEqual(rows,copy);
  assert.throws(()=>fast.mix3(a,.5,0,1),/Invalid batch or matrix dimensions/);
  assert.throws(()=>fast.mix4(rows,vec(4,()=>1),0,1),/Invalid batch or matrix dimensions/);
  const signs=vec(3,()=>-1);
  assert.throws(()=>fast.relaySweep(vec(3),a,vec(3,()=>1),signs,Float64Array.of(4,NaN)));
  assert.deepEqual([...signs],[-1,-1,-1]);
  const huge=Float64Array.of(1e155,1);
  fast.phase(huge,vec(2),0);
  assert.throws(()=>fast.phase(huge,vec(2),1));
  assert.deepEqual([...huge],[1e155,1]);
});

test("Subnormal Gaussian tails preserve the linear limit in mixed SIMD lanes",()=>{
  const d=Float64Array.of(1e-320,1,Number.MAX_VALUE,-1,-Number.MIN_VALUE);
  const e=vec(5);
  fast.invertD(d,Float64Array.of(2.5,2,1.5,2,3),Float64Array.of(1,1,0,1,1),vec(5),e);
  assert.equal(e[0],d[0]/2.5);
  assert.equal(e[2],d[2]/1.5);
  assert.equal(e[4],d[4]/3);
  assert.equal(e[1],-e[3]);
  const cells=901;
  const grid=nonlinearMaxwell.createNonlinearMaxwell({
    cells,dz:1e-4,courant:.5,boundary:"pec",background:{eps:2.25,chi3:1e-16},
    initialE:vec(cells,i=>i===0||i===cells-1 ? 0 : 1e5*Math.exp(-(((i-400)/15)**2))),
    invertD:fast.invertD
  });
  for(let i=0;i<80;i++) grid.step();
  assert.ok(grid.balance().inversionError<1e-9);
});

test("Both backends reproduce the independent 36-digit Taylor integration",t=>{
  const fixtures=JSON.parse(readFileSync(new URL("./reference/nonlinear.json",import.meta.url)));
  for(const [name,{options,expected}] of Object.entries(fixtures)) {
    const chi2=name==="threeWave";
    const solve=chi2?threeWave.threeWave:kerr.fourWave;
    const input=Float64Array.from(options.input);
    const reference=expected.map(Number);
    const limit=chi2?2e-8:1.2e-8;
    const errors=[undefined,chi2?fast.mix3:fast.mix4].map(mix=>{
      const y=solve({...options,input,steps:1024,mix});
      return maxError(y.output,reference);
    });
    assert.ok(Math.max(...errors)<limit);
    t.diagnostic(name+" worst absolute errors in √W "+errors.join(", "));
  }
});

test("Broadband pulse is resolved under independent window and time-grid refinement",t=>{
  const n=1024,dt=1.25e-15,beta2=-20e-27,gamma=.1,carrierOmega=2*Math.PI*299792458/800e-9;
  function run(samples,dt) {
    const pulse=nlse.soliton({samples,dt,width:40e-15,beta2,gamma,order:3.5});
    const {re,im,spectrum:{power,omega}}=nlse.propagate(pulse,{
      dt,length:.028,steps:512,beta:[beta2,.08e-39],gamma,raman:{fraction:.18},
      shockTime:1/carrierOmega,carrierOmega,...fast
    });
    const rms=Math.sqrt(power.reduce((s,p,j)=>s+p*omega[j]**2,0)/power.reduce((a,b)=>a+b))/(2*Math.PI*1e12);
    return {re,im,rms};
  }
  const base=run(n,dt);
  for (const [label,out,stride,offset] of [["half dt",run(2*n,dt/2),2,0],["double window",run(2*n,dt),1,n/2]]) {
    let error=0,norm=0;
    for (let j=0;j<n;j++) {
      const k=offset+stride*j;
      error+=(base.re[j]-out.re[k])**2+(base.im[j]-out.im[k])**2;
      norm+=out.re[k]**2+out.im[k]**2;
    }
    const change=Math.abs(out.rms-base.rms),relative=Math.sqrt(error/norm);
    t.diagnostic(label+": field change "+relative+", rms detuning change "+change+" THz");
    assert.ok(change<1e-8 && relative<1e-5);
  }
});

test("A driven ring selects opposite stable branches on the two visits to the same pump",t=>{
  for (const backend of [{},fast]) {
    let previous=Infinity;
    for (const steps of [4000,8000,16000]) {
      let field={re:vec(4),im:vec(4)};
      const visits=[];
      for (const power of [2,5,6,5]) {
        field=resonator.evolve(field,{detuning:3,drive:Math.sqrt(power),duration:40,
          steps,dispersion:28,...backend});
        assert.equal(field.combPower,0);
        if (power===5) visits.push(field.samples.at(-1).meanPower);
      }
      // At F²=5 and δ=3 the equilibrium polynomial is (I−1)(I²−5I+5).
      const error=Math.max(Math.abs(visits[0]-1),Math.abs(visits[1]-(5+Math.sqrt(5))/2));
      assert.ok(error<previous/3.9);
      previous=error;
      if (steps===16000) t.diagnostic("Up and down intensities at F²=5: "+visits);
    }
    assert.ok(previous<2e-5);
  }
});

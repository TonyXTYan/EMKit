import test from "node:test";
import assert from "node:assert/strict";
import {soliton,instability,propagate} from "../js/nlse.js";

function field(n, fn) {
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n; ++i) [re[i],im[i]] = fn(2*Math.PI*i/n,i);
  return {re,im};
}

function relative(a,b) {
  let sum = 0, reference = 0;
  for (let i = 0; i < a.re.length; ++i) {
    sum += (a.re[i]-b.re[i])**2+(a.im[i]-b.im[i])**2;
    reference += b.re[i]**2+b.im[i]**2;
  }
  return Math.sqrt(sum/reference);
}

test("NLSE · odd and even dispersion signs, loss, frequency and edge diagnostics",t=>{
  const dt = 10e-15, n = 64, length = .2, loss = .8, beta = [-20e-27,1e-39,-2e-54];
  let worst = 0;
  for (const m of [-5,0,5]) {
    const omega = 2*Math.PI*m/(n*dt), input = field(n,x=>[Math.cos(m*x),-Math.sin(m*x)]);
    const out = propagate(input,{dt,length,steps:7,loss,beta,gamma:0});
    const phase = length*(beta[0]*omega**2/2+beta[1]*omega**3/6+beta[2]*omega**4/24);
    const decay = Math.exp(-length*loss/2);
    const reference = field(n,x=>[decay*Math.cos(phase-m*x),decay*Math.sin(phase-m*x)]);
    worst = Math.max(worst,relative(out,reference));
    const bin = (n-m)%n;
    assert.ok(Math.abs(out.spectrum.omega[bin]-omega) < .02);
    assert.ok(Math.abs(out.spectrum.power[bin]-decay**2)<2e-14);
    assert.ok(Math.abs(out.samples.at(-1).edgeFraction-.125)<2e-14);
  }
  const bad = field(n,x=>[Math.cos(21*x),Math.sin(21*x)]);
  const {samples} = propagate(bad,{dt,length,steps:1,gamma:0,carrierOmega:1e13});
  assert.ok(samples[0].outsideFraction>.999 && samples[0].highFraction>.999);
  assert.ok(worst<5e-14);
  t.diagnostic("Worst relative dispersive field error "+worst);
});

test("NLSE · bright soliton retains its shape and accumulates half a radian",t=>{
  const width = 100e-15, beta2 = -20e-27, gamma = .02;
  const samples = 512, dt = width/10, length = width**2/(-beta2);
  const pulse = soliton({samples,dt,width,beta2,gamma});
  const peak = Math.sqrt(-beta2/(gamma*width**2));
  const exact = field(samples,(_,j)=>{
    const a = peak/Math.cosh((j-samples/2)*dt/width);
    return [a*Math.cos(.5),a*Math.sin(.5)];
  });
  let energyError = 0;
  const errors = [32,64,128].map(steps=>{
    const out = propagate(pulse,{dt,length,steps,gamma,beta:[beta2],sampleEvery:17});
    assert.equal(out.samples.at(-1).step,steps);
    for (const s of out.samples) energyError = Math.max(energyError,Math.abs(s.energy/(2*width*peak**2)-1));
    return relative(out,exact);
  });
  assert.ok(errors[2]<2e-5 && errors[0]/errors[1]>3.9 && errors[1]/errors[2]>3.9);
  assert.ok(energyError<1e-12);
  assert.ok(pulse.im.every(x=>x===0));
  t.diagnostic("Relative soliton field errors "+errors+", max energy discrepancy "+energyError);
});

test("NLSE · a seeded modulation grows at the linear instability rate",t=>{
  const samples = 64, omega = 1e13, dt = 2*Math.PI/(samples*omega);
  const gamma = .1, power = 10, beta2 = -2e-26, length = 1.1, seed = 1e-5;
  const g = instability({beta2,gamma,power,omega});
  assert.equal(instability({beta2:-beta2,gamma,power,omega}),0);
  assert.equal(instability({beta2,gamma,power,omega:2*omega}),0);
  const pump = field(samples,x=>[Math.sqrt(power)+seed*Math.cos(x),seed*Math.cos(x)]);
  const out = propagate(pump,{dt,length,steps:512,beta:[beta2],gamma});
  const measured = Math.log(2*out.spectrum.power[1]/seed**2)/(2*length);
  assert.ok(Math.abs(measured-g)<2e-6 && Math.abs(g-1)<1e-14);
  t.diagnostic("Predicted and measured amplitude gain per metre "+g+", "+measured);
});

test("NLSE · sinusoidal intensity gives the causal Raman lag",t=>{
  const n = 64, tau = 10e-15, dt = 2*Math.PI*tau/n;
  const pulse = field(n,x=>[Math.sqrt(2+Math.cos(x)),0]);
  // At kτ = 1, the normalised damped sine transform is 2/(1+2i).
  const reference = field(n,x=>{
    const p = 2+.7*Math.cos(x)+.4*Math.sin(x);
    const a = Math.sqrt(2+Math.cos(x));
    return [a*Math.cos(p),a*Math.sin(p)];
  });
  const out = propagate(pulse,{gamma:2,length:.5,dt,steps:3,raman:{fraction:.5,tau1:tau,tau2:tau}});
  const error = relative(out,reference);
  assert.ok(error<1e-13);
  t.diagnostic("Relative Raman field error "+error);
});

test("NLSE · self-steepening multiplies the nonlinear phase by 1 + Ωτ",t=>{
  const n = 64, omega = 1e14, dt = 2*Math.PI/(omega*n);
  const errors = [8,16,32].map(steps=>{
    let worst = 0;
    for (const m of [-1,1]) {
      const pulse = field(n,x=>[Math.cos(m*x),-Math.sin(m*x)]);
      const angle = 1+.1*m;
      const reference = field(n,x=>[Math.cos(angle-m*x),Math.sin(angle-m*x)]);
      const out = propagate(pulse,{dt,length:1,steps,gamma:1,shockTime:1e-15});
      worst = Math.max(worst,relative(out,reference));
    }
    return worst;
  });
  t.diagnostic("Worst relative shock-only field errors "+errors);
  assert.ok(errors[2]<1e-7 && errors[0]/errors[1]>12 && errors[1]/errors[2]>12);
});

test("NLSE · broadband fission example, refinement and weighted spectral invariant",t=>{
  const samples = 1024, dt = 1.25e-15, width = 40e-15, beta2 = -20e-27, gamma = .1;
  const pulse = soliton({samples,dt,width,beta2,gamma,order:3.5});
  const carrierOmega = 2*Math.PI*299792458/800e-9;
  const run = steps=>propagate(pulse,{dt,length:.028,steps,beta:[beta2,.08e-39],gamma,
    shockTime:1/carrierOmega,raman:{fraction:.18},carrierOmega,sampleEvery:steps/8});
  const coarse = run(256), fine = run(512);
  const {power,omega} = fine.spectrum;
  const initial = propagate(pulse,{dt,length:0,steps:1,gamma:0});
  const weighted = p=>p.reduce((s,v,i)=>s+v/(1+omega[i]/carrierOmega),0);
  const invariant = Math.abs(weighted(power)/weighted(initial.spectrum.power)-1);
  const rms = p=>Math.sqrt(p.reduce((s,v,i)=>s+v*omega[i]**2,0)/p.reduce((a,b)=>a+b))/(2*Math.PI*1e12);
  const change = Math.abs(rms(coarse.spectrum.power)/rms(power)-1);
  const error = relative(coarse,fine);
  const peak = Math.max(...power);
  const band = omega.filter((w,i)=>power[i]>.001*peak).map(w=>w/(2*Math.PI*1e12));
  const edges = ["edgeFraction","highFraction","outsideFraction"].map(key=>
    Math.max(...fine.samples.map(s=>s[key])));
  assert.ok(edges[0]<1e-8 && edges[1]<1e-6 && edges[2]<1e-9);
  assert.ok(rms(power)>10*rms(initial.spectrum.power) && Math.min(...band)<-50 && Math.max(...band)>140);
  assert.ok(change<.002 && error<.02 && invariant<1e-6);
  t.diagnostic("RMS THz "+[rms(initial.spectrum.power),rms(power)]+", −30 dB bounds THz "+
    [Math.min(...band),Math.max(...band)]+", field and RMS change "+[error,change]+
    ", invariant error "+invariant+", edge/high/outside "+edges);
});

test("NLSE · zero field and invalid scales, shapes and non-finite inputs",()=>{
  const zero = field(8,()=>[0,0]), p = {gamma:1,dt:1,length:1,steps:1};
  assert.equal(propagate(zero,p).samples.at(-1).energy,0);
  for (const bad of [{dt:0},{length:-1},{loss:-1},{steps:0},{steps:.5},{shockTime:-1},
    {gamma:NaN},{beta:[Infinity]},{raman:{fraction:1.1}},{raman:{fraction:.2,tau1:0}},
    {sampleEvery:-1},{carrierOmega:0}])
    assert.throws(()=>propagate(zero,{...p,...bad}),RangeError);
  assert.throws(()=>propagate({re:zero.re,im:zero.re},p),RangeError);
  assert.throws(()=>propagate(field(6,()=>[0,0]),p),RangeError);
  assert.throws(()=>propagate(field(8,()=>[Infinity,0]),p),RangeError);
  assert.throws(()=>soliton({samples:8,dt:1,width:1,beta2:1,gamma:1}),RangeError);
  assert.throws(()=>instability({beta2:-1,power:-1,omega:1,gamma:1}),RangeError);
});

test("NLSE · strictly positive-frequency grid conserves photon flux",t=>{
  const carrierOmega = 2*Math.PI*299792458/800e-9;
  const samples = 512, dt = 1.5e-15, beta2 = -20e-27, gamma = .1;
  const input = soliton({samples,dt,width:30e-15,beta2,gamma,order:2});
  const run = length=>propagate(input,{dt,length,steps:64,beta:[beta2],gamma,
    carrierOmega,shockTime:1/carrierOmega,raman:{fraction:.18}});
  const flux = ({spectrum:{power,omega}})=>{
    assert.ok(omega.every(w=>carrierOmega+w>0));
    return power.reduce((s,p,i)=>s+p/(carrierOmega+omega[i]),0);
  };
  const initial = run(0), output = run(.01);
  const drift = Math.abs(flux(output)/flux(initial)-1);
  const energy = Math.abs(output.samples.at(-1).energy/output.samples[0].energy-1);
  t.diagnostic("Relative photon flux drift "+drift+", energy change "+energy);
  assert.ok(drift<1e-8 && energy>1e-5);
});

test("NLSE · edge diagnostics count both ends on short periodic grids",()=>{
  for (const n of [4,8,16,32]) {
    const fraction=f=>propagate(field(n,(_,i)=>[f(i),0]),{
      dt:1,length:0,steps:1,gamma:0
    }).samples[0].edgeFraction;
    assert.equal(fraction(()=>1),1/8);
    assert.equal(fraction(i=>+(i===0)),Math.min(1,n/16));
    assert.equal(fraction(i=>+(i===n-1)),Math.min(1,n/16));
  }
});

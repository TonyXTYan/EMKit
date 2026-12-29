// QMKit reference values at d059297c. Copyright (c) 2026 Tony Yan, MIT licence.
import test from "node:test";
import assert from "node:assert/strict";
import {cavity,interferometer as optics,laser,multilayer} from "@tonyxtyan/emkit";

const near = (x,y,tol=2e-13)=>assert.ok(Math.abs(x-y)<=tol,`${x} vs ${y}`);
const power = ([x,y])=>x*x+y*y;
const base = {length:.12,R1:.98,R2:.98,frequency:3e14};
const c = 299792458;

test("Airy power, fields, linewidth, critical coupling and ring-down", t=>{
  let worst=0;
  for (const R1 of [.05,.8,.9999]) for (const R2 of [.2,.7,.9999,1])
    for (const p of [.3,.99,1]) for (let j=-20;j<=20;j++) {
      const f = cavity.fabryPerot({...base,R1,R2,p,detuning:j*1e8});
      worst = Math.max(worst,Math.abs(power(f.r)-f.reflection),Math.abs(power(f.t)-f.transmission),
        Math.abs(f.reflection+f.transmission+f.absorption-1));
    }
  t.diagnostic(`Worst power residual ${worst}`);
  assert.ok(worst<2e-13);
  const f = cavity.fabryPerot(base);
  near(f.transmission,1);
  near(f.fsr/f.linewidth,f.finesse);
  near(f.Q*f.linewidth/base.frequency,1);
  near(cavity.fabryPerot({...base,detuning:f.linewidth/2}).transmission,.5);
  near(cavity.fabryPerot({...base,time:1/f.fsr}).ringDown,base.R1*base.R2);
  near(cavity.fabryPerot({...base,R1:.64,R2:1,p:.8}).reflection,0);
  assert.equal(cavity.fabryPerot({...base,R1:.01,R2:.01}).linewidth,null);
  const high = cavity.fabryPerot({...base,R1:1-2**-53,R2:1-2**-53,detuning:f.fsr});
  near(high.transmission,1);
  near(high.t[0],-1);
});

test("bare slab etalon independently matches the multilayer solver",()=>{
  const length=.02, index=2, R=((index-1)/(index+1))**2, frequency=c/(2*index*length);
  for (const x of [0,.1,.25,.5,.7,1]) {
    const f = cavity.fabryPerot({length,index,frequency,R1:R,R2:R,detuning:x*frequency});
    const stack = multilayer.multilayer({frequency:frequency*(1+x),layers:[{eps:index**2,thickness:length}]});
    near(stack.T,f.transmission);
    near(stack.R,f.reflection);
  }
});

test("Gaussian mode agrees with QMKit and the plano-concave waist",()=>{
  const f = cavity.cavityMode(.1,.3,.2,1e-6,.03);
  near(f.here,.00017334375400268511,1e-17);
  near(f.first,.0001837440117551902,1e-17);
  near(f.second,.00021216930929768166,1e-17);
  near(cavity.cavityMode(.1,Infinity,.3,1e-6).first,Math.sqrt(1e-6*Math.sqrt(.1*.2)/Math.PI),1e-17);
  assert.equal(cavity.cavityMode(.51,.3,.2,1e-6),null);
});

test("arm imbalance, decoherence, dark port and all three fringe periods",()=>{
  const f = optics.combine({a:4,b:1,phase:0,coherence:.5});
  near(f.plus,3.5); near(f.minus,1.5); near(f.visibility,.4);
  assert.equal(optics.combine({a:0,b:0,phase:0}).visibility,null);
  near(optics.combine({a:1,b:1,phase:1e-10}).minus,5e-21,1e-35);
  const wavelength=632.8e-9;
  for (const spec of [{kind:"machZehnder",path:wavelength/2},
    {kind:"michelson",displacement:wavelength/4},
    {kind:"sagnac",area:10,rotation:wavelength*c/80}]) {
    const {plus,minus} = optics.measure({...spec,power:2,wavelength});
    near(plus,0); near(minus,2);
  }
});

test("balanced receiver averages the beat including a negative sinc lobe",()=>{
  const input={signal:1,local:4,phase:.2,responsivity:.7};
  near(optics.detect(input).current,2.8*Math.cos(.2));
  for (const exposure of [.001,.01,.015]) {
    let sum=0;
    const n=50000;
    for(let j=0;j<n;j++) sum+=2.8*Math.cos(.2+200*Math.PI*(.003+((j+.5)/n-.5)*exposure));
    near(optics.detect({...input,beatHz:100,time:.003,exposure}).current,sum/n,3e-9);
  }
});

const params = {atom:1,light:.1,pump:2,end:10,points:101};

test("threshold, relaxation poles and QMKit switch-on samples",()=>{
  assert.deepEqual(laser.steady({...params,pump:.7}),{inversion:.7,photons:0,damp:null,omega:null});
  assert.deepEqual(laser.steady(params),{inversion:1,photons:1,damp:1,omega:3});
  const run = laser.evolve({...params,modes:[{beta:1e-6}]});
  const ref = [.1283919608543022,1.13739606850478,1.0136919786562715,.9998856055609403];
  ref.forEach((x,i)=>near(run[25*(i+1)].photons[0],x,1e-4));
  const dark = laser.evolve({...params,modes:[{seed:0}]}).at(-1);
  near(dark.inversion[0],2*(1-Math.exp(-10)),2e-7);
  assert.equal(dark.photons[0],0);
});

test("common gain cancels in the time-dependent log power ratio",()=>{
  for (const {time,photons:[a,b]} of laser.evolve({...params,modes:[{},{loss:1.1}]}))
    near(Math.log(a/b),time,1e-11);
});

test("standing modes compete through the local saturated inversion", t=>{
  const modes=[{profile:laser.standing(1,12)},{profile:laser.standing(2,12),loss:1.1}];
  const {inversion:x,photons:s} = laser.evolve({...params,modes,end:50,tolerance:1e-9}).at(-1);
  assert.ok(s[0]>.5 && s[1]>.2);
  for (const [i,m] of modes.entries()) {
    const overlap = m.profile.reduce((sum,w,j)=>sum+w*x[j]/12,0);
    near(overlap,m.loss??1,1e-7);
  }
  for (let j=0;j<x.length;j++)
    near(x[j],2/(1+modes[0].profile[j]*s[0]+modes[1].profile[j]*s[1]),1e-7);
  t.diagnostic(`Final intensities ${s}`);
});

test("reject unsupported or unresolved configurations",()=>{
  for (const R1 of [0,1,-.1,NaN]) assert.throws(()=>cavity.fabryPerot({...base,R1}),RangeError);
  assert.throws(()=>cavity.cavityMode(1,0,2,1e-6));
  assert.throws(()=>optics.combine({a:1,b:1,phase:0,coherence:1.1}));
  assert.throws(()=>optics.measure({kind:"unknown",wavelength:1,power:1}));
  assert.throws(()=>optics.detect({signal:1,local:1,phase:0,exposure:-1}));
  assert.throws(()=>laser.standing(2,4));
  assert.throws(()=>laser.evolve({...params,modes:[{beta:.6,profile:[1,0]}]}));
  for (const bad of [{light:0},{maxSteps:1},{modes:[{profile:[0]}]},{modes:[{beta:.6},{beta:.7}]}])
    assert.throws(()=>laser.evolve({...params,...bad}),RangeError);
});

test("check spatial competition with fixed-step RK4 in linear intensity", t=>{
  const modes=[{profile:[1.5,.5],seed:.04},{profile:[.5,1.5],seed:.02,loss:1.1}];
  const run=laser.evolve({...params,modes,tolerance:1e-10});
  // Independently expanded two-bin equations, no logarithmic coordinates.
  const rhs=([x,y,s,u])=>[2-x*(1+1.5*s+.5*u),2-y*(1+.5*s+1.5*u),
    10*s*(.75*x+.25*y-1),10*u*(.25*x+.75*y-1.1)];
  const h=.0005;
  let state=[0,0,.04,.02], worst=0;
  for (const point of run.slice(1)) {
    for (let k=0;k<200;k++) {
      const move=(d,f)=>state.map((v,j)=>v+f*h*d[j]);
      const a=rhs(state), b=rhs(move(a,.5)), c=rhs(move(b,.5)), d=rhs(move(c,1));
      state=state.map((v,j)=>v+h*(a[j]+2*b[j]+2*c[j]+d[j])/6);
    }
    const result=[...point.inversion,...point.photons];
    state.forEach((v,j)=>{worst=Math.max(worst,Math.abs(v-result[j]));});
  }
  t.diagnostic(`Maximum two-bin RK4 difference ${worst}`);
  assert.ok(worst<1e-7);
});

test("small-signal relaxation follows the linearised damped oscillator",()=>{
  const amplitude=1e-5, {omega,damp}=laser.steady(params);
  const run=laser.evolve({...params,modes:[{seed:1+amplitude}],initial:1,tolerance:1e-13});
  for (const {time,photons:[s]} of run) {
    const predicted=Math.exp(-damp*time)*(Math.cos(omega*time)+damp/omega*Math.sin(omega*time));
    near((s-1)/amplitude,predicted,2e-5);
  }
});

test("quarter-wave slab from Maxwell boundary traces, including reference phases",()=>{
  // With exterior admittance one and slab admittance two, E(L)=i H(0)/2,
  // H(L)=2i E(0). The exit condition gives 1-r=4(1+r).
  const length=.02, index=2, frequency=c/(2*length*index);
  const f=cavity.fabryPerot({length,index,frequency,R1:1/9,R2:1/9,detuning:frequency/2});
  // EMKit uses positive front reflection. The dielectric step has negative r.
  near(-f.r[0],-3/5);
  near(f.r[1],0);
  near(f.t[0],0);
  near(f.t[1],4/5);
  near(f.reflection,9/25);
});

test("balanced detector from complex two-component fields",()=>{
  // u=(1,i), v=(2i,1), so <u,v>=i. Positive delay rotates the second arm.
  for (const delay of [-2,-.1,0,Math.PI/2,Math.PI]) {
    const z=Math.cos(delay), w=Math.sin(delay);
    const ports=optics.combine({a:2,b:5,coherence:1/Math.sqrt(10),phase:delay+Math.PI/2});
    for (const sign of [-1,1]) {
      const first=power([1-sign*2*w,sign*2*z]);
      const second=power([sign*z,1+sign*w]);
      near(sign===1 ? ports.plus : ports.minus,(first+second)/2);
    }
  }
});

test("nonzero stationary state of the resonant two-level generator",()=>{
  // Same witness as Laser.bright_example. E is the scaled field amplitude.
  const u=3,d=1,g=2,k=6,l=1,E=2,D=1/6,P=1/3;
  const atom=1/(u+d), light=1/(2*l), gamma=(u+d)/2;
  const B=g*k/(gamma*l), J=atom*g*g/gamma, pump=atom*B*(u-d);
  near(g*E*D-gamma*P,0);
  near(u-d-(u+d)*D-g*E*P,0);
  near(k*P-l*E,0);
  const result=laser.steady({atom,light,pump});
  near(result.inversion,B*D);
  near(result.photons,J*E*E);
  const final=laser.evolve({atom,light,pump,initial:B*D,modes:[{seed:J*E*E}],end:2}).at(-1);
  near(final.inversion[0],B*D);
  near(final.photons[0],J*E*E);
});

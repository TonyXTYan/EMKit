import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {rcwa,multilayer,tensors,kernels,waves} from "@tonyxtyan/emkit";

const ref=JSON.parse(readFileSync(new URL("./reference/grating.json",import.meta.url)));
const fast=kernels.createKernels(readFileSync(new URL("../js/fields-simd.wasm",import.meta.url)));
const solvers=[{},{eigen:fast.eigen,solve:fast.solveComplex}];
const pols=["TE","TM"];
const diff=(a,b)=>waves.abs(waves.sub(a,b));

test("Shifted layers reproduce direct 50-digit Maxwell matrix exponentials",t=>{
  let worst=0;
  for (const polarisation of pols) for (const backend of solvers) {
    const y=rcwa.grating({...ref.config,polarisation,...backend});
    const output=y.orders.map(o=>o.r).concat(y.orders.map(o=>o.t));
    for (const [j,z] of output.entries())
      worst=Math.max(worst,diff(z,ref[polarisation][j].map(Number)));
    const a=y.harmonics(0,.31), b=y.harmonics(1,0);
    for (const key of ["F","G"]) for (const [j,z] of a[key].entries())
      worst=Math.max(worst,diff(z,b[key][j]));
    assert.ok(!y.missingOpen && Math.abs(y.residual)<1e-12);
    for (const flux of [a.flux,b.flux,y.harmonics(0,.129).flux])
      assert.ok(Math.abs(flux-y.T)<1e-12);
  }
  t.diagnostic("Largest complex reference or interface error "+worst);
  assert.ok(worst<2e-12);
});

test("Uniform ridges reduce to oblique multilayers, including evanescence",t=>{
  let worst=0;
  for (const polarisation of pols) for (const backend of solvers)
    for (const angle of [0,.43,.81]) {
      const params={frequency:299792458,angle,polarisation};
      const layers=[{epsilon:.4,thickness:.36},{epsilon:2.5,thickness:.17}];
      const g=rcwa.grating({...params,...backend,layers,period:.42,order:4,substrate:1.7});
      const m=multilayer.multilayer({...params,substrate:{eps:1.7},
        layers:layers.map(({epsilon,thickness})=>({eps:epsilon,thickness}))});
      const {r,t}=g.orders[4],te=polarisation==="TE";
      // For TM the primary field is Z₀Hy. A backward wave reverses its
      // relative sign and the transmitted amplitude has a port factor.
      const factor=te?1:1.7*Math.cos(angle)/Math.sqrt(1.7-Math.sin(angle)**2);
      worst=Math.max(worst,diff(te?r:waves.scale(r,-1),m.reflection),
        diff(t,waves.scale(m.transmission,factor)),Math.abs(g.R-m.R),Math.abs(g.T-m.T));
    }
  assert.ok(worst<1e-12);
  t.diagnostic("Largest uniform stack error "+worst);
});

test("Exact cutoff and thick evanescent layers do not need growing exponentials",()=>{
  for (const polarisation of pols) for (const backend of solvers) {
    const setup={frequency:299792458,angle:Math.PI/4,period:.2,polarisation,...backend};
    const epsilon=Math.sin(setup.angle)**2;
    const y=rcwa.grating({...setup,layers:[{epsilon,thickness:.42}]});
    const m=multilayer.multilayer({...setup,layers:[{eps:epsilon,thickness:.42}]});
    assert.ok(Math.abs(y.R-m.R)<1e-12);
    const gap=rcwa.grating({...setup,layers:[{epsilon:.2,thickness:1e4}]});
    assert.equal(gap.T,0);
    assert.ok(Math.abs(gap.R-1)<1e-12);
    assert.equal(gap.harmonics(0,5000).flux,0);
  }
});

test("Refine the Fourier cutoff independently of energy conservation",t=>{
  for (const polarisation of pols) {
    const runs=[4,8,16,32].map(order=>rcwa.grating({...ref.config,substrate:1,
      layers:[{epsilon:4,fill:.4,thickness:.31},{epsilon:2.3,fill:.6,shift:.25,thickness:.13}],
      order,polarisation,eigen:fast.eigen,solve:fast.solveComplex}));
    const [a,b,c,d]=runs.map(y=>y.R),change=Math.abs(c-d);
    assert.ok(runs.every(y=>Math.abs(y.residual)<1e-11));
    assert.ok(change<Math.abs(a-b) && change<(polarisation==="TE"?1e-5:.0003));
    t.diagnostic(polarisation+" reflectance at orders 4,8,16,32 "+[a,b,c,d]);
  }
});

test("A shrinking lamellar period approaches the rotated tensor slab",t=>{
  for (const polarisation of pols) {
    const options={frequency:299792458,angle:.27,polarisation,thickness:.24};
    const limit=tensors.slab({...options,eps:tensors.laminate(4,1,.4),tilt:Math.PI/2});
    const errors=[4,8,16,32,64].map(m=>{
      const g=rcwa.grating({...options,period:1/m,order:9,
        layers:[{epsilon:4,fill:.4,thickness:options.thickness}]});
      return Math.abs(g.R-limit.R);
    });
    assert.ok(errors.slice(1).every((e,i)=>e<.6*errors[i]));
    assert.ok(errors.at(-1)<(polarisation==="TE"?2e-5:1.6e-4));
    t.diagnostic(polarisation+" absolute reflectance errors "+errors);
  }
});

test("Translation phase, omitted open channels and invalid input",()=>{
  const base={...ref.config,order:5};
  const a=rcwa.grating(base),shift=.28;
  const b=rcwa.grating({...base,layers:base.layers.map(l=>({...l,shift:(l.shift??0)+shift}))});
  for (const [j,o] of a.orders.entries()) for (const key of ["r","t"]) {
    const translated=waves.mul(o[key],waves.cis(2*Math.PI*o.m*shift/base.period));
    assert.ok(diff(translated,b.orders[j][key])<1e-12);
  }
  const low=rcwa.grating({...base,order:0});
  assert.ok(low.missingOpen && Math.abs(low.residual)<1e-12);
  for (const change of [{angle:Math.PI/2},{period:0},{order:-1},{order:1e6},{layers:[]},
      {layers:[{epsilon:0,thickness:1}]},{layers:[{epsilon:2,thickness:0}]},
      {polarisation:"XX"},{solve:()=>new Float64Array(1)}])
    assert.throws(()=>rcwa.grating({...base,...change}),RangeError);
  assert.throws(()=>a.harmonics(2,.1),RangeError);
  assert.throws(()=>a.harmonics(0,.6),RangeError);
});

test("Uniform continuation removes undriven grazing modes at the Rayleigh threshold",()=>{
  for (const polarisation of pols) for (const angle of [0,Math.PI/2-1e-9]) {
    const g=rcwa.grating({frequency:299792458,period:1,angle,polarisation,
      layers:[{epsilon:1,thickness:.2}],order:2});
    assert.ok(g.R<1e-26 && Math.abs(g.T-1)<1e-14);
    assert.equal(g.harmonics(0,.2).F.length,5);
    const ideal=waves.cis(-2*Math.PI*.2*Math.cos(angle));
    assert.ok(diff(g.orders[2].t,ideal)<1e-14);
  }
});

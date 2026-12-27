import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {
  effective,kernels,modulation,photonic,scattering,sheets,symmetric,transformation,waves
} from "@tonyxtyan/emkit";
import {negativeBand,compressedSpace,pattern,biasedChain} from "../examples/metamaterials.mjs";

const fast=kernels.createKernels(readFileSync(new URL("../js/fields-simd.wasm",import.meta.url)));
const vec=(n,f)=>Float64Array.from({length:n},(_,i)=>f(i));
const maxDiff=(x,y)=>Math.max(...x.map((a,i)=>Math.abs(a-y[i])));

test("Jacobi modes reproduce the discrete Dirichlet spectrum, orthogonality and repeated roots",t=>{
  let worst=0;
  for (const eigen of [symmetric.symmetric,fast.eigen]) {
    for (const n of [1,2,9,32]) for (const factor of [1,1e120,1e-220]) {
      const a=vec(n*n,k=>factor*([2,-1][Math.abs(Math.floor(k/n)-k%n)]??0));
      const original=a.slice();
      const {values,vectors:v}=eigen(a);
      assert.deepEqual(a,original);
      for (let i=0;i<n;i++) {
        worst=Math.max(worst,Math.abs(values[i]/factor-2+2*Math.cos(Math.PI*(i+1)/(n+1))));
        for (let j=0;j<n;j++) {
          let dot=0,row=0;
          for (let k=0;k<n;k++) {
            dot+=v[k*n+i]*v[k*n+j];
            row+=a[i*n+k]/factor*v[k*n+j];
          }
          worst=Math.max(worst,Math.abs(dot-+(i===j)),Math.abs(row-v[i*n+j]*(values[j]/factor)));
        }
      }
    }
    const repeated=eigen(Float64Array.of(5,0,0,0,2,0,0,0,2));
    assert.deepEqual([...repeated.values],[2,2,5]);
    assert.deepEqual([...eigen(new Float64Array(4)).values],[0,0]);
  }
  t.diagnostic("Worst normalised eigenvalue, residual or orthogonality error "+worst);
  assert.ok(worst<2e-13);
});

test("Complex scattering solves multiple sources across pivot swaps and row scales",()=>{
  for (const solve of [scattering.solveComplex,fast.solveComplex]) {
    const a=Float64Array.of(0,0,0,1e-240,1e180,0,1e180,1e180);
    const b=Float64Array.of(1e-240,0,0,0,0,0,1e180,0);
    const A=a.slice(),B=b.slice();
    assert.ok(maxDiff(solve(a,b),[-1,1,1,0,0,-1,0,0])<1e-13);
    assert.deepEqual(a,A); assert.deepEqual(b,B);
    // Partial pivoting alone can lose every digit on this growth matrix.
    const n=60;
    const growth=vec(2*n*n,k=>{
      const i=Math.floor(k/(2*n)), j=(k/2)%n;
      return k%2?0:j===n-1 || i===j ? 1 : i>j ? -1 : 0;
    });
    assert.throws(()=>solve(growth,vec(2*n,j=>Math.sin(j))),RangeError);
  }
});

test("Magnetic rings plus a prescribed Drude response give negative phase with forward flux",t=>{
  let worst=0;
  for (const backend of [{},fast]) {
    const results=negativeBand(backend);
    for (const r of results) {
      worst=Math.max(worst,r.error);
      assert.ok(r.normalFlux>0 && r.index[1]<0 && r.A>0 && Math.abs(r.R+r.T+r.A-1)<1e-12);
    }
    const s=results[40];
    assert.ok(s.index[0]<-1.5 && s.mu[0]<0 && s.eps[0]<0 && s.T>.86);
  }
  t.diagnostic("Maximum retrieved constitutive or index error "+worst);
  assert.ok(worst<1e-12);
  for (const sweep of [effective.ringBatch,fast.ringBatch]) {
    const y=sweep(Float64Array.of(1,2,4),2,.25,.5);
    assert.deepEqual([...y.slice(2,4)],[1,-4]);
    assert.throws(()=>sweep(Float64Array.of(2),2,0,.5),RangeError);
  }
});

test("A compressed vacuum segment reproduces the phase across the original length",t=>{
  let worst=0;
  for (const backend of [{},fast]) for (const polarisation of ["TE","TM"])
    for (const stretch of [.05,.2,1,2.4]) for (const angle of [0,.25,.65,1.2]) {
      const r=compressedSpace(stretch,angle,polarisation,backend);
      worst=Math.max(worst,r.reflection,r.transmissionError);
    }
  t.diagnostic("Maximum reflection or complex transmission error "+worst);
  assert.ok(worst<1e-12);
  const j=vec(9*1023,i=>+(i%9%4===0)+.1*Math.sin(i));
  const x=j.map((a,i)=>a+.07*Math.cos(i));
  assert.ok(maxDiff(fast.pushForward(j,x),transformation.pushForward(j,x))<1e-13);
});

test("Polarisation conversion and passive work in a vector sheet",()=>{
  const response=sheets.huygens({phaseX:Math.PI/2,phaseY:-Math.PI/2,angle:Math.PI/4});
  for (const backend of [{},fast]) {
    const result=sheets.scatter({response,...backend});
    assert.ok(result.passive && result.R<1e-25 && Math.abs(result.T-1)<1e-13);
    assert.ok(waves.abs(result.transmitted[0])<1e-13);
    assert.ok(waves.abs(waves.sub(result.transmitted[1],[0,1]))<1e-13);
    const electric=sheets.tensor({electric:[2,0]});
    const absorber=sheets.scatter({response:electric,...backend});
    assert.ok(Math.abs(absorber.A-.5)<1e-13 && absorber.balance<1e-14);
  }
});

test("Symmetric and shifted rod cells, asymmetric rasters and a resolved diffracting grating",t=>{
  let worst=0;
  for (const polarisation of ["TE","TM"]) {
    const rod={epsilon:12,background:1,radius:.2};
    const opts={period:5e-7,k:[.21,.31],count:5,order:2,polarisation};
    const bands=(cell,backend)=>photonic.modes({...opts,cell,...backend}).modes.map(m=>m.normalised);
    const pixels={pixels:[[1,2,1],[1,1,4]]};
    worst=Math.max(worst,maxDiff(bands(rod),bands({...rod,offset:[.1,.2]},fast)),
      maxDiff(bands(pixels),bands(pixels,fast)));
    const coarse=pattern(1.5,polarisation,fast),fine=pattern(1/64,polarisation,fast);
    assert.ok(coarse.diffracted>.28 && fine.diffracted===0);
    assert.ok(Math.abs(fine.reflectance-fine.homogenised)<2e-4);
  }
  t.diagnostic("Worst band difference in fa/c "+worst);
  assert.ok(worst<1e-12);
});

test("Floquet conversion from both directions agrees with one-sided Thomas and dense solves",t=>{
  let worst=0;
  for (const orders of [1,3,12,32]) for (const reverse of [false,true])
    for (const loss of [0,4e5]) {
      const options={frequency:1e9,resonance:1.001e9,modulation:1.25e6,depth:2.1e6,external:1e6,
        phases:[.2,-1.3,.74],delay:1.3e-7,orders,reverse,loss};
      const values=backend=>{
        const r=modulation.modulatedChain({...options,...backend});
        return [...r.orders.flatMap(o=>o.amplitude),r.absorbed,r.photonLoss,r.edge,r.work,r.residual];
      };
      const expected=values({});
      worst=Math.max(worst,maxDiff(expected,values(fast)),maxDiff(expected,values({solve:fast.solve})));
    }
  t.diagnostic("Maximum harmonic amplitude, work or truncation discrepancy "+worst);
  assert.ok(worst<2e-12);
  const [forward,backward]=biasedChain(fast);
  assert.ok(forward.carrier>.72 && backward.carrier<.212);
  assert.ok(Math.abs(forward.converted+forward.carrier-1)<1e-12);
});

test("Reject unresolved mode and material problems without changing inputs",()=>{
  const a=Float64Array.of(1,1,1,1), b=Float64Array.of(1,0,0,0);
  for (const eigen of [symmetric.symmetric,fast.eigen]) {
    for (const bad of [[],a.slice(1),Float64Array.of(1,2,1,2),Float64Array.of(NaN)])
      assert.throws(()=>eigen(bad));
  }
  for (const solve of [scattering.solveComplex,fast.solveComplex]) {
    for (const bad of [a,new Float64Array(8),a.map(()=>Infinity),new Float64Array(8).fill(1)])
      assert.throws(()=>solve(bad,b));
  }
  assert.throws(()=>fast.pushForward(new Float64Array(9),new Float64Array(9)));
  assert.throws(()=>fast.pushForward(a,b));
  assert.throws(()=>fast.floquet(a,b,a,.4,1,0,0));
  assert.throws(()=>fast.floquet(a,b.slice(1),a,.4,1,0,0));
  const setup={frequency:1e9,resonance:1e9,external:1e6,modulation:1e3,depth:1e6,phases:[0]};
  assert.throws(()=>modulation.modulatedChain({...setup,solve:fast.solve,orders:1500}),RangeError);
  assert.throws(()=>modulation.modulatedChain({...setup,floquet:()=>b}),RangeError);
  assert.deepEqual([...b],[1,0,0,0]);
});

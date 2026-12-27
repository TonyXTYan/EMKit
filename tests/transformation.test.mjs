import test from "node:test";
import assert from "node:assert/strict";
import {pushForward,radialDevice} from "../js/transformation.js";

const F=Float64Array;
const dot=(a,b)=>a.reduce((x,u,i)=>x+u*b[i],0);
const mv=(a,b)=>[0,3,6].map(i=>dot(a.slice(i,i+3),b));
const diag=(x,y,z)=>F.of(x,0,0,0,y,0,0,0,z);
const error=(a,b)=>Math.max(...a.map((x,i)=>Math.abs(x-b[i])));
const at=(a,b,t)=>a.map((x,i)=>x+b[i]*t);

test("Shear, stretches and signed off-diagonal material terms",()=>{
  // x' = 2x + y, y' = 3y, z' = z/2. det J = 3.
  const J=F.of(2,1,0,0,3,0,0,0,.5), T=F.of(2,-1,2,-1,5,4,2,4,6);
  const expected=F.of(3,3,4/3,3,15,2,4/3,2,.5);
  const I=diag(1,1,1);
  const batch=pushForward(F.of(...J,...I,...I),F.of(...T,...J,...T));
  assert.deepEqual(batch,F.of(...expected,...J,...T));
  for (const x of [1e-180,1e180])
    assert.ok(error(pushForward(diag(x,x,x),I).map(v=>v*x),I)<1e-14);
});

test("Cylindrical and spherical cloak principal values at physical radii",t=>{
  let worst=0, calls=0;
  for (const geometry of ["cylindrical","spherical"]) {
    const inner=.4, outer=1.2, m=(outer-inner)/outer;
    const device=radialDevice({inner,outer,geometry,pushForward(J,T){ calls++;return pushForward(J,T); }});
    for (const r of [.41,.45,.72,1,1.19]) {
      const a=device.material([r,0,0]);
      const x=(r-inner)/r;
      const target=geometry==="cylindrical" ? diag(x,1/x,x/m**2) : diag(x*x/m,1/m,1/m);
      assert.deepEqual(a.mu,a.eps);
      worst=Math.max(worst,error(a.eps,target));
      assert.ok(error(device.map(a.virtual),[r,0,0])<1e-14);
    }
    assert.equal(device.material([outer,0,0]).region,"exterior");
  }
  assert.equal(calls,12);
  t.diagnostic("Maximum principal value error "+worst);
  assert.ok(worst<1e-11);
});

test("Jacobian by central differences and local energy flux by transformed fields",t=>{
  let derivative=0, power=0, roundtrip=0;
  for (const geometry of ["spherical","cylindrical"]) for (const virtual of [0,.1,1.2]) {
    const g=radialDevice({inner:.5,outer:2,virtual,geometry});
    const p=[.86,.57,.25], v=[.6,0,.8];
    const r=g.ray({origin:p,direction:v,length:.1,samples:2})[0];
    const {J,eps,det}=g.material(r.point);
    roundtrip=Math.max(roundtrip,error(g.inverse(r.point),p));
    const dx=1e-5;
    for (let i=0;i<3;i++) {
      const axis=[0,0,0]; axis[i]=1;
      const a=g.map(at(p,axis,-dx)), b=g.map(at(p,axis,dx));
      const diff=b.map((x,k)=>(x-a[k])/(2*dx));
      derivative=Math.max(derivative,error(diff,mv(J,axis)));
    }
    // For transformed vacuum ε' k' = J v / det J equals normalised
    // Poynting flux. Check also k'·ε' k' = det ε' = 1/det J.
    power=Math.max(power,error(mv(eps,r.k),r.flux),Math.abs(dot(r.k,r.flux)*det-1));
  }
  t.diagnostic("Maximum derivative, flux and round trip errors "+[derivative,power,roundtrip]);
  assert.ok(derivative<1e-9 && power<1e-13 && roundtrip<1e-13);
});

test("Optical length by wave-covector quadrature on a bent cloak ray",t=>{
  // Choose endpoints exactly on the outer circle. Interior midpoint
  // quadrature therefore avoids the derivative jump at both seams.
  const g=radialDevice({inner:.5,outer:1,geometry:"cylindrical"});
  let prior=Infinity;
  for (const n of [32,64,128,256]) {
    const ray=g.ray({origin:[-.8,.6,0],direction:[1,0,0],length:1.6,samples:2*n+1});
    let sum=0;
    for (let i=0;i<2*n;i+=2) {
      const a=ray[i], b=ray[i+2], m=ray[i+1];
      assert.ok(Math.abs(dot(m.k,m.tangent)-1)<1e-13);
      sum+=dot(m.k,b.point.map((x,j)=>x-a.point[j]));
    }
    assert.ok(Math.abs(ray[n].point[1]-.8)<1e-14);
    assert.ok(error(ray.at(-1).point,[.8,.6,0])<1e-14);
    const e=Math.abs(sum-1.6);
    t.diagnostic(n+" ray segments, optical length error in metres "+e);
    assert.ok(e<prior/3.9);
    prior=e;
  }
  assert.ok(prior<2e-5);
});

test("Finite core concentration and regularisation preserve total flux",()=>{
  for (const geometry of ["cylindrical","spherical"]) for (const virtual of [.25,1]) {
    const inner=.5, s=inner/virtual, cylinder=geometry==="cylindrical";
    const d=radialDevice({inner,outer:2,virtual,geometry});
    const middle=d.ray({origin:[-3,0,0],direction:[1,0,0],length:6})[128];
    assert.equal(middle.region,"core");
    assert.equal(middle.flux[0]*(cylinder?s:s*s),1);
    assert.deepEqual(d.material([0,0,0]).eps,cylinder ? diag(1,1,1/(s*s)) : diag(1/s,1/s,1/s));
    assert.equal(d.map([virtual,0,0])[0],inner);
    assert.equal(d.inverse([inner,0,0])[0],virtual);
  }
});

test("Explicit singularities, reversed maps and missed singular crossings",()=>{
  const g=radialDevice({inner:1,outer:2});
  assert.throws(()=>g.ray({origin:[-2,0,1],direction:[1,0,0],length:4,samples:2}),RangeError);
  assert.throws(()=>g.material([1,0,0]),RangeError);
  assert.throws(()=>g.inverse([0,.5,0]),RangeError);
  assert.throws(()=>g.map([0,0,1]),RangeError);
  assert.throws(()=>radialDevice({inner:1,outer:2,virtual:2}),RangeError);
  for (const z of [0,-1,1e-20,Infinity]) assert.throws(()=>pushForward(diag(1,1,z),diag(1,1,1)),RangeError);
  assert.throws(()=>pushForward(diag(1,1,1),F.of(1)),TypeError);
});

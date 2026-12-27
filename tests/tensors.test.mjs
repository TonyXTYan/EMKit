import test from "node:test";
import assert from "node:assert/strict";
import {mode,slab,laminate,refract} from "../js/tensors.js";
import {multilayer} from "../js/multilayer.js";
import {abs,sub,add,mul,scale,div} from "../js/waves.js";

const frequency=10e9, thickness=.002, c=299792458;
const Z0=1/(8.8541878128e-12*c);
const error=(x,y)=>abs(sub(x,y));
const finiteLayer={frequency,thickness};

test("An indefinite principal tensor carries high-k waves and reverses lateral power",()=>{
  for (const u of [-1e3,-4,-.7,.7,4,1e3]) {
    const a=mode({eps:{perp:2,parallel:-3},u});
    assert.ok(Math.abs(a.q[0]/Math.sqrt(2*(1+u**2/3))-1)<1e-14);
    assert.ok(a.normal>0 && a.transverse*u<0 && a.fluxAngle*u<0);
    assert.ok(Math.abs(a.transverse*2*Z0/u+1/3)<1e-14);
    const b=mode({eps:{perp:-2,parallel:3},u});
    if (u*u>3) assert.ok(b.q[0]<0 && b.normal>0);
    else assert.ok(b.q[1]<0 && b.normal===0);
  }
  const both=mode({eps:-2,mu:-3});
  assert.ok(both.q[0]<0 && both.normal>0);
  assert.equal(mode({eps:-1}).fluxAngle,null);
});

test("Tilted complex eigenfields solve both Cartesian curl equations",t=>{
  const eps={perp:[2,-.01],parallel:[-3,-.02]}, mu={perp:[1.5,-.08],parallel:[.4,-.05]};
  let worst=0;
  for (const polarisation of ["TE","TM"]) for (const u of [-4,-.75,0,.5,3])
    for (const tilt of [-.73,0,.2,1.3]) {
      const {q,E,H,normal}=mode({eps,mu,polarisation,u,tilt});
      assert.ok(q[1]<0 && normal>0);
      const h=H.map(x=>scale(x,Z0));
      // k/k₀ × E = μ h and k/k₀ × h = −ε E. Build each tensor
      // from its principal projector rather than eliminating a component.
      const cross=v=>[scale(mul(q,v[1]),-1),sub(mul(q,v[0]),scale(v[2],u)),scale(v[1],u)];
      function apply({perp,parallel},v) {
        const axis=[Math.sin(tilt),0,Math.cos(tilt)];
        const dot=add(scale(v[0],axis[0]),scale(v[2],axis[2]));
        return v.map((x,i)=>add(mul(perp,x),scale(mul(sub(parallel,perp),dot),axis[i])));
      }
      const d=apply(eps,E), b=apply(mu,h);
      for (let i=0;i<3;i++) worst=Math.max(worst,error(cross(E)[i],b[i]),abs(add(cross(h)[i],d[i])));
    }
  t.diagnostic("Maximum scaled curl error "+worst);
  assert.ok(worst<1e-12);
});

test("Isotropic limit agrees with the scattering cascade in both polarisations",t=>{
  let worst=0;
  for (const polarisation of ["TE","TM"]) for (const angle of [-1,0,.71])
    for (const [eps,mu] of [[2,1],[.18,1],[-1.7,-1.2],[[2,-.1],[.6,-.09]],[-4,1]]) {
      const a=slab({...finiteLayer,angle,eps,mu,polarisation,tilt:.82});
      const b=multilayer({angle,frequency,polarisation,layers:[{eps,mu,thickness}]});
      worst=Math.max(worst,error(a.r,b.reflection),error(a.t,b.transmission),Math.abs(a.A-b.A));
    }
  t.diagnostic("Maximum amplitude or absorption error "+worst);
  assert.ok(worst<1e-12);
});

test("A symmetric unit cell converges to the arithmetic and harmonic laminate",t=>{
  const x=[2,-.04], y=[-6,-.15], fill=.6, eps=laminate(x,y,fill);
  assert.ok(eps.perp[0]<0 && eps.parallel[0]>0);
  for (const polarisation of ["TE","TM"]) {
    const angle=.45, a=slab({...finiteLayer,eps,angle,polarisation});
    let prior=Infinity;
    for (const n of [4,8,16,32,64]) {
      const layer=(eps,f)=>({eps,thickness:thickness*f/n});
      const layers=Array.from({length:n},()=>[layer(x,fill/2),layer(y,1-fill),layer(x,fill/2)]).flat();
      const b=multilayer({frequency,angle,polarisation,layers});
      const e=Math.max(error(a.r,b.reflection),error(a.t,b.transmission));
      t.diagnostic(polarisation+" "+n+" periods, amplitude error "+e);
      assert.ok(e<prior/3.9);
      prior=e;
    }
    assert.ok(prior<1e-5);
  }
});

test("Normal-incidence electric zero and double zero have distinct finite limits",t=>{
  const K=2*Math.PI*frequency/c*thickness;
  const expected=div([2,0],[2,K]);
  let worst=0;
  for (const polarisation of ["TE","TM"]) {
    const a=slab({...finiteLayer,eps:0,polarisation});
    worst=Math.max(worst,error(a.t,expected),error(a.r,sub([1,0],expected)));
    assert.ok(Math.abs(a.R-K*K/(4+K*K))<1e-14);
    const b=slab({...finiteLayer,eps:0,mu:0,polarisation});
    assert.equal(b.T,1);
    assert.equal(b.R,0);
    for (const eps of [1e-6,-1e-6,1e-12,-1e-12,1e-24]) {
      const enz=slab({...finiteLayer,eps,polarisation});
      const both=slab({...finiteLayer,eps,mu:2*eps,polarisation});
      assert.ok(error(enz.t,a.t)<Math.abs(eps)+1e-14);
      assert.ok(error(both.t,b.t)<Math.abs(eps)+1e-14);
    }
  }
  t.diagnostic("Maximum ENZ amplitude error "+worst);
  assert.ok(worst<1e-14);
});

test("Walk-off phase reverses with tilt and thick passive slabs decay",()=>{
  const eps={perp:2,parallel:5}, angle=.6, tilt=.4;
  const a=slab({...finiteLayer,angle,tilt,eps}), b=slab({...finiteLayer,angle,tilt:-tilt,eps});
  const shift=-(5-2)*Math.sin(tilt)*Math.cos(tilt)*Math.sin(angle)/(2*Math.sin(tilt)**2+5*Math.cos(tilt)**2);
  const phase=-2*shift*2*Math.PI*frequency/c*thickness;
  assert.ok(error(div(a.t,b.t),[Math.cos(phase),Math.sin(phase)])<1e-13);
  assert.ok(Math.abs(a.A)<1e-13 && error(a.r,b.r)<1e-13);
  const thick=slab({frequency,thickness:300,eps:{perp:[-2,-1],parallel:[3,-.2]},angle,tilt});
  assert.ok(thick.T===0 && thick.A>0 && thick.A<1);
});

test("Invalid inputs, longitudinal singularities and unresolved poles are rejected",()=>{
  for (const bad of [{eps:[1,.3]},{tilt:NaN},{u:Infinity},{polarisation:"X"},
    {eps:{perp:1,parallel:-1},tilt:Math.PI/4},{eps:0,u:1}])
    assert.throws(()=>mode(bad),RangeError);
  for (const bad of [{frequency:0},{thickness:0},{angle:Math.PI/2},{eps:0,angle:.4}])
    assert.throws(()=>slab({...finiteLayer,...bad}),RangeError);
  assert.throws(()=>laminate(1,-1,.5),RangeError);
  assert.throws(()=>laminate(3,2,-.1),RangeError);
  assert.deepEqual(laminate(0,2,.25),{perp:[1.5,0],parallel:[0,0]});
});

test("Vacuum refraction matches tangential fields and normal power at the surface",t=>{
  let worst=0;
  for (const polarisation of ["TE","TM"]) for (const angle of [-1,.4])
    for (const eps of [{perp:2,parallel:-1}, {perp:[-2,-.3],parallel:[3,-.1]}, .1]) {
      const a=refract({polarisation,angle,eps,tilt:.3});
      const te=polarisation==="TE";
      const h=scale(a.H[te ? 0 : 1],te ? -Z0 : Z0);
      const target=scale(sub([1,0],a.r),te ? Math.cos(angle) : 1/Math.cos(angle));
      worst=Math.max(worst,error(a.t,add([1,0],a.r)),error(h,target),Math.abs(a.R+a.T-1));
    }
  const brewster=refract({angle:Math.atan(1.5),eps:2.25});
  assert.ok(brewster.R<1e-28);
  t.diagnostic("Maximum field or power mismatch "+worst);
  assert.ok(worst<1e-13);
});

test("Pure layers and two zero constituents have exact laminate limits",()=>{
  const material=[2,-.05];
  for (const t of [laminate(material,0,1),laminate(0,material,0)]) {
    assert.deepEqual(t,{perp:material,parallel:material});
    assert.notEqual(t.perp,t.parallel);
    assert.notEqual(t.perp,material);
  }
  assert.deepEqual(laminate(0,0,.4),{perp:[0,0],parallel:[0,0]});
});

import assert from "node:assert/strict";
import test from "node:test";
import {box,monitor,farField,directivity,Z0} from "../js/nearFar.js";
import {add,scale,mul,cis,abs,sub} from "../js/waves.js";
import {createVolume} from "../js/volume.js";

const frequency=299792458, k=2*Math.PI, moment=.01;
const peak=k*Z0*moment/(4*Math.PI);
const expectedPower=Z0*(k*moment)**2/(12*Math.PI);

// Exact Hertzian current element along +z, including the static and
// induction terms. In spherical coordinates E has r, θ components,
// H has only a φ component. Avoid the axis singularity by using ẑ.
function dipole(x,y,z) {
  const r=Math.hypot(x,y,z), u=[x/r,y/r,z/r];
  const a=scale(cis(-k*r),moment/(4*Math.PI));
  const induction=mul(a,[1/r**2,-1/(k*r**3)]);
  const transverse=add(induction,mul(a,[0,k/r]));
  const E=u.map((v,j)=>scale(add(scale(induction,2*u[2]*v),
    scale(transverse,u[2]*v-Number(j===2))),Z0));
  const B=mul(a,[1/r**2,k/r]);
  return {E,H:[scale(B,-u[1]),scale(B,u[0]),[0,0]]};
}

function dipoleSurface(n,offset=[0,0,0]) {
  return box({frequency,lower:offset.map(x=>x-.25),upper:offset.map(x=>x+.25),
    counts:[n,n,n],field:(...p)=>dipole(...p.map((x,j)=>x-offset[j]))});
}

const rays=[[1,0,0],[0,.6,.8],[0,0,1],[-.48,.64,-.6]];
function discrepancy(data,offset=[0,0,0]) {
  let worst=0;
  for (const u of rays) {
    const {E,H}=farField(data,u);
    const shift=cis(k*u.reduce((sum,x,i)=>sum+x*offset[i],0));
    const expected=u.map((x,i)=>mul(shift,[0,peak*(u[2]*x-Number(i===2))]));
    for (let i=0;i<3;i++) {
      const j=(i+1)%3, l=(i+2)%3;
      const h=sub(scale(expected[l],u[j]),scale(expected[j],u[l]));
      worst=Math.max(worst,abs(sub(expected[i],E[i]))/peak,abs(sub(h,scale(H[i],Z0)))/peak);
    }
  }
  return worst;
}

test("Near-to-far · closed dipole field and translation phase",t=>{
  const errors=[6,12,24].map(n=>discrepancy(dipoleSurface(n)));
  const offset=[.2,.3,-.4], translated=discrepancy(dipoleSurface(24,offset),offset);
  t.diagnostic("Worst normalised component errors "+errors+", translated "+translated);
  assert.ok(errors[0]/errors[1]>3.8 && errors[1]/errors[2]>3.8);
  assert.ok(Math.max(errors[2],translated)<.002);
});

test("Near-to-far · radiation resistance, dipole directivity and transverse wave",t=>{
  const data=dipoleSurface(24), d=directivity(data);
  const powerError=Math.abs(d.power/expectedPower-1), patternError=Math.abs(d.maximum-1.5);
  t.diagnostic("Relative radiated power error "+powerError+", peak directivity error "+patternError);
  assert.ok(powerError<.004 && patternError<.002);
  assert.ok(d.at([0,0,1])<1e-25);
  for (const u of rays) {
    const {E}=farField(data,u);
    assert.ok(abs(E.reduce((sum,v,j)=>add(sum,scale(v,u[j])),[0,0]))<1e-14*peak);
    assert.ok(Math.abs(d.at(u)-1.5*(1-u[2]**2))<.002);
  }
});

test("Near-to-far · an external plane wave cancels on a closed box",t=>{
  const plane=(x,y,z)=>({E:[cis(-k*z),[0,0],[0,0]],H:[[0,0],scale(cis(-k*z),1/Z0),[0,0]]});
  const errors=[8,16,32].map(n=>{
    const data=box({frequency,lower:[0,0,0],upper:[.5,.5,.5],counts:[n,n,n],field:plane});
    return Math.max(...rays.map(u=>Math.hypot(...farField(data,u).E.flat())));
  });
  t.diagnostic("Source-free box residual fields in V "+errors);
  assert.ok(errors[2]<.0005 && errors[0]/errors[2]>15);
});

// Analytic phasors at the actual staggered positions and times isolate
// the time monitor from any numerical propagation or absorbing layer.
function synthetic(n,complex) {
  const shape=[n+2,n+2,n+2], h=.5/n, size=(n+2)**3;
  const centre=(n/2+1)*h, dt=1/(32*frequency);
  const m=monitor({shape,spacing:h,lower:[1,1,1],upper:shape.map(x=>x-1),dt,frequencies:[frequency]});
  const e=new Float64Array(3*size), hfield=e.slice();
  const ei=complex ? e.slice() : null, hi=complex ? e.slice() : null;
  const data=[];
  for (let index=0;index<size;index++) {
    const b=[index%shape[0],Math.floor(index/shape[0])%shape[1],Math.floor(index/(shape[0]*shape[1]))];
    if (!b.some(i=>i<=1 || i>=n)) continue;
    for (let j=0;j<3;j++) {
      const position=electric=>b.map((i,p)=>h*(i+((p===j)===electric ? .5 : 0))-centre);
      const E=dipole(...position(true)).E[j], H=dipole(...position(false)).H[j];
      data.push([index+j*size,E,scale(H,Z0)]);
    }
  }
  for (let step=0;step<32;step++) {
    const a=cis(k*step/32), b=cis(k*(step-.5)/32);
    for (const [index,x,y] of data) {
      const E=mul(x,a), H=mul(y,b);
      e[index]=E[0]; hfield[index]=H[0];
      if (complex) { ei[index]=E[1];hi[index]=H[1]; }
    }
    m.sample({e,h:hfield,ei,hi});
  }
  return discrepancy(m.surface(),[centre,centre,centre]);
}

test("Near-to-far · Yee half-cell and half-time offsets for real and complex sampling",t=>{
  const errors=[6,12,24].map(n=>synthetic(n,false)), analytic=synthetic(12,true);
  t.diagnostic("Normalised staggered field errors "+errors+", complex at 12 "+analytic);
  assert.ok(Math.abs(errors[1]-analytic)<1e-14);
  assert.ok(errors[2]<.004 && errors[0]/errors[2]>14);
});

test("Near-to-far · pulsed current element on a live 3D vacuum grid",t=>{
  const n=22, shape=[n,n,n+1], spacing=.001, f=frequency/(16*spacing), steps=240;
  const v=createVolume({shape,spacing,courant:.45,pml:5,boundary:["cpml","cpml","cpml"]});
  const index=2*n*n*(n+1)+n/2+n*(n/2+n*n/2);
  const m=monitor({shape,spacing,lower:[7,7,7],upper:[15,15,16],frequencies:[f],dt:v.dt});
  let source=[0,0];
  for (let i=0;i<steps;i++) {
    v.step();
    const x=(i-65)/12, drive=-x*Math.exp(-.5*x*x);
    v.e[index]+=drive;
    m.sample(v);
    source=add(source,scale(cis(-2*Math.PI*f*v.dt*i),drive));
  }
  const d=directivity(m.surface(),{polar:8,azimuthal:16});
  // The electric kick represents −Jz Δt/ε₀ in one voxel.
  const currentMoment=2*abs(source)/steps*spacing**3*(8.8541878128e-12/v.dt);
  const reference=(2*Math.PI/(16*spacing)*currentMoment)**2*Z0/(12*Math.PI);
  const power=Math.abs(d.power/reference-1), pattern=Math.abs(d.maximum-1.5);
  t.diagnostic("Live grid relative power error "+power+", peak directivity error "+pattern);
  assert.ok(power<.03 && pattern<.02 && d.at([0,0,1])<1e-12);
});

test("Near-to-far · unresolved and dark surfaces",()=>{
  const zero=[[0,0],[0,0],[0,0]];
  const args={frequency,lower:[0,0,0],upper:[1,1,1],counts:[2,2,2],field:()=>({E:zero,H:zero})};
  const dark=box(args);
  assert.equal(farField(dark,[1,0,0]).intensity,0);
  assert.throws(()=>directivity(dark),RangeError);
  assert.throws(()=>farField(dark,[0,0,0]),RangeError);
  assert.throws(()=>box({...args,counts:[1,1,0]}),RangeError);
  assert.throws(()=>monitor({shape:[5,5,5],spacing:1,lower:[0,1,1],upper:[4,4,4],
    frequencies:[1],dt:.1}),RangeError);
});

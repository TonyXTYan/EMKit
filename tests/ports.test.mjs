import assert from "node:assert/strict";
import test from "node:test";
import {channel,monitor,runCell,retrieve} from "../js/ports.js";
import {add,mul,scale,div,cis,abs,sub} from "../js/waves.js";
import {grating} from "../js/rcwa.js";

const c=299792458, tau=2*Math.PI;
const error=(x,y)=>abs(sub(x,y));

// Fresnel sum for a symmetric lossless slab in vacuum, both ports at faces.
function exactSlab(frequency,n,d) {
  const r=(1-n)/(1+n), p=cis(-tau*frequency*n*d/c), p2=mul(p,p);
  const den=sub([1,0],scale(p2,r*r));
  return [div(scale(sub([1,0],p2),r),den),div(scale(p,1-r*r),den)];
}

test("Volume ports · bidirectional dielectric retrieval and continuum convergence",t=>{
  let previous=Infinity;
  for (const refine of [1,2]) {
    const nz=90*refine, eps=new Float64Array(3*nz).fill(1);
    for (let a=0;a<3;a++) eps.fill(2.25,a*nz+40*refine,a*nz+50*refine);
    const volume={shape:[1,1,nz],eps,spacing:.001/refine,pml:12*refine,courant:.5};
    const faces=[40*refine-.5,50*refine-.5];
    const run=runCell({volume,steps:5000*refine,faces,frequencies:[4e9,6e9,8e9],both:true});
    const fits=retrieve(run,{indexHint:1.5});
    let s=0,index=0,diagnostic=0;
    for (const [j,p] of run.samples.entries()) {
      const [r,v]=exactSlab(p.frequency,1.5,.01);
      s=Math.max(s,error(r,p.s11),error(r,p.s22),error(v,p.s12),error(v,p.s21));
      assert.equal(fits[j].ok,true,fits[j].error);
      index=Math.max(index,error(fits[j].index,[1.5,0]));
      diagnostic=Math.max(diagnostic,Math.abs(p.A),p.reciprocity,p.asymmetry,p.referenceError,p.referenceReflection);
      assert.ok(p.missingOpen===0 && p.converted<1e-20);
    }
    t.diagnostic("Refinement "+refine+", complex S error "+s+", index error "+index+
      ", largest calibration or symmetry residual "+diagnostic);
    assert.ok(s<previous/3.9 && s<.0052/(refine**2) && index<.0036/(refine**2) && diagnostic<1e-10);
    previous=s;
  }
});

test("Volume ports · oblique TE and TM reflection from PEC on two sides",t=>{
  const shape=[2,2,70],pec=new Uint8Array(3*70*4);
  for (let j=0;j<2;j++) pec.fill(1,(j*70+34)*4,(j*70+42)*4);
  let worst=0;
  for (const polarisation of ["TE","TM"]) {
    const run=runCell({volume:{shape,pec,spacing:.001,bloch:[.1,.05,0],pml:10,courant:.5},
      steps:3000,faces:[34,41],frequencies:[6e9,8e9],both:true,polarisation});
    for (const {s11,s22,s12,s21,converted} of run.samples) {
      worst=Math.max(worst,error(s11,[-1,0]),error(s22,[-1,0]),abs(s12),abs(s21));
      assert.ok(converted<1e-24);
    }
    assert.ok(retrieve(run).every(bin=>!bin.ok));
  }
  t.diagnostic("Worst complex PEC scattering error "+worst);
  assert.ok(worst<1e-5);
});

test("Volume ports · diffraction channels compared with independent Fourier modal method",t=>{
  const shape=[24,1,64],spacing=.001,eps=new Float64Array(24*64*3).fill(1);
  for (let z=30;z<34;z++) for (let a=0;a<3;a++)
    eps.fill(2.25,(a*64+z)*24+6,(a*64+z)*24+18);
  const run=runCell({volume:{shape,spacing,eps,pml:10,courant:.5},planes:[21,44],
    steps:3200,faces:[29.5,33.5],orders:[[-1,0],[0,0],[1,0]],both:true,polarisation:"TE",frequencies:[16e9]});
  const [data]=run.samples;
  const ref=grating({frequency:16e9,period:.024,polarisation:"TE",order:15,
    layers:[{epsilon:2.25,fill:.5,thickness:.004}]});
  let worst=0;
  for (const {order:[m],polarisation,R,T} of data.channels) {
    const target=ref.orders.find(o=>o.m===m);
    if (polarisation==="TE") worst=Math.max(worst,Math.abs(R-target.R),Math.abs(T-target.T));
    else assert.ok(R+T<1e-20);
  }
  t.diagnostic("Largest absolute order-power discrepancy "+worst+", flux residual "+Math.abs(data.A));
  assert.ok(data.openOrders===3 && data.missingOpen===0 && data.converted>.13);
  assert.ok(worst<.007 && Math.abs(data.A)<1e-5);
  assert.equal(retrieve(run)[0].ok,false);
});

test("Volume ports · finite-window one-sided through calibration and missing orders",()=>{
  const run=runCell({volume:{shape:[12,1,42],spacing:.002},faces:[17,24],frequencies:[16e9]});
  const [p]=run.samples;
  assert.ok(abs(p.s11)===0 && Math.abs(p.T-1)<1e-14 && p.missingOpen===2);
  const {kz}=channel({shape:[12,1,42],spacing:.002,dt:run.dt,frequency:16e9});
  assert.ok(error(p.s21,cis(-kz*run.thickness))<1e-14);
  assert.equal(retrieve(run)[0].ok,false);
});

test("Volume ports · standalone monitor resolves counterpropagating Yee harmonics",t=>{
  const shape=[4,3,16],spacing=.003,dt=.5*spacing/c,frequency=12e9;
  const bloch=[.4,.3,0],planes=[4,11], grid={shape,spacing,dt,bloch};
  const {TM,admittance,kx,ky,kz}=channel({...grid,frequency});
  const m=monitor({...grid,planes,frequencies:[frequency]});
  const N=4*3*16,e=new Float64Array(3*N),ei=e.slice(),h=e.slice(),hi=e.slice();
  const A=[.8,.4], B=[-.2,.5];
  function wave(z,sign) {
    return add(mul(cis(-z*kz*spacing),A),scale(mul(cis(z*kz*spacing),B),sign));
  }
  for (let step=0;step<7;step++) {
    for (let j=0;j<N;j++) for (let a=0;a<2;a++) {
      const x=(j%4)+(a===0?.5:0), y=(Math.floor(j/4)%3)+(a===1?.5:0), z=Math.floor(j/12);
      const phi=tau*frequency*dt*step-(x*kx+y*ky)*spacing;
      const E=scale(mul(cis(phi),wave(z,1)),TM[a]);
      const H=scale(mul(cis(phi-Math.PI*frequency*dt),wave(z+.5,-1)),(a?-1:1)*TM[a]*admittance.TM);
      e[a*N+j]=E[0]; ei[a*N+j]=E[1];
      h[(1-a)*N+j]=H[0]; hi[(1-a)*N+j]=H[1];
    }
    m.sample({e,ei,h,hi});
  }
  const [bin]=m.result();
  let worst=0;
  for (const point of bin.channels) for (const [j,plane] of [point.front,point.back].entries()) {
    const phase=planes[j]*spacing*kz;
    if (point.polarisation==="TE") worst=Math.max(worst,abs(plane.forward),abs(plane.backward));
    else worst=Math.max(worst,error(plane.forward,mul(A,cis(-phase))),error(plane.backward,mul(B,cis(phase))));
  }
  t.diagnostic("Worst complex bidirectional amplitude error "+worst);
  assert.ok(worst<1e-13);
});

test("Volume ports · invalid layouts, closed channels, and incompatible retrieval",()=>{
  const volume={shape:[1,1,44],spacing:.001};
  const options={volume,frequencies:[8e9],faces:[17,25]};
  for (const bad of [{steps:2},{planes:[8,25]},{frequencies:[]},{taper:1},
    {volume:{...volume,eps:4}},{orders:[[0,0],[0,0]]},{orders:[[0,0],[1,0]]},
    {volume:{...volume,bloch:[.5,0,0]},polarisation:"TE"}])
    assert.throws(()=>runCell({...options,...bad}),RangeError);
  const run=runCell(options);
  const [p]=run.samples;
  for (const bad of [{asymmetry:.2},{converted:.15},{s11:[1.1,0]},{s21:[0,0]}])
    assert.equal(retrieve({...run,samples:[{...p,...bad}]})[0].ok,false);
});

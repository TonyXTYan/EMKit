import assert from 'node:assert/strict';
import test from 'node:test';
import {
  segmentField, loopField, circularField, circularLoop, mutualInductance, mu0
} from '../js/magnetostatics.js';

const k=mu0/(4*Math.PI);
const scale=(v,x)=>v.map(a=>a*x);
const shift=(v,w)=>v.map((x,i)=>x+w[i]);
const norm=v=>Math.hypot(...v);
const rel=(v,w)=>norm(v.map((a,i)=>a-w[i]))/norm(w);
const square=z=>[[-1,-1,z],[1,-1,z],[1,1,z],[-1,1,z]];
const ring={radius:1,normal:[0,0,1],centre:[0,0,0],current:1};

test('Magnetostatics · straight segment, orientation and polygon closure',t=>{
  const a=[0,0,-1], b=[0,0,1];
  let worst=0;
  for (const h of [1e-10,.004,.72,1,70]) {
    const reference=[0,2*k/(h*Math.hypot(1,h)),0];
    worst=Math.max(worst,rel(segmentField(a,b,1,[h,0,0]),reference));
    worst=Math.max(worst,rel(segmentField(b,a,-1,[h,0,0]),reference));
  }
  assert.equal(norm(segmentField(a,b,1,[0,0,1.01])),0);
  const loop=square(0);
  for (const z of [0,-.32,1.4,8]) {
    const field=[0,0,8*k/((1+z*z)*Math.sqrt(2+z*z))];
    worst=Math.max(worst,rel(loopField(loop,1,[0,0,z]),field),
      rel(loopField([...loop,loop[0]],1,[0,0,z]),field),
      rel(loopField(loop.toReversed(),1,[0,0,z]),scale(field,-1)));
  }
  assert.ok(worst<2e-14);
  t.diagnostic('Worst relative field error '+worst);
});

test('Magnetostatics · three-dimensional skew polygon versus direct Simpson integration',t=>{
  const vertices=[[.2,0,0],[0,-.1,.65],[1,.4,-.1],[.8,1.3,.1]], point=[.3,.1,.5];
  const field=[0,0,0], n=4096;
  for (const [i,a] of vertices.entries()) {
    const d=shift(vertices[(i+1)%vertices.length],scale(a,-1));
    for (let j=0;j<=n;j++) {
      const r=point.map((x,l)=>x-(a[l]+d[l]*j/n));
      const weight=(j===0||j===n?1:j%2?4:2)*k/(3*n*norm(r)**3);
      for (let l=0;l<3;l++) {
        const u=(l+1)%3, v=(l+2)%3;
        field[l]+=weight*(d[u]*r[v]-d[v]*r[u]);
      }
    }
  }
  const difference=rel(loopField(vertices,1,point),field);
  assert.ok(difference<2e-12);
  t.diagnostic('Relative error vs 4096-panel Simpson rule '+difference);
});

// K and E are complete elliptic integrals evaluated at 70 decimal places.
// See js/docs/magnetostatics.md for formulae. B is in units of μ₀/(4π).
const circularReferences=[
  [.25,.35,.6680801689168940623,5.379694257071677101],
  [1,.002,999.9888089321123878,7.294044419569668406],
  [2,.1,.1000778066527563154,-.5310522679988517768],
  [130,90,1.115873372897091498e-6,-2.221716558048417127e-8],
  [1e-8,-3,-8.941129439216490927e-10,.1986917653159220195],
  [.999,0,0,2008.99331658931029]
];

test('Magnetostatics · circle on axis and against off-axis elliptic integrals',t=>{
  const centre=[1,-2,.5], normal=[1,2,-2];
  const rotated={...ring,normal,centre};
  assert.ok(rel(circularField(rotated,shift(centre,normal)),scale(normal,mu0/(6*10**1.5)))<1e-14);
  for (const panels of [1,2,4]) {
    let worst=0, where;
    for (const [r,z,br,bz] of circularReferences) {
      const error=rel(circularField(ring,[r,0,z],{panels}),scale([br,0,bz],k));
      if (error>worst) { worst=error; where=[r,z]; }
    }
    assert.ok(worst<(panels===1?2e-9:2e-12),String(worst));
    t.diagnostic(panels+' panels per shell, worst relative error '+worst+' at '+where);
  }
});

test('Magnetostatics · inscribed polygons converge quadratically to a tilted circle',t=>{
  const loop={...ring,normal:[-2,.8,3],centre:[.1,-.4,.2],radius:.5};
  const p=[0,0,1], ref=circularField(loop,p);
  const errors=[32,64,128,256].map(n=>rel(loopField(circularLoop(loop,n),1,p),ref));
  for (let i=1;i<errors.length;i++) assert.ok(errors[i]<errors[i-1]*.26);
  t.diagnostic('Relative error for 32 to 256 edges '+errors);
});

test('Magnetostatics · mutual inductance of separated wires, reciprocity and reversal',t=>{
  // Closed double integral of 1/sqrt((s-t)^2+h^2) for two parallel 2 m edges.
  const parallel=h=>2*(2*Math.asinh(2/h)-Math.hypot(2,h)+h);
  for (const panels of [1,2]) {
    let worst=0;
    for (const gap of [.001,.2,1.4]) {
      const exact=4*k*(parallel(gap)-parallel(Math.hypot(gap,2)));
      const M=mutualInductance(square(0),square(gap),{panels});
      worst=Math.max(worst,Math.abs(M/exact-1));
    }
    assert.ok(worst<(panels===1?2e-10:2e-13),String(worst));
    t.diagnostic(panels+' panels per shell, worst relative inductance error '+worst);
  }
  const p=square(0),q=[[-1,.1,1],[1,.2,1.5],[.5,.4,.9]];
  const M=mutualInductance(p,q);
  assert.ok(Math.abs(mutualInductance(q,p)/M-1)<2e-14);
  assert.ok(Math.abs(mutualInductance(p.toReversed(),q)/M+1)<2e-14);
});

test('Magnetostatics · reject degenerate geometry, singular probes and touching filaments',()=>{
  assert.throws(()=>segmentField([0,0,0],[0,0,0],1,[1,0,0]),RangeError);
  assert.throws(()=>loopField(square(0),0,[1,0,0]),RangeError);
  assert.throws(()=>loopField(square(0),1,[1,1,0]),RangeError);
  assert.throws(()=>loopField(square(0),1,[NaN,0,1]),TypeError);
  assert.throws(()=>circularField(ring,[1,0,0]),RangeError);
  assert.throws(()=>circularLoop({...ring,normal:[0,0,0]}),RangeError);
  assert.throws(()=>mutualInductance(square(0),square(0)),RangeError);
  assert.throws(()=>mutualInductance(square(0),[[1,0,1],[1,0,-1],[0,0,-1]]),RangeError);
  // Almost parallel edges still cross at the origin.
  const p=[[-1,-.8,-.3],[2,1.6,.6],[1,2,1]];
  const q=[[1,.8+1e-8,.3],[-1,-.8-1e-8,-.3],[1,2,-2]];
  assert.throws(()=>mutualInductance(p,q),RangeError);
  assert.throws(()=>mutualInductance(square(0),square(1),{panels:0}),RangeError);
});

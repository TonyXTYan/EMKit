import assert from "node:assert/strict";
import test from "node:test";
import {scatter,huygens,tensor,Z0} from "../js/sheets.js";

const x=[[1,0],[0,0]], y=[[0,0],[1,0]];
const error=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

test("GSTC · TE and TM Fresnel flux in both directions",t=>{
  let worst=0;
  for (const side of ["left","right"]) for (const u of [0,.6,-.9]) for (const incident of [x,y]) {
    const result=scatter({side,u,incident,left:1,right:1.5});
    const j=incident===x ? 0 : 1;
    const Y=[1,1.5].map(n=>{
      const cosine=Math.cos(Math.asin(u/n));
      return j===0 ? n/cosine : n*cosine;
    });
    const [a,b]=side==="left" ? Y : Y.reverse();
    const r=(a-b)/(a+b), v=2*a/(a+b);
    worst=Math.max(worst,error(result.reflected[j],[r,0]),error(result.transmitted[j],[v,0]),
      Math.abs(result.R-r*r),Math.abs(result.T-v*v*b/a),result.balance,
      Math.abs(result.incidentFlux*2*Z0/a-1),Math.abs(result.maximumGain-1));
  }
  assert.ok(worst<2e-14);
  t.diagnostic("Maximum field or flux error "+worst);
});

test("GSTC · purely electric sheet reaches one-half absorption",t=>{
  let worst=0;
  for (const g of [0,.03,.3,2,20]) for (const b of [-4,0,.3]) {
    const result=scatter({response:tensor({electric:[g,b]})});
    const near=4*g/((2+g)**2+b*b);
    worst=Math.max(worst,Math.abs(result.A-near),Math.abs(result.maximumGain-1),result.balance);
    assert.ok(result.passive && result.A<=.5+1e-14);
    if (g===2 && b===0) assert.equal(result.A,.5);
  }
  const sink=scatter({response:tensor({electric:[2,0],magnetic:[2,0]})});
  assert.equal(sink.A,1);
  assert.equal(sink.maximumGain,0);
  assert.ok(worst<2e-14);
  t.diagnostic("Maximum scalar absorption or balance error "+worst);
});

test("GSTC · Huygens retarders rotate linear polarisation and set handedness",t=>{
  let worst=0;
  for (const phi of [-2.9,-1,0,1,2.9]) for (const amplitudeX of [0,.4,1]) {
    const s=scatter({response:huygens({phaseX:phi,amplitudeX})});
    worst=Math.max(worst,s.R,error(s.transmitted[0],[amplitudeX*Math.cos(phi),amplitudeX*Math.sin(phi)]),
      Math.abs(s.maximumGain-amplitudeX**2),Math.abs(s.A-(1-amplitudeX**2)),s.balance);
    assert.ok(s.passive);
  }
  for (const side of ["left","right"]) {
    const p=scatter({side,response:huygens({phaseX:Math.PI/2,phaseY:-Math.PI/2,angle:Math.PI/4})});
    worst=Math.max(worst,p.R,error(p.transmitted[0],[0,0]),error(p.transmitted[1],[0,1]));
  }
  const circ=scatter({response:huygens({phaseX:0,phaseY:-Math.PI/2}),incident:[[1,0],[1,0]]});
  worst=Math.max(worst,error(circ.transmitted[0],[1,0]),error(circ.transmitted[1],[0,-1]));
  assert.ok(worst<2e-14);
  t.diagnostic("Worst retarder amplitude or power error "+worst);
});

test("GSTC · reciprocal magnetoelectric transformer matches dissimilar media",()=>{
  // eR=2eL, hR=hL/2. The output electric amplitude doubles while flux is preserved.
  const response=tensor({em:[2/3,0],me:[-2/3,0]});
  for (const side of ["left","right"]) {
    const p=scatter({response,left:4,right:1,side});
    assert.ok(p.passive && p.R<1e-28 && Math.abs(p.T-1)<1e-14);
    assert.ok(error(p.transmitted[0],[side==="left" ? 2 : .5,0])<1e-14);
    assert.ok(Math.abs(p.maximumGain-1)<1e-14);
  }
});

test("GSTC · one passive input cannot certify a whole sheet",()=>{
  const zero=[0,0];
  const response=tensor({electric:[[[.2,0],zero],[zero,[-.5,0]]]});
  const a=scatter({response});
  const b=scatter({response,incident:y});
  assert.ok(a.A>0 && !a.passive && a.minimumLoss===-.5 && a.maximumGain>1);
  assert.ok(b.A<0 && b.balance<1e-14);
  assert.ok(Math.abs(a.maximumGain-25/9)<1e-14);
});

test("GSTC · coherent modal work and reciprocity with complex conversion",t=>{
  const response=tensor({
    electric:[[[.35,.2],[.02,.3]],[[.02,.3],[.15,.7]]],
    magnetic:[[[.14,-.18],[.03,-.06]],[[.03,-.06],[.18,.1]]],
    em:[[[.2,0],[.3,0]],[[-.08,0],[0,0]]],
    me:[[[-.2,0],[.08,0]],[[-.3,0],[0,0]]]
  });
  let worst=0;
  for (const u of [-.7,0,.2,.95]) for (const side of ["left","right"]) {
    const p=scatter({left:1,right:1.6,u,response,incident:[[.3,-.8],[1.2,.35]],side});
    assert.ok(p.passive && p.minimumLoss>.1 && p.maximumGain<1 && p.A>0);
    worst=Math.max(worst,p.balance,p.residual);
    for (let i=0;i<4;i++) for (let j=0;j<4;j++)
      worst=Math.max(worst,error(p.powerScattering[i][j],p.powerScattering[j][i]));
  }
  assert.ok(worst<1e-13);
  t.diagnostic("Maximum work, scattering residual or reciprocity error "+worst);
});

test("GSTC · rank loss, infinite loads, zero flux and invalid media are explicit",()=>{
  assert.throws(()=>scatter({response:tensor({electric:[-2,0]})}),RangeError);
  assert.throws(()=>huygens({phaseX:Math.PI}),RangeError);
  assert.throws(()=>huygens({phaseX:.5,amplitudeX:1.1}),RangeError);
  assert.throws(()=>scatter({incident:[[0,0],[0,0]]}),RangeError);
  assert.throws(()=>scatter({left:1,right:1.5,u:1}),RangeError);
  assert.throws(()=>scatter({response:[[0,0]]}),TypeError);
  assert.throws(()=>tensor({electric:[1,NaN]}),TypeError);
});

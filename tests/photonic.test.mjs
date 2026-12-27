import assert from "node:assert/strict";
import test from "node:test";
import {bands,modes,squarePath} from "../js/photonic.js";

const period=500e-9, c=299792458;
const rods={background:1,epsilon:12,radius:.2};
const families=["TE","TM"];
const intensity=([x,y])=>x*x+y*y;

test("Photonic bands · exact homogeneous light cones, folding, degeneracies and units",t=>{
  let worst=0;
  for (const polarisation of families) for (const k of [[0,0],[.5,0],[.5,.5],[-.1,.25]]) {
    const out=modes({period,polarisation,k,cell:{background:2.25},order:1,count:9});
    const reference=out.G.map(([m,n])=>Math.hypot(k[0]+m,k[1]+n)/1.5).sort((a,b)=>a-b);
    out.modes.forEach((v,i)=>{
      worst=Math.max(worst,Math.abs(v.normalised-reference[i]),Math.abs(v.frequency*period/c-reference[i]),
        Math.abs(intensity(v.field(0,0))-(polarisation==="TE"?1:1/2.25)));
    });
  }
  assert.ok(worst<5e-14);
  t.diagnostic("Worst normalised frequency or field-power error "+worst);
});

test("Photonic bands · quarter-wave stack band edges converge to transfer-matrix roots",t=>{
  // Equal optical thicknesses 2a/3. At X, cos(k a)=−1=1−(9/4)sin²(4π f a/(3c)).
  const lo=3*Math.asin(2*Math.sqrt(2)/3)/(4*Math.PI);
  for (const polarisation of families) {
    const errors=[1,2,4,8].map(order=>{
      const out=modes({period,polarisation,order,count:2,k:[.5,0],
        cell:{background:1,epsilon:4,width:1/3,height:1}});
      return Math.max(...out.modes.map((v,i)=>Math.abs(v.normalised-(i===0?lo:.75-lo))));
    });
    assert.ok(errors.slice(1).every((x,i)=>x<errors[i]));
    assert.ok(errors[3]<(polarisation==="TE" ? .006 : .000015));
    t.diagnostic(polarisation+" errors at orders 1, 2, 4, 8 "+errors);
  }
});

test("Photonic bands · disk harmonics against Bessel and generalised eigensolver",t=>{
  // SciPy 1.17.0 special.j1 and linalg.eigvalsh, same order-4 basis,
  // direct generalised (D, ε) for TM. See js/docs/photonic.md.
  const reference={
    TE:[.3771219898349778,.558439674801979,.6660007457893773,
      .848682415540094,.9018162025455728,1.065461001260618],
    TM:[.23564858767339644,.45674941766271304,.5310018131073015,
      .6836591719787807,.8008195726728372,.8416400475634875]
  };
  let worst=0;
  for (const polarisation of families) {
    const out=modes({period,polarisation,k:[.21,.37],cell:rods,order:4,count:6});
    out.modes.forEach((m,i)=>{worst=Math.max(worst,Math.abs(m.normalised-reference[polarisation][i]));});
  }
  assert.ok(worst<1e-12);
  t.diagnostic("Worst Bessel/independent eigenvalue comparison "+worst);
});

test("Photonic bands · translation, Bloch phase and reciprocity for asymmetric cells",t=>{
  const offset=[.11,-.22], k=[.19,-.3], point=[.14,.27], phase=-2*Math.PI*k[0];
  let worst=0;
  for (const polarisation of families) {
    const options={period,polarisation,k,cell:rods,order:2,count:5};
    const cell={...rods,offset};
    const original=modes(options), shifted=modes({...options,cell});
    const reversed=modes({...options,cell,k:k.map(q=>-q)});
    original.modes.forEach((v,i)=>{
      const u=shifted.modes[i];
      const [x,y]=point.map((w,j)=>(w+offset[j])*period);
      const [a,b]=u.field(x,y), [r,s]=u.field(x+period,y);
      worst=Math.max(worst,Math.abs(u.normalised-v.normalised),
        Math.abs(u.normalised-reversed.modes[i].normalised),
        Math.abs(intensity(v.field(point[0]*period,point[1]*period))-intensity([a,b])),
        Math.hypot(r-a*Math.cos(phase)+b*Math.sin(phase),s-b*Math.cos(phase)-a*Math.sin(phase)));
    });
    for (const q of [[0,0],[.5,.5]]) {
      const symmetric=modes({...options,k:q}), translated=modes({...options,k:q,cell});
      symmetric.modes.forEach((v,i)=>{
        worst=Math.max(worst,Math.abs(v.normalised-translated.modes[i].normalised));
      });
      if (q[0]===0) assert.equal(translated.modes[0].frequency,0);
    }
  }
  assert.ok(worst<1e-11);
  t.diagnostic("Maximum absolute translation, phase or frequency discrepancy "+worst);
});

test("Photonic bands · raster reproduces a shifted rectangular rod",t=>{
  const pixels=[[1,1,1,1],[1,1,5,5],[1,1,5,5],[1,1,1,1]];
  const box={background:1,epsilon:5,width:.5,height:.5,offset:[.25,0]};
  let worst=0;
  for (const polarisation of families) {
    const options={period,k:[-.3,.11],order:2,count:7,polarisation};
    const grid=modes({...options,cell:{pixels}});
    const exact=modes({...options,cell:box});
    grid.modes.forEach((m,i)=>{
      worst=Math.max(worst,Math.abs(m.normalised-exact.modes[i].normalised));
    });
  }
  assert.ok(worst<2e-13);
  t.diagnostic("Maximum raster versus analytic rectangle error "+worst);
});

test("Photonic bands · Γ–X–M–Γ sampled gap under refinement",t=>{
  const path=squarePath(4);
  assert.deepEqual([path[0],path[4],path[8],path[12]],[[0,0],[.5,0],[.5,.5],[0,0]]);
  let residual=0;
  const gaps=[2,3,4].map(order=>{
    const {points,gaps}=bands({path,cell:rods,period,order,count:4,polarisation:"TM"});
    residual=Math.max(residual,...points.map(p=>p.residual));
    assert.equal(gaps[0].below,1);
    assert.equal(gaps[0].above,2);
    return gaps[0];
  });
  assert.ok(residual<1e-12);
  assert.ok(gaps[2].relativeWidth>.38 && gaps[2].relativeWidth<.4);
  const shifts=["lower","upper"].map(key=>Math.abs(gaps[1][key]-gaps[2][key]));
  assert.ok(Math.max(...shifts)<.0005);
  assert.equal(bands({path,cell:rods,period,order:3,count:4,polarisation:"TE"}).gaps.length,0);
  t.diagnostic("Sampled first TM gap "+JSON.stringify(gaps[2])+", last shifts "+shifts+
    ", largest residual "+residual);
});

test("Photonic bands · invalid dimensions, lossy media and unresolved modes",()=>{
  const options={period,cell:rods,k:[0,.3]};
  for (const bad of [{period:0},{order:-1},{count:26},{polarisation:"TEM"},{k:[.6,0]},
    {cell:{...rods,radius:.75}},{cell:{pixels:[[1,2],[3]]}},{cell:{pixels:[[1,-1]]}},
    {cell:{...rods,epsilon:[2,-.1]}}])
    assert.throws(()=>modes({...options,...bad}),RangeError);
  assert.throws(()=>squarePath(0),RangeError);
  assert.throws(()=>bands({...options,path:[]}),RangeError);
  assert.throws(()=>modes({...options,eigen:A=>({vectors:new Float64Array(A.length)})}),RangeError);
});

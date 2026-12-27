import test from "node:test";
import assert from "node:assert/strict";
import {design} from "@tonyxtyan/emkit/inverse";
import {createVolume} from "@tonyxtyan/emkit/volume";

const steps=48, t=Array.from({length:steps},(_,i)=>i), cells=[24,25,39,35,36,41];
const size=3*5*4*4;
const opts={
  volume:{shape:[5,4,4],spacing:.01,courant:.48,boundary:["periodic","periodic","pec"],
    mu:Float64Array.from({length:size},(_,i)=>1+(i%4)*.03),
    initialH:Float64Array.from({length:size},(_,i)=>Math.cos(i)*.03),
    pec:Uint8Array.from({length:size},(_,i)=>i===111)},
  steps,cells,filter:.6,range:[1.2,3.6],
  sources:[{edge:24,values:t.map(i=>Math.sin(.6*i)*Math.exp(-(((i-6)/3)**2)))}],
  receivers:[{edge:103,target:t.map(i=>.1*Math.sin(.15*i)),weights:t.map(i=>i>6?.4:0)},
    {edge:185,target:t.map(()=>0)}]
};
const x=[.1,.3,.4,.2,.6,.8];

test("Design trace reproduces direct field sampling, including a source on a design edge",()=>{
  const fit=design(opts),eps=fit.material(x), v=createVolume({...opts.volume,eps});
  const {traces,loss}=fit.evaluate(x);
  let direct=0;
  for (let i=0;i<steps;i++) {
    v.step();
    v.e[24]+=opts.sources[0].values[i];
    for (const [r,p] of opts.receivers.entries()) {
      assert.equal(traces[r][i],v.e[p.edge]);
      direct+=.5*(p.weights?.[i]??1)*(v.e[p.edge]-p.target[i])**2;
    }
  }
  assert.equal(loss,direct);
  assert.equal(eps[12],1);
  assert.ok(Math.abs(cells.reduce((a,p,i)=>a+(eps[p]-1.2)/2.4-x[i],0))<1e-14);
});

test("Filtered adjoint agrees with per-site centred finite differences and a directional derivative",ctx=>{
  let worst=0;
  for (const filter of [0,.6,1]) {
    const fit=design({...opts,filter}), {gradient}=fit.evaluate(x);
    for (let i=0;i<=x.length;i++) {
      const d=x.map((_,k)=>i===x.length?Math.sin(3*k+1):Number(i===k));
      const h=1e-5;
      const loss=a=>fit.evaluate(x.map((v,k)=>v+a*d[k]),{gradient:false}).loss;
      const diff=(loss(h)-loss(-h))/(2*h);
      const expected=d.reduce((v,di,j)=>v+di*gradient[j],0);
      worst=Math.max(worst,Math.abs(diff-expected));
    }
  }
  ctx.diagnostic("worst absolute gradient error "+worst);
  assert.ok(worst<1e-8);
});

test("Projected descent enforces move, box, inactive materials and fill constraints",()=>{
  const fit=design(opts), initial=cells.map(()=>.5);
  const move=.06,fill=.5;
  const one=fit.optimise(initial,{iterations:1,move,fill});
  assert.ok(one.density.every((a,i)=>Math.abs(a-initial[i])<=move+1e-15));
  const {density,eps,history}=fit.optimise(initial,{iterations:8,move,fill});
  assert.ok(history.length>2 && history.every(({loss,fill},i)=>fill<=.5 && (!i||loss<history[i-1].loss)));
  assert.equal(fit.evaluate(density).loss,history.at(-1).loss);
  assert.ok(density.every(d=>d>=0&&d<=1));
  assert.equal(eps[0],1);
  assert.deepEqual(fit.optimise(x,{fill:0}).density,new Float64Array(cells.length));
  assert.deepEqual(initial,cells.map(()=>.5));
});

test("Fixed-step and mask assumptions are enforced before a design run",()=>{
  for (const patch of [{cells:[24,24]},{cells:[1]},{cells:[31]},{filter:1.1},{range:[2,1]},
    {receivers:[{edge:1,target:t}]},{sources:[{edge:42,values:[1]}]},
    {receivers:[{edge:42,target:t,weights:t.with(3,-1)}]},
    {range:[.5,2]},{volume:{...opts.volume,courant:undefined}},
    {volume:{...opts.volume,complex:true}},{volume:{...opts.volume,electric:[{}]}}])
    assert.throws(()=>design({...opts,...patch}),RangeError);
  const fit=design(opts);
  assert.throws(()=>fit.evaluate(x.with(1,-.1)),RangeError);
  assert.throws(()=>fit.optimise(x,{fill:2}),RangeError);
  assert.throws(()=>fit.optimise(x,{move:0}),RangeError);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createKernels} from "@tonyxtyan/emkit/kernels";
import {evolve} from "@tonyxtyan/emkit/volumeKernels";
import {plane,mixed,worst} from "./volume-reference.mjs";

const kernels=createKernels(readFileSync(new URL("../js/fields-simd.wasm",import.meta.url)));

test("JS and Wasm resolve the same travelling wave over 259 steps",async t=>{
  const wave=plane();
  for (const backend of [undefined,kernels]) {
    const result=await evolve(wave,{steps:259,kernels:backend});
    t.diagnostic(result.backend+" maximum error "+worst(result,wave));
    assert.ok(worst(result,wave)<2e-12);
  }
});

test("SIMD wraps even, odd and singleton rows with heterogeneous PEC and magnetic materials",async t=>{
  let err=0;
  for (const nx of [1,2,3,11,12,21]) {
    const volume=mixed(nx), input=volume.initialE.slice();
    const {e,h}=await evolve(volume,{steps:77});
    const batch=await evolve(volume,{kernels,steps:77});
    err=Math.max(err,worst(batch,{expectedE:e,expectedH:h}));
    assert.deepEqual(volume.initialE,input);
  }
  t.diagnostic("maximum discrepancy "+err);
  assert.ok(err<2e-12);
});

test("unsupported physics and unsafe batches fail without changing caller buffers",async()=>{
  for (const opts of [{complex:true},{bloch:[1,0,0]},{electric:[{}]},
    {magnetic:[{}]},{boundary:["periodic","pec","cpml"]}])
    await assert.rejects(evolve({...mixed(),...opts},{kernels,steps:1}),RangeError);
  await assert.rejects(evolve(mixed(),{steps:-2}),RangeError);
  await assert.rejects(evolve(mixed(),{steps:1,device:{},kernels}),RangeError);
  const e=new Float64Array(24).fill(1), h=e.slice(), ce=e.map(()=>.5), ch=e.map(()=>-.5);
  for (const args of [[[2,1,2],e,h,ce,ch,1],[[2,2,2],e,e,ce,ch,1],
      [[2,2,2],e,h,ce,ch,1.1],[[2,2,2],e,h,ce,h,1],[[2,2,2],e,h,ce,ch.with(3,-2),1],
      [[2,2,2],e,h,ce.with(0,0),ch,1],[[2,2,2],e,h,ce.with(0,NaN),ch,1]]) {
    assert.throws(()=>kernels.yeeVolume(...args),RangeError);
    assert.deepEqual(e,new Float64Array(24).fill(1));
    assert.deepEqual(h,e);
  }
})

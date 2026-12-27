import test from "node:test";
import assert from "node:assert/strict";
import {drudeSlab} from "../examples/drude-slab.mjs";

test("Negative-index slab recovers the passive branch without supplying an index hint",t=>{
  let last=Infinity;
  for (const refine of [1,2]) {
    const {run,fits}=drudeSlab(refine);
    let worst=0;
    for (const [j,{frequency,R,T,A,asymmetry}] of run.samples.entries()) {
      const f=frequency/5e9;
      // Matched εᵣ=μᵣ, n=1−2/(f²−i0.08 f), t=exp(−ik₀nd).
      const re=1-2/(f*f+.08**2), im=-.16/(f*(f*f+.08**2));
      const exactT=Math.exp(4*Math.PI*frequency*im*.01/299792458);
      const fit=fits[j];
      assert.ok(fit.ok,fit.error);
      assert.ok(fit.passive && fit.index[0]<0 && fit.index[1]<0);
      worst=Math.max(worst,Math.hypot(fit.index[0]-re,fit.index[1]-im));
      assert.ok(asymmetry<1e-9 && R<4e-7 && A>0 && Math.abs(T-exactT)<.00031/refine**2);
    }
    t.diagnostic("Worst complex index error at "+(.5/refine)+" mm = "+worst);
    assert.ok(worst<.00076/refine**2 && worst<last/3.9);
    last=worst;
  }
});

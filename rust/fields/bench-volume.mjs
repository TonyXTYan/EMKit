// Measure complete calls including validation and transfer. No browser required.
import {readFileSync} from "node:fs";
import {createKernels} from "../../js/kernels.js";
import {evolve} from "../../js/volumeKernels.js";
const kernels=createKernels(readFileSync(new URL("../../js/fields-simd.wasm",import.meta.url)));
const shape=[48,32,24], n=shape.reduce((a,b)=>a*b);
const initialE=Float64Array.from({length:n*3},(_,i)=>Math.cos(.05*i));
const volume={shape,initialE,spacing:.001,courant:.46};
const steps=48;
let reference;
for (const engine of [undefined,kernels]) {
  const times=[];
  let result;
  for (let i=0;i<9;i++) {
    const start=performance.now();
    result=await evolve(volume,{steps,kernels:engine});
    if (i>1) times.push(performance.now()-start);
  }
  reference??=result;
  let worst=0;
  for (const k of ["e","h"]) for (let i=0;i<3*n;i++)
    worst=Math.max(worst,Math.abs(reference[k][i]-result[k][i]));
  if (!(worst<2e-12)) throw Error("Mismatched fields");
  const median=times.sort((a,b)=>a-b)[3];
  console.log({backend:result.backend,medianMs:median,millionCellsPerSecond:n*steps/(1000*median),worst});
}

// Matched 10 mm slab in vacuum. A plane wave at normal incidence excites
// only tangential E and H. One transverse period of one cell suffices.
import {runCell,retrieve} from "@tonyxtyan/emkit/ports";

export function drudeSlab(refine) {
  const nz=100*refine, start=40*refine, end=60*refine;
  const bulk=new Uint8Array(3*nz), inside=bulk.slice(), seam=bulk.slice();
  for (let j=0;j<3;j++) {
    const p=j*nz;
    // H is sampled half a cell further along z. Tangential E lies on
    // the interfaces and its dual volume is half in each medium.
    bulk.fill(1,p+start,p+end);
    inside.fill(1,p+start+1,p+end);
    seam[p+start]=seam[p+end]=1;
  }
  const w=2*Math.PI*5e9;
  const pole={omega0:0,gamma:.08*w,strength:2*w*w};
  const volume={shape:[1,1,nz],spacing:.0005/refine,courant:.45,pml:12*refine,
    electric:[{...pole,mask:inside},{...pole,mask:seam,strength:w*w}],
    magnetic:[{...pole,mask:bulk}]};
  const run=runCell({volume,faces:[start,end],steps:4300*refine,frequencies:[4e9,5e9,6e9],both:true});
  return {run,fits:retrieve(run,{branch:0})};
}

import {drudeSlab} from "./drude-slab.mjs";
import {unitCells,ports} from "@tonyxtyan/emkit";

console.log("Matched dispersive slab, exp(+iωt), principal phase branch");
for (const refine of [1,2]) {
  const {run,fits}=drudeSlab(refine);
  console.table(run.samples.map(({frequency,R,T,A},i)=>{
    if (!fits[i].ok) throw Error(fits[i].error);
    const [re,im]=fits[i].index;
    return {mmPerCell:.5/refine,GHz:frequency/1e9,R,T,A,re,im};
  }));
}

// Four slower runs, using material geometry rather than a fitted law.
// The model has no Ohmic loss. Leave the measured power residual signed.
if (process.argv.includes("--cells")) {
  const cell={shape:[16,16,56],spacing:2e-4,courant:.52};
  const wire=unitCells.wire({...cell,radius:4e-4});
  const ring=unitCells.splitRing({...cell,outerRadius:1.2e-3,width:4e-4,thickness:4e-4,gap:4e-4});
  const net=unitCells.fishnet({...cell,aperture:[2e-3,1.2e-3],thickness:4e-4,separation:4e-4,eps:2.25});
  for (const [name,structure,polarisation] of [
    ["wire",wire,"x"],["wire",wire,"y"],["split ring",ring,"x"],["fishnet",net,"x"]
  ]) {
    const faces=name==="fishnet"?structure.faces.map(z=>z-.5):structure.faces;
    const run=ports.runCell({volume:{...structure,courant:cell.courant},faces,polarisation,
      frequencies:[20e9,30e9,40e9],steps:4000,both:true});
    console.log(name,"E along "+polarisation);
    console.table(run.samples.map(({frequency,R,T,A,asymmetry,reciprocity})=>
      ({GHz:frequency/1e9,R,T,residual:A,asymmetry,reciprocity})));
    if (name==="split ring") console.log("Symmetric slab check",ports.retrieve(run)[0]);
  }
}

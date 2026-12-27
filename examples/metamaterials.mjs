// Run from the repository root. All frequencies in Hz and lengths in m.
// The examples take an optional kernels.createKernels(...) instance.
import {fileURLToPath} from "node:url";
import {
  effective,materials,multilayer,tensors,transformation,photonic,sheets,rcwa,modulation,waves
} from "@tonyxtyan/emkit";

const tau=2*Math.PI,c=299792458;

// Use a magnetic ring with its normal parallel to H. The independent
// Drude electric response is prescribed, not inferred from the ring.
export function negativeBand(fast={}) {
  const ring=effective.splitRing({radius:1e-3,wireRadius:8e-5,gap:1e-5,
    pitch:2.5e-3,capacitance:4e-12,resistance:.5});
  const electric={epsilonInf:1,oscillators:[
    {omega0:0,gamma:tau*20e6,strength:(tau*2.3e9)**2}
  ]};
  const fs=Float64Array.from({length:101},(_,j)=>ring.resonance*(1.01+.001*j));
  const permeability=ring.sweep(fs,fast.ringBatch);
  const thickness=.01;
  return Array.from(fs,(frequency,j)=>{
    const eps=materials.permittivity(electric,tau*frequency);
    const mu=[permeability[2*j],permeability[2*j+1]];
    const m=multilayer.multilayer({frequency,layers:[{eps,mu,thickness}]});
    const fit=effective.retrieve({...m,frequency,thickness,branch:0});
    const mode=tensors.mode({eps,mu});
    const error=Math.max(...[[eps,fit.eps],[mu,fit.mu],[mode.q,fit.index]]
      .map(([a,b])=>waves.abs(waves.sub(a,b))));
    return {frequency,eps,mu,index:fit.index,normalFlux:mode.normal,
      R:m.R,T:m.T,A:m.A,error};
  });
}

// A physical length sL represents virtual length L. Both constitutive
// tensors must be transformed in the same way for this phase test.
export function compressedSpace(stretch,angle,polarisation,fast={}) {
  const J=Float64Array.of(1,0,0,0,1,0,0,0,stretch);
  const T=Float64Array.of(1,0,0,0,1,0,0,0,1);
  const push=fast.pushForward??transformation.pushForward;
  const tensor=push(J,T),principal={perp:tensor[0],parallel:tensor[8]};
  const length=.037,frequency=10e9;
  const s=tensors.slab({angle,frequency,thickness:stretch*length,polarisation,
    eps:principal,mu:principal});
  const reference=waves.cis(-tau*frequency/c*length*Math.cos(angle));
  return {stretch,angle,polarisation,reflection:waves.abs(s.r),
    transmissionError:waves.abs(waves.sub(s.t,reference))};
}

export function pattern(period,polarisation,fast={}) {
  const frequency=c,thickness=.24,angle=.27;
  const eps=tensors.laminate(4,1,.4);
  const limit=tensors.slab({frequency,thickness,angle,polarisation,eps,tilt:Math.PI/2});
  const result=rcwa.grating({frequency,angle,polarisation,period,order:9,
    layers:[{epsilon:4,fill:.4,thickness}],...fast});
  return {period,polarisation,reflectance:result.R,homogenised:limit.R,
    diffracted:result.orders.reduce((a,o)=>a+(o.m===0?0:o.R+o.T),0)};
}

export function biasedChain(fast={}) {
  const params={frequency:1e9,resonance:1e9,external:1e6,modulation:2e6,depth:1e6,
    delay:1.25e-7,phases:[0,Math.PI/2],orders:12,...fast};
  return [false,true].map(reverse=>{
    const {carrier,converted,work,residual}=modulation.modulatedChain({...params,reverse});
    return {reverse,carrier,converted,work,residual};
  });
}

if (process.argv[1]===fileURLToPath(import.meta.url)) {
  const band=negativeBand();
  console.log("Loaded rings and a prescribed electric plasma at 1.05 times resonance",band[40]);
  console.log("Largest parameter error in the 101-point retrieval",Math.max(...band.map(x=>x.error)));
  console.table(["TE","TM"].flatMap(pol=>[1.5,.25,.0625,.015625].map(p=>pattern(p,pol))));
  console.table(["TE","TM"].map(pol=>compressedSpace(.2,.6,pol)));
  const response=sheets.huygens({phaseX:Math.PI/2,phaseY:-Math.PI/2,angle:Math.PI/4});
  console.log("Huygens plate output for x input",sheets.scatter({response}).transmitted);
  const crystal=photonic.bands({period:500e-9,cell:{background:1,epsilon:12,radius:.2},
    order:4,count:4,polarisation:"TM",path:photonic.squarePath(4)});
  console.log("First sampled TM gap along Γ–X–M–Γ in fa/c",crystal.gaps[0]);
  console.table(biasedChain());
}

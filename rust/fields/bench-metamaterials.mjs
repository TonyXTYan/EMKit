// Public calls including the remaining JS work and Wasm exchange.
import {readFileSync} from "node:fs";
import {kernels,effective,transformation,photonic,rcwa,modulation,scattering,sheets} from "@tonyxtyan/emkit";
import {compare} from "./timing.mjs";

const fast=kernels.createKernels(readFileSync(new URL("../../js/fields-simd.wasm",import.meta.url)));
const {eigen,solveComplex:solve}=fast;
const ring=effective.splitRing({radius:1e-3,wireRadius:8e-5,gap:1e-5,pitch:2.5e-3,
  capacitance:4e-12,resistance:.5});
const freq=Float64Array.from({length:8193},(_,i)=>ring.resonance*(.8+i/20480));
compare("Ring · 8193 frequencies",()=>ring.sweep(freq),()=>ring.sweep(freq,fast.ringBatch),1e-12);

const J=Float64Array.from({length:2049*9},(_,i)=>+(i%9%4===0)+.1*Math.sin(i));
const T=J.map((x,i)=>x+.07*Math.cos(i));
compare("Transform · 2049 tensors",()=>transformation.pushForward(J,T),()=>fast.pushForward(J,T),1e-12);

const nr=97;
const matrix=Float64Array.from({length:2*nr*nr},(_,j)=>
  (j%(2*nr+2)===0?nr:0)+Math.sin(.235*j));
const rhs=Float64Array.from({length:2*nr*8},(_,i)=>Math.cos(.127*i));
compare("Scattering · 97 rows, 8 columns",()=>scattering.solveComplex(matrix,rhs),()=>solve(matrix,rhs),1e-12);

const sample={period:500e-9,cell:{background:1,epsilon:12,radius:.2},
  order:4,polarisation:"TM",count:6,k:[.33,.28]};
const crystal=backend=>photonic.modes({...sample,eigen:backend}).modes.map(m=>m.normalised);
compare("Crystal · 81 plane waves",()=>crystal(),()=>crystal(eigen),1e-12);

const layers=[{epsilon:4,fill:.4,thickness:.31},{epsilon:2.3,fill:.6,shift:.25,thickness:.13}];
const diffraction=backend=>rcwa.grating({frequency:299792458,period:1.26,angle:.12,
  layers,polarisation:"TM",order:20,...backend}).orders.flatMap(o=>[...o.r,...o.t]);
compare("Grating · 41 orders, 2 layers",()=>diffraction(),()=>diffraction({eigen,solve}),1e-11);

const response=sheets.huygens({phaseX:.5,phaseY:-1,angle:.37});
const sheet=backend=>sheets.scatter({response,u:.3,...backend}).scattering.flat(2);
compare("Sheet · 4 ports",()=>sheet(),()=>sheet({eigen,solve}),1e-12);

const chain=backend=>modulation.modulatedChain({frequency:1e9,resonance:1e9,modulation:2e6,
  external:1e6,depth:1e6,phases:[0,Math.PI/2,Math.PI,3*Math.PI/2],delay:1.25e-7,orders:32,...backend})
  .orders.flatMap(o=>o.amplitude);
compare("Modulation · 65 lines, 4 sites",()=>chain(),()=>chain(fast),1e-12);

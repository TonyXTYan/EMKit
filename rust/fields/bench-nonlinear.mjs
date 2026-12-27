// Run node rust/fields/bench-nonlinear.mjs inside this package. Time
// complete public solves after creating the physical inputs and Wasm module.
import {readFileSync} from "node:fs";
import {threeWave,kerr,nlse,resonator,nonlinearMaxwell,hysteresis,kernels} from "@tonyxtyan/emkit";
import {compare} from "./timing.mjs";

const k=kernels.createKernels(readFileSync(new URL("../../js/fields-simd.wasm",import.meta.url)));
const vec=(n,f)=>Float64Array.from({length:n},(_,i)=>f(i));
const initial=(n)=>vec(n,i=>.4*Math.sin(.11*i+.2));
const rows=257;
const chi2={input:initial(6*rows),frequencies:[9e13,11e13,2e14],
  length:.75,coupling:1,mismatch:2,steps:64};
compare("Three waves · 257 rows × 64 steps",
  ()=>threeWave.threeWave(chi2).output,
  ()=>threeWave.threeWave({...chi2,mix:k.mix3}).output,1e-12);

const chi3={input:initial(8*rows),frequencies:[1.8e14,2.2e14,1.6e14,2.4e14],
  length:.5,gamma:.75,mismatch:2,steps:64};
compare("Four waves · 257 rows × 64 steps",
  ()=>kerr.fourWave(chi3).output,
  ()=>kerr.fourWave({...chi3,mix:k.mix4}).output,1e-12);

const dt=2e-15, beta2=-20e-27, gamma=.1, samples=1024;
const pulse=nlse.soliton({samples,dt,width:40e-15,beta2,gamma,order:3.5});
const fibre={dt,gamma,length:.006,steps:64,beta:[beta2,.08e-39]};
const shock={...fibre,raman:{fraction:.18},shockTime:800e-9/(2*Math.PI*299792458)};
for (const [name,p] of [["Kerr fibre",fibre],["Raman and shock",shock]]) {
  compare(name+" · 1024 samples × 64 steps",
    ()=>nlse.propagate(pulse,p).spectrum.power,
    ()=>nlse.propagate(pulse,{...p,...k}).spectrum.power,1e-9);
}

const seed=vec(samples,i=>.01*Math.cos(4*Math.PI*i/samples));
const ring={re:seed.map(x=>Math.SQRT2+x),im:seed};
const drive={duration:.5,steps:128,detuning:2,drive:Math.SQRT2,dispersion:1};
compare("Kerr resonator · 1024 samples × 128 steps",
  ()=>resonator.evolve(ring,drive).spectrum.power,
  ()=>resonator.evolve(ring,{...drive,...k}).spectrum.power,1e-11);

const cells=2049;
const cavity={cells,dz:1e-4,courant:.5,boundary:"pec",
  background:{eps:1.5,chi3:2e-12,beta:1e-12},
  initialE:vec(cells,i=>i===cells-1?0:2e5*Math.sin(8*Math.PI*i/(cells-1)))};
function maxwell(invertD) {
  const grid=nonlinearMaxwell.createNonlinearMaxwell({...cavity,invertD});
  for (let j=0;j<64;j++) grid.step();
  return grid.e;
}
compare("Saturating Maxwell · 2049 nodes × 64 steps",()=>maxwell(),()=>maxwell(k.invertD),1e-7);

const relays=hysteresis.gaussianRelays({ms:1e5,coercivity:60,coercivitySpread:10,biasSpread:5,samples:31});
const fields=vec(1025,i=>180*Math.cos(i*Math.PI/512));
function sweep(relaySweep) {
  return hysteresis.createHysteresis({relays,relaySweep}).trace(fields).M;
}
compare("Magnetism · 961 relays × 1025 samples",()=>sweep(),()=>sweep(k.relaySweep),1e-8);

// Recover two voltage-per-length traces in a PEC cavity. A small
// dielectric insert generates synthetic data with a known fill budget.
import {design} from "@tonyxtyan/emkit/inverse";

const volume={shape:[9,8,14],spacing:1e-3,courant:.5};
const site=(x,y,z)=>x+9*(y+8*z);
const cells=[], hidden=[];
for (let z=5;z<8;z++) for (let y=2;y<=6;y++) for (let x=2;x<=6;x++) {
  cells.push(site(x,y,z));
  hidden.push(x<=3 && y>=3 ? 1:0);
}
const steps=90, time=Array.from({length:steps},(_,t)=>t);
const sources=[{edge:site(4,4,2),values:time.map(t=>{
  const q=(t-10)/3;
  return -q*Math.exp(-q*q/2);
})}];
const probes=[site(2,4,10),site(6,4,10)];
function problem(targets) {
  return design({volume,steps,cells,sources,range:[1,4],filter:.4,
    receivers:probes.map((edge,i)=>({edge,target:targets?.[i]??time.map(()=>0),
      weights:time.map(t=>t>=20?1:0)}))});
}
const targets=problem().evaluate(hidden,{gradient:false}).traces;
const fit=problem(targets);
const initial=cells.map(()=>.32);
const {history,density}=fit.optimise(initial,{iterations:12,fill:.32,move:.18});
console.table(history);
console.log("Middle layer, filtered relative permittivity");
const eps=fit.material(density);
for (let y=2;y<=6;y++) console.log([2,3,4,5,6].map(x=>eps[site(x,y,6)].toFixed(2)).join(" "));
if (history.at(-1).loss>=history[0].loss) throw Error("Failed to reduce the trace error");

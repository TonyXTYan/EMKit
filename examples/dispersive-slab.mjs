// Compare the same Lorentz slab in the time and frequency domains.
// Positive-time phasors. The air reference removes the source spectrum.
import { fileURLToPath } from "node:url";
import { fdtd, multilayer, waves } from "@tonyxtyan/emkit";

const frequency = 1e9, omega = 2*Math.PI*frequency, wavelength = 299792458/frequency;
const material = {epsilonInf:1.5, oscillators:[
  {omega0:2*omega, gamma:.5*omega, strength:(1.5*omega)**2}
]};
const thickness = wavelength/4;
const theory = multilayer.multilayer({frequency,layers:[{eps:material,thickness}]});
const {cis,div,mul,sub,abs} = waves;

export function compareSlab(n, yee) {
  if (!Number.isSafeInteger(n) || n < 24 || n%4) throw new RangeError("Use a multiple of four, at least 24");
  const dz = wavelength/n, courant = .75, start = 3*n;
  const upstream = 2*n, downstream = 4*n;
  const options = {cells:5*n+1, dz, courant, source:n, boundary:"mur", yee};

  function measure(layers) {
    const g = fdtd.createFDTD({...options,layers});
    const up = [0,0], down = [0,0];
    for (let i=0; i<32*n/courant; i++) {
      const u = i*g.dt*frequency-5;
      const phase = 2*Math.PI*u;
      g.step(Math.exp(-(u*u))*Math.cos(phase));
      const weight = cis(-phase);
      for (let j=0;j<2;j++) {
        up[j] += weight[j]*g.e[upstream];
        down[j] += weight[j]*g.e[downstream];
      }
    }
    const {residual,work} = g.balance();
    return {up,down,balanceError:Math.abs(residual/work)};
  }
  const air = measure([]);
  const slab = measure([{start,end:start+n/4,material}]);
  // E samples are cell centres for assigning material. The first interface
  // lies half a cell before start. Remove the round trip in air from r and
  // restore the air phase divided out of t over the thickness of the slab.
  const k = 2*Math.PI/wavelength;
  const r = mul(div(sub(slab.up,air.up),air.up),cis(2*k*(start-.5-upstream)*dz));
  const t = mul(div(slab.down,air.down),cis(-k*thickness));
  return {cellsPerWavelength:n, r, t, rError:abs(sub(r,theory.reflection)),
    tError:abs(sub(t,theory.transmission)), balanceError:Math.max(slab.balanceError,air.balanceError)};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log("1 GHz, normal incidence, quarter free-space wavelength of Lorentz material");
  console.log("Continuum r and t",theory.reflection,theory.transmission);
  console.table([24,48,96,192].map(n => compareSlab(n)));
}

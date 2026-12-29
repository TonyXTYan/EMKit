// Independent single-mode laser feeding a passive filter and a Michelson.
import {cavity,laser,interferometer} from "@tonyxtyan/emkit";

const wavelength = 1064e-9;
const filter = cavity.fabryPerot({length:200000*wavelength/2,frequency:299792458/wavelength,
  R1:.995,R2:.99,detuning:1e6});
const source = laser.evolve({pump:2,atom:1e-6,light:1e-7,end:20e-6,points:201});
const wattsPerUnit = .01; // assumed calibration
const power = wattsPerUnit*source.at(-1).photons[0]*filter.transmission;
console.log("Filter linewidth (Hz)",filter.linewidth,"transmitted power (W)",power);
console.table([-10,0,10].map(nm=>{
  const result = interferometer.measure({kind:"michelson",power,wavelength,
    displacement:nm*1e-9,bias:Math.PI/2});
  return {nm,plusW:result.plus,minusW:result.minus,differenceW:result.difference};
}));

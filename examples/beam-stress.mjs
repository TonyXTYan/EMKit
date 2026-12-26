// An ideal BBO quarter-wave plate followed by a horizontal analyser.
// Propagation is along +z. Ignore interface reflections and absorption.
import assert from "node:assert/strict";
import { crystals, polarisation as P, maxwell } from "@tonyxtyan/emkit";

const wavelength = 1.064; // vacuum µm
const ordinary = crystals.index("bbo", "o", wavelength);
const extraordinary = crystals.index("bbo", "e", wavelength);
// Optic axis along x, so the extraordinary wave is faster.
const thickness = wavelength / (4 * (ordinary - extraordinary));
const delay = 360 * thickness * (ordinary - extraordinary) / wavelength;
const input = P.field(P.light("linear", 45));
const circular = P.through(input, { angle: 0, delay });
const output = P.through(circular, { angle: 0 });

// Vacuum on either side of the optics, in Gaussian units with c = 1.
// E = Re(J exp(−iωt)) at z = 0, B = ẑ × E and flux T^0z = −T_0z.
// Averaging a quadratic over one cycle needs just two samples 90° apart.
const eta = [[-1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
function meanFlux(jones) {
  function flux(x, y) {
    const field = [[0, -x, -y, 0], [x, 0, 0, -x], [y, 0, 0, -y], [0, x, y, 0]];
    const { stress } = maxwell.maxwellStress(field, eta, eta);
    return -stress[0][3];
  }
  const [[a, b], [c, d]] = jones;
  return (flux(a, c) + flux(b, d)) / 2;
}

const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-13, `${x} differs from ${y}`);
close(P.stokes(circular)[3], 1);
for (const beam of [input, circular, output]) {
  close(8 * Math.PI * meanFlux(beam), P.stokes(beam)[0]);
}
const fraction = meanFlux(output) / meanFlux(input);
close(fraction, 0.5);

console.log(`BBO thickness at ${wavelength} µm: ${thickness.toFixed(6)} µm`);
console.log(`After the plate: S₃/S₀ = ${(P.stokes(circular)[3] / P.stokes(circular)[0]).toFixed(6)}`);
console.log(`After the analyser: ${(100 * fraction).toFixed(2)}% of incident energy flux`);

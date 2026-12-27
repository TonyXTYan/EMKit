// Run with node examples/gauss-box.mjs. Lengths in metres, charges in C.
import assert from "node:assert/strict";
import {flux as F} from "@tonyxtyan/emkit";

const box = {min:[-1,-1,-1], max:[1,1,1]};
const charges = [
  {position:[.08,.25,-.1], charge:2e-9},
  {position:[3,-1,0], charge:-1e-9}
];

const exact = F.pointChargeFlux(box, charges);
const field = F.coulombField(charges);
const estimates = [4,8,16,32,64,128].map(panels => {
  const {flux,faces} = F.surfaceFlux(box, field, {panels});
  const errors = Object.keys(faces).map(name => Math.abs(faces[name]-exact.faces[name]));
  return {panels, "net flux (V m)":flux, "maximum face error (V m)":Math.max(...errors)};
});

console.log("Signed face fluxes (V m)", exact.faces);
console.table(estimates);
console.log("Enclosed charge (C)", exact.enclosedCharge);
console.log("Charge from flux (C)", exact.fluxCharge);
assert.equal(exact.enclosedCharge, charges[0].charge);
assert.ok(exact.scaledResidual < 2e-15);
assert.ok(estimates.at(-1)["maximum face error (V m)"] < 1e-8);

// A quadrature grid can miss the entire near-field peak just inside a face.
const close = [{position:[1-1e-8,0,0], charge:F.epsilon0}];
const sampled = F.surfaceFlux(box, F.coulombField(close), {panels:8});
const analytic = F.pointChargeFlux(box, close);
console.log("Near-face flux (V m)", {sampled:sampled.faces.xMax, analytic:analytic.faces.xMax});

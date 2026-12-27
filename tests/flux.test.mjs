import test from "node:test";
import assert from "node:assert/strict";
import {flux} from "@tonyxtyan/emkit";
import * as F from "@tonyxtyan/emkit/flux";

const cube = {min:[-1,-1,-1], max:[1,1,1]};
const rect = {min:[-3,2,7], max:[1,4,13]};
const zero = [0,0,0], eps = F.epsilon0;
const faceValues = answer => Object.values(answer.faces);
const differs = (a, b) => Math.max(...a.map((x,i) => Math.abs(x-b[i])));
const point = (position, charge = eps) => ({position, charge});

test("Box flux · public API, outward signs and a zero divergence magnetic field", () => {
  assert.equal(F, flux);
  const uniform = F.surfaceFlux(rect, () => [1,-2,3]);
  assert.deepEqual(uniform, {
    faces:{xMin:-12, xMax:12, yMin:48, yMax:-48, zMin:-24, zMax:24}, flux:0
  });
  const b = F.surfaceFlux(cube, (x,y,z) => [x + y*z, y + z*x, -2*z + x*y]);
  assert.deepEqual(faceValues(b), [4,4,4,4,-8,-8]);
  assert.equal(b.flux, 0);
  const empty = F.gaussLaw(cube, () => zero, () => 0);
  assert.equal(empty.scaledResidual, 0);
  assert.equal(empty.residual, 0);
  assert.equal(F.gaussLaw(cube, () => zero, () => 2).residual, -16);
});

test("Box flux · compare a translated affine field with independent face values", t => {
  // Centre (−1,3,10), side lengths 4,2,6. Cross terms integrate out per face.
  const exact = F.affineFlux(rect, [5,-2,4], [[2,7,-3],[4,-1,2],[3,-2,3]]);
  const electric = (x,y,z) => [2*x+7*y-3*z+16, 4*x-y+2*z-15, 3*x-2*y+3*z-17];
  assert.deepEqual(faceValues(exact), [-12,108,24,-72,40,104]);
  assert.equal(exact.flux, 192);
  assert.equal(exact.enclosedCharge, eps*192);
  let worst = 0;
  for (const panels of [1, 3, 7]) {
    const numeric = F.gaussLaw(rect, electric, () => 4*eps, {panels});
    worst = Math.max(worst, differs(faceValues(numeric), faceValues(exact)),
      Math.abs(numeric.flux-192), Math.abs(numeric.residual)/eps);
  }
  t.diagnostic("Worst affine difference in V m " + worst);
  assert.ok(worst < 2e-13);
});

test("Box flux · all 64 tensor monomials up to cubic order in each variable", t => {
  const integral = (lo,hi,p) => (hi**(p+1)-lo**(p+1))/(p+1);
  let worst = 0;
  for (let a=0; a<=3; ++a) for (let b=0; b<=3; ++b) for (let c=0; c<=3; ++c) {
    const f = (x,y,z) => x**a*y**b*z**c;
    const exact = integral(-3,1,a)*integral(2,4,b)*integral(7,13,c);
    const surface = F.surfaceFlux(rect, (x,y,z) => [f(x,y,z),0,0]);
    const face = (-3)**a*integral(2,4,b)*integral(7,13,c);
    worst = Math.max(worst, Math.abs(F.volumeIntegral(rect,f)/exact-1),
      Math.abs(surface.faces.xMin/face+1));
  }
  t.diagnostic("Largest relative error " + worst);
  assert.ok(worst < 5e-15);
});

test("Box flux · smooth exponential converges separately on boundary and volume", t => {
  // Both integrals (charge divided by ε₀) equal (e − 1/e)³.
  const f = (x,y,z) => Math.exp(x+y+z);
  const reference = (2*Math.sinh(1))**3;
  let prevFace = Infinity, prevVolume = Infinity;
  for (const panels of [1,2,4,8,16,32]) {
    const r = F.gaussLaw(cube, (...p) => [f(...p),0,0], (...p) => eps*f(...p), {panels});
    const face = Math.abs(r.flux - reference);
    const volume = Math.abs(r.enclosedCharge/eps - reference);
    assert.ok(14*face < prevFace && 14*volume < prevVolume);
    prevFace = face;
    prevVolume = volume;
  }
  t.diagnostic("Absolute errors in V m after 32 panels " + [prevFace,prevVolume]);
  assert.ok(prevFace < 1e-7 && prevVolume < 1.5e-7);
});

test("Box flux · superposition, field signs and compensated cancellation", () => {
  const strength = 4*Math.PI*eps;
  const charge = point([0,0,0],strength);
  const electric = F.coulombField([charge]);
  assert.deepEqual(electric(0,-2,0),[0,-.25,0]);
  assert.throws(() => electric(0,0,0), /undefined/);
  const plus = F.pointChargeFlux(cube,[charge]);
  assert.ok(faceValues(plus).every(x => Math.abs(x-2*Math.PI/3) < 2e-15));
  const minus = point(zero,-strength);
  const balanced = F.pointChargeFlux(cube,[charge,minus]);
  assert.deepEqual(faceValues(balanced), Array(6).fill(0));
  const tiny = point(zero,strength*1e-20);
  const mixed = F.pointChargeFlux(cube,[charge,tiny,minus]);
  assert.deepEqual(mixed,F.pointChargeFlux(cube,[tiny]));
  assert.equal(mixed.enclosedCharge,tiny.charge);
  assert.deepEqual(F.pointChargeFlux(cube,[point([1,1,1],0)]),F.pointChargeFlux(cube,[]));
});

test("Box flux · compare solid angles and integrated Coulomb fields on all six faces", t => {
  const charges = [point([.08,.25,-.1],2e-9),point([3,-1,0],-1e-9)];
  const exact = F.pointChargeFlux(cube,charges);
  const electric = F.coulombField(charges);
  assert.equal(exact.enclosedCharge,2e-9);
  assert.ok(exact.scaledResidual < 2e-15);
  let worst = Infinity;
  for (const panels of [8,16,32,64,128]) {
    const sampled = F.surfaceFlux(cube,electric,{panels});
    const err = differs(faceValues(sampled),faceValues(exact));
    assert.ok(err*12 < worst);
    worst = err;
  }
  t.diagnostic("Largest absolute face error in V m at 128 panels " + worst);
  assert.ok(worst < 1e-8);
});

test("Box flux · near-surface classification uses no tolerance band", t => {
  let worst = 0;
  for (let axis=0; axis<3; axis++) for (const sign of [-1,1]) {
    for (const d of [-1e6, -1, -.001, -Number.EPSILON, Number.EPSILON, .001, 1]) {
      const p = [.2,.1,-.35];
      p[axis] = sign*(1-d);
      const r = F.pointChargeFlux(cube,[point(p)]);
      assert.equal(r.enclosedCharge, d>0 ? eps : 0);
      assert.equal(Math.sign(faceValues(r)[2*axis + (sign>0 ? 1 : 0)]), Math.sign(d));
      worst = Math.max(worst,r.scaledResidual);
    }
  }
  assert.ok(worst < 2e-15);
  t.diagnostic("Largest scaled residual across 42 source positions " + worst);
  for (const p of [[1,0,0],[-1,1,0],[1,-1,1]])
    assert.throws(() => F.pointChargeFlux(cube,[point(p)]),/boundary/);
  const coplanar = F.pointChargeFlux(cube,[point([1,2,0])]);
  assert.equal(coplanar.faces.xMax,0);
  assert.ok(coplanar.scaledResidual < 2e-15);
  // A fixed smooth-field rule can miss an arbitrarily narrow peak.
  const close = [point([1-1e-8,0,0])];
  const sampled = F.surfaceFlux(cube,F.coulombField(close),{panels:8});
  assert.ok(Math.abs(F.pointChargeFlux(cube,close).faces.xMax-.5) < 1e-8);
  assert.ok(sampled.faces.xMax < 1e-5);
});

test("Box flux · invalid or unresolved data cannot masquerade as zero flux", () => {
  for (const panels of [0, .5, 129, Infinity])
    assert.throws(() => F.surfaceFlux(cube, () => zero, {panels}),RangeError);
  assert.throws(() => F.surfaceFlux({min:zero,max:[1,0,1]},()=>zero),RangeError);
  assert.throws(() => F.surfaceFlux({min:[1,0,0],max:[1+Number.EPSILON,1,1]},()=>zero),/Unresolved/);
  assert.throws(() => F.surfaceFlux(cube, () => [0,0,NaN]),TypeError);
  assert.throws(() => F.volumeIntegral(rect, () => Infinity),TypeError);
  assert.throws(() => F.affineFlux(rect, zero, [zero,zero,[1]]),TypeError);
  assert.throws(() => F.pointChargeFlux(cube,[point([1,NaN,0])]),TypeError);
  assert.throws(() => F.coulombField([point(zero,Infinity)]),TypeError);
});

test("Box flux · preserve area when the source is many box widths away", t => {
  // Each 2 cm side is smaller than one ulp at the projected source.
  // The variation of the field over a face is O(10⁻¹⁶) of the centre field.
  const box = {min:[-.01,-.01,-.01],max:[.01,.01,.01]};
  const charges = [point([1e15,5e14,-3e14],1)];
  const expected = F.coulombField(charges)(0,0,0).flatMap(x => [-.0004*x,.0004*x]);
  const r = F.pointChargeFlux(box,charges);
  const error = Math.max(...faceValues(r).map((v,i) => Math.abs(v/expected[i]-1)));
  t.diagnostic("Largest relative distant face error " + error);
  assert.ok(error < 2e-15);
  assert.equal(r.enclosedCharge,0);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {kernels, magnetostatics, materials, modes, multilayer, relativity} from "@tonyxtyan/emkit";
import {compareSlab} from "../examples/dispersive-slab.mjs";

const bytes = readFileSync(new URL(import.meta.resolve("@tonyxtyan/emkit/fields-simd.wasm")));
const module = new WebAssembly.Module(bytes);
const k = kernels.createKernels(module);
const c = 299792458, mu0 = 1/(8.8541878128e-12*c**2);
const square = [[-1,-1,0],[1,-1,0],[1,1,0],[-1,1,0]];
const drude = {epsilonInf:2,oscillators:[{omega0:0,gamma:1,strength:5}]};
const list = (n,f) => Array.from({length:n},(_,i) => f(i));

function compare(actual,expected,atol) {
  assert.ok(actual instanceof Float64Array);
  assert.equal(actual.length,expected.length);
  let worst = 0;
  for (let i=0;i<actual.length;i++) {
    const delta = Math.abs(actual[i]-expected[i]);
    assert.ok(delta <= atol, "element "+i+" differs by "+delta+" (limit "+atol+")");
    worst = Math.max(worst,delta);
  }
  return worst;
}

test("SIMD module needs no imports and returns owned outputs across buffer growth", () => {
  assert.deepEqual(WebAssembly.Module.imports(module),[]);
  const another = kernels.createKernels(bytes);
  const saved = k.sweepPermittivity(drude,[2]);
  const big = k.sweepPermittivity(drude,new Float64Array(20001).fill(2));
  compare(big.subarray(-2),[1,-.5],1e-15);
  compare(k.sweepPermittivity(drude,[]),[],0);
  compare(k.loopField(square,1,[]),[],0);
  compare(k.boostFields([],[0,0,0]),[],0);
  compare(k.sturmCount([1],[],[]),[],0);
  compare(another.sweepPermittivity(drude,[2]),saved,0);
  compare(saved,[1,-.5],1e-15);
});

test("Square-loop axis, general off-axis probes and transverse boost", t => {
  let worst = 0;
  for (const count of [1,2,3,16,33]) {
    const points = list(count,i => [0,0,i/4]);
    const expected = points.flatMap(([,,z]) => [0,0,2*mu0/(Math.PI*(1+z*z)*Math.sqrt(2+z*z))]);
    compare(k.loopField(square,1,points.flat()),expected,1e-20);
    const probes = list(count,i => [Math.cos(i),Math.sin(i),.13+i/100]);
    const ref = probes.flatMap(p => magnetostatics.loopField(square,-2,p));
    worst = Math.max(worst,compare(k.loopField([...square,square[0]],-2,probes.flat()),ref,1e-18));

    const fields = list(count,i => [i/13,-1,3,Math.sin(i)/c,.7/c,1/c]);
    const v = [.6*c,-.4*c,.2*c];
    const boosted = fields.flatMap(row => {
      const {E,B} = relativity.boostFields(row.slice(0,3),row.slice(3),v);
      return [...E,...B];
    });
    const scaled = (x,i) => i%6<3 ? x : x*c;
    compare(k.boostFields(fields.flat(),v).map(scaled),boosted.map(scaled),2e-14);
  }
  t.diagnostic("Worst off-axis field difference "+worst+" T");
  compare(k.boostFields([0,4,0,0,0,0],[.6*c,0,0]),[0,5,0,0,0,-3/c],1e-15);
});

const pack = rows => rows[0].blocks.flatMap((_,i) => rows.flatMap(s => s.blocks[i].flat()));
test("Dispersive TE and TM scattering and Bloch trace across a stop band", t => {
  const f = 1e9, w = 2*Math.PI*f;
  const eps = {epsilonInf:1.6,oscillators:[
    {omega0:0,gamma:.31*w,strength:.3*w*w},{omega0:w,gamma:.12*w,strength:.6*w*w}
  ]};
  const freq = list(37,i => f*(.55+.025*i));
  const angular = freq.map(x => 2*Math.PI*x);
  compare(k.sweepPermittivity(eps,angular),materials.sweepPermittivity(eps,angular),2e-13);
  const layers = [{eps:1,thickness:c/(4*f)},{eps:4,thickness:c/(8*f)}];
  const cell = freq.map(frequency => modes.photonicBand({layers,frequency}));
  const traces = k.blochDiscriminant(pack(cell),cell.length);
  compare(traces,cell.map(row => row.discriminant),1e-13);
  assert.ok(Math.abs(traces[18]+1.25)<1e-14);
  for (const polarisation of ["TE","TM"]) {
    const stacks = freq.map(frequency => multilayer.multilayer({frequency,polarisation,
      angle:.53,substrate:{eps:2.25},layers:[...layers,{eps,thickness:.012}]}));
    const err = compare(k.cascade(pack(stacks),stacks.length),stacks.flatMap(s => s.scattering.flat()),2e-12);
    t.diagnostic(polarisation+" worst scattering element difference "+err);
  }
});

test("Discrete spectrum and layered resonator use the same pivot convention", () => {
  compare(k.sturmCount([2,2,2],[-1,-1],[0,1,2,3,4]),[0,1,2,2,3],0);
  const options = {length:.12,epsilon:list(127,i => i<43 ? 1 : 2.25),count:7};
  const ref = modes.layeredModes(options);
  const got = modes.layeredModes({...options,counts:k.sturmCount});
  assert.deepEqual(got.modes,ref.modes);
  for (const m of got.modes) assert.ok(m.relativeResidual<1e-10);
});

test("1 GHz pulse through a passive slab converges to complex continuum r and t", t => {
  let prev;
  for (const n of [24,48,96,192]) {
    const js = compareSlab(n), simd = compareSlab(n,k.yee);
    t.diagnostic(JSON.stringify(simd));
    for (const key of ["r","t"]) {
      compare(Float64Array.from(simd[key]),js[key],1e-12);
      if (prev) assert.ok(simd[key+"Error"] < prev[key+"Error"]/3);
    }
    assert.ok(simd.balanceError < 1e-11 && js.balanceError < 1e-11);
    prev = simd;
  }
  assert.ok(prev.rError < 1e-4 && prev.tError < 1.2e-4);
});

test("A bad lane fails the whole batch and a failed Yee call leaves fields intact", () => {
  assert.throws(() => k.loopField(square,1,[0,0,0,0,0,1,0,-1,0]),/Singular/);
  assert.throws(() => k.loopField(square,1,[0,1]),RangeError);
  assert.throws(() => k.boostFields([1,2,3,4,5,6],[c/Math.SQRT2,c/Math.SQRT2,0]),RangeError);
  const lossless = {epsilonInf:1,oscillators:[{omega0:1,gamma:0,strength:1}]};
  assert.throws(() => k.sweepPermittivity(lossless,[.1,1,2]),/Singular/);
  assert.throws(() => k.sweepPermittivity(drude,new Float64Array([2,NaN])),RangeError);
  const mirror = [1,0,0,0,0,0,1,0];
  assert.throws(() => k.cascade([...mirror,...mirror]),/Singular/);
  assert.throws(() => k.cascade(mirror,2),RangeError);
  assert.throws(() => k.blochDiscriminant([],0),RangeError);
  assert.throws(() => k.sturmCount([1,2],[],[1]),RangeError);
  const e = Float64Array.of(0,1,0), h = Float64Array.of(0,0), j = new Float64Array(3);
  const eps = Float64Array.of(1,1,1);
  assert.throws(() => k.yee(e,e.subarray(0,2),j,eps,.8),RangeError);
  assert.throws(() => k.yee(e,h,j,eps,1.1),RangeError);
  assert.deepEqual([...e,...h],[0,1,0,0,0]);
  k.yee(e,h,j,eps,.5);
  assert.deepEqual([...e,...h],[0,.5,0,-.5,.5]);
});

test("Batched cavity steps match the discrete standing wave and stepped dielectric", t => {
  const n = 257, s = .75, phase = 17*Math.PI/(n-1), steps = 501;
  const delta = 2*Math.asin(s*Math.sin(phase/2));
  const e = Float64Array.from({length:n},(_,i) => i===n-1 ? 0 : Math.sin(phase*i));
  const h = Float64Array.from({length:n-1},(_,i) => Math.cos(phase*(i+.5))*Math.sin(delta/2));
  const eps = new Float64Array(n).fill(1);
  k.yeePEC(e,h,eps,s,steps);
  const worst = compare(e,list(n,i => Math.sin(phase*i)*Math.cos(steps*delta)),1e-12);
  t.diagnostic("Worst PEC mode error "+worst+" V/m");
  const refE = e.slice(), refH = h.slice(), current = new Float64Array(n);
  eps.fill(2.25,121);
  for (let i=0;i<101;i++) k.yee(refE,refH,current,eps,s);
  k.yeePEC(e,h,eps,s,101);
  compare(e,refE,1e-13);
  compare(h,refH,1e-13);
  assert.throws(() => k.yeePEC(e,h,eps,s,-1),RangeError);
  assert.throws(() => k.yeePEC(e,h,eps,1,1),RangeError);
  e[0]=1;
  assert.throws(() => k.yeePEC(e,h,eps,s,1),RangeError);
});

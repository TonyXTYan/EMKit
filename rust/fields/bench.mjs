// Run node rust/fields/bench.mjs with Node 22+. These are public API costs
// including validation, result allocation and Wasm copies. They do not
// isolate SIMD instructions. Use the same inputs across all timed calls.
// Geometry, matrix construction and module loading are outside the timer.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { createKernels } from "../../js/kernels.js";
import { circularLoop, loopField } from "../../js/magnetostatics.js";
import { boostFields, c } from "../../js/relativity.js";
import { sweepPermittivity } from "../../js/materials.js";
import { yee } from "../../js/fdtd.js";
import { sturmCount, blochDiscriminant } from "../../js/modes.js";
import { cascade } from "../../js/multilayer.js";

const wasm = createKernels(readFileSync(new URL("../../js/fields-simd.wasm",import.meta.url)));
const list = (n, f) => Array.from({length:n}, (_,i) => f(i));
const vec = (n, f) => Float64Array.from({length:n}, (_,i) => f(i));
const runs = 15;
let checksum = 0;
console.log(`Node ${process.version} ${process.platform}/${process.arch}, median of ${runs} windows in µs per batch`);
console.log("Task | JS | Wasm SIMD | JS/Wasm | worst absolute difference");

function windowMs(fn, count) {
  const begin = performance.now();
  for (let i=0; i<count; i++) {
    const values = fn();
    checksum += values[i % values.length];
  }
  return performance.now() - begin;
}

// Each timing window covers several calls for the faster operations.
// Alternate the order so neither implementation consistently goes first.
function warmup(fn) {
  let count = 1;
  while (windowMs(fn,count) < 6 && count < 4096) count *= 2;
  windowMs(fn,count);
  return count;
}

function compare(name, js, simd, tolerance) {
  const a = js(), b = simd();
  assert.equal(a.length,b.length,name);
  let worst = 0;
  for (let i=0; i<a.length; i++) {
    const difference = Math.abs(a[i]-b[i]);
    const allowed = typeof tolerance === "function" ? tolerance(i) : tolerance;
    assert.ok(difference <= allowed, `${name} [${i}] ${a[i]} vs ${b[i]}`);
    worst = Math.max(worst,difference);
  }
  const counts = [warmup(js),warmup(simd)];
  const samples = [[],[]];
  for (let i=0; i<runs; i++) {
    for (const j of (i%2 ? [0,1] : [1,0])) {
      samples[j].push(1000*windowMs(j ? simd : js, counts[j])/counts[j]);
    }
  }
  const [native, accelerated] = samples.map(ts => ts.sort((x,y) => x-y)[runs>>1]);
  console.log([name,native.toFixed(2),accelerated.toFixed(2),
    (native/accelerated).toFixed(2),worst.toExponential(3)].join(" | "));
}

const omega = 2*Math.PI*1e10;
const material = {epsilonInf:2.5, oscillators:list(3,j => ({
  omega0:j*omega, gamma:(.1+.07*j)*omega, strength:(1+j)*omega**2
}))};
const frequencies = vec(4097,i => omega*(.1+i/1536));
compare("εᵣ · 4097 frequencies × 3 poles",
  () => sweepPermittivity(material, frequencies),
  () => wasm.sweepPermittivity(material, frequencies), 2e-12);

const loop = circularLoop({centre:[0,0,0],normal:[0,0,1],radius:.04},31);
const probes = list(257,i => [.05*Math.cos(i),.04*Math.sin(i),.01+i*.0001]);
const points = Float64Array.from(probes.flat());
compare("Loop · 257 probes × 31 edges", () => {
  const out = new Float64Array(points.length);
  for (let i=0; i<probes.length; i++) out.set(loopField(loop,2,probes[i]),3*i);
  return out;
}, () => wasm.loopField(loop,2,points), 1e-17);

const velocity = [.65*c,-.25*c,.1*c];
const rows = list(2049,i => [[Math.cos(i),Math.sin(i),.3],[.8/c,.2/c,Math.cos(i*.1)/c]]);
const fields = Float64Array.from(rows.flat(2));
compare("Boost · 2049 field pairs", () => {
  const out = new Float64Array(fields.length);
  for (let i=0; i<rows.length; i++) {
    const {E,B} = boostFields(rows[i][0],rows[i][1],velocity);
    out.set(E,6*i);
    out.set(B,6*i+3);
  }
  return out;
}, () => wasm.boostFields(fields,velocity), i => i%6 < 3 ? 1e-13 : 1e-21);

const diagonal = vec(129,i => 2+.02*Math.sin(i)), off = vec(128,() => -1);
const shifts = vec(257,i => (i+.375)/64);
compare("Sturm · 257 shifts × 129 rows",
  () => shifts.map(x => sturmCount(diagonal,off,x)),
  () => wasm.sturmCount(diagonal,off,shifts), 0);

// Precompute both public layouts. JS takes each sample's sequence of
// blocks. Wasm takes flat block-major batches with interleaved components.
function matrices(samples, layers, block) {
  const rows = list(samples,i => list(layers,j => block(i,j)));
  const packed = Float64Array.from(list(layers,j => rows.map(row => row[j])).flat(3));
  return { rows, packed };
}
const cell = matrices(1025,6,(i,j) => {
  const angle = .01+i*(1+j)*.001, n = 1.3+j/8;
  return [Math.cos(angle),-Math.sin(angle)/n,n*Math.sin(angle),Math.cos(angle)];
});
compare("Bloch · 1025 samples × 6 layers",
  () => Float64Array.from(cell.rows,blochDiscriminant),
  () => wasm.blochDiscriminant(cell.packed,cell.rows.length), 2e-13);

const stack = matrices(513,5,(i,j) => {
  const a = ((1+j)*i+1)*.003;
  const r = [0,Math.sin(a)], t = [Math.cos(a),0];
  return [r,t,t,r];
});
compare("Cascade · 513 samples × 5 blocks", () => {
  const out = new Float64Array(8*stack.rows.length);
  for (let i=0; i<stack.rows.length; i++) {
    const result = stack.rows[i].reduce(cascade);
    for (let j=0; j<4; j++) out.set(result[j],8*i+2*j);
  }
  return out;
}, () => wasm.cascade(stack.packed,stack.rows.length), 2e-11);

// Both in-place Yee calls start from a fresh copy of the same (E,Z₀H).
const n = 4097, state = vec(2*n-1,i => Math.sin(.02*i));
const current = vec(n,i => .001*Math.cos(i)), eps = vec(n,i => i<n/2 ? 1 : 2);
function step(kernel) {
  const out = state.slice();
  kernel(out.subarray(0,n),out.subarray(n),current,eps,.8);
  return out;
}
compare("Yee · 4097 nodes",() => step(yee),() => step(wasm.yee),1e-14);
// Keep both ends at zero and let a passive dielectric cavity ring freely.
state[0]=state[n-1]=0;
current.fill(0);
compare("PEC · 64 steps × 4097 nodes",() => step((e,h,j,r,s) => {
  for (let i=0; i<64; i++) yee(e,h,j,r,s);
}),() => step((e,h,j,r,s) => wasm.yeePEC(e,h,r,s,64)),1e-13);
assert.ok(Number.isFinite(checksum));
console.log("All samples passed. Timings include dispatch and copying, and vary with system load.");

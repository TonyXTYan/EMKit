// Batches report the public API cost, including validation and copies.
// Each run checks output values before collecting timings.
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";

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

export function compare(name, js, simd, tolerance) {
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
  assert.ok(Number.isFinite(checksum));
  const [native, accelerated] = samples.map(ts => ts.sort((x,y) => x-y)[runs>>1]);
  console.log([name,native.toFixed(2),accelerated.toFixed(2),
    (native/accelerated).toFixed(2),worst.toExponential(3)].join(" | "));
}

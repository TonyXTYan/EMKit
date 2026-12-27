// Explicit opt-in. Loading the package performs no I/O and requires no Wasm.
import {validateMaterial} from "./materials.js";

const messages = ["", "Invalid batch or matrix dimensions", "Outside the physical domain",
  "Singular source, pole or internal resonance", "Outside the numerical range"];
const limit = 8 * 1024 * 1024; // binary64 elements per instance
function buffer(a, stride = 1) {
  if (!(a instanceof Float64Array) && !Array.isArray(a)) throw new TypeError("Expected a flat numeric buffer");
  if (a.length % stride || a.length > limit) throw new RangeError(messages[1]);
  if (Array.isArray(a)) for (const x of a) {
    if (!Number.isFinite(x)) throw new TypeError("Expected finite numeric inputs");
  }
  return a;
}
function xyz(v) {
  if (buffer(v).length !== 3) throw new RangeError("Expected xyz components");
  return v;
}
function overlap(a,b) {
  return a.buffer === b.buffer && a.byteOffset < b.byteOffset + b.byteLength &&
    b.byteOffset < a.byteOffset + a.byteLength;
}

/** Create an independent, synchronous backend from fields-simd.wasm bytes
 * or a compiled module. Results are owned copies, except the in-place Yee updates. */
export function createKernels(bytes) {
  const module = bytes instanceof WebAssembly.Module ? bytes : new WebAssembly.Module(bytes);
  const {memory,reserve,run} = new WebAssembly.Instance(module).exports;
  if (!memory || !reserve || !run) throw new TypeError("Expected the EMKit field kernels");

  // The packed ABI is documented in rust/fields/src/web.rs. Never retain
  // a view over a call to reserve, which can grow the Wasm memory.
  function exchange(id, n, param, parts, output) {
    if (!Number.isSafeInteger(n) || n < 0 || n > 0xffffffff || !Number.isFinite(param)) throw new RangeError(messages[2]);
    const length = parts.reduce((size, part) => size + part.length, output);
    if (length > limit) throw new RangeError("Batch exceeds the 64 MiB exchange buffer");
    const pointer = reserve(length);
    if (!pointer) throw new RangeError("Cannot reserve the exchange buffer");
    const view = new Float64Array(memory.buffer, pointer, length);
    let index = 0;
    for (const part of parts) {
      view.set(part,index);
      index += part.length;
    }
    const error = run(id,n,param);
    if (error) throw new RangeError(messages[error] ?? "Field kernel failed");
    return id === 3 || id === 7 ? view : view.slice(index);
  }

  function evolution(id,e,h,readonly,courant,count) {
    const parts = [e,h,...readonly];
    if (!parts.every(p => p instanceof Float64Array)) throw new TypeError("Use Float64Array fields");
    const n = e.length;
    if (h.length !== n-1 || overlap(e,h) ||
        readonly.some(a => a.length !== n || overlap(e,a) || overlap(h,a))) throw new RangeError(messages[1]);
    const result = exchange(id,count,courant,parts,0);
    e.set(result.subarray(0,n));
    h.set(result.subarray(n,2*n-1));
  }

  return {
    /** Implicitly closed xyz vertices. The probe and result buffers are flat xyz triples. */
    loopField(vertices, current, points) {
      if (!Array.isArray(vertices)) throw new TypeError("Expected an array of vertices");
      if (vertices.length*3 > limit) throw new RangeError(messages[1]);
      const path = new Float64Array(3*vertices.length);
      for (let i=0;i<vertices.length;i++) path.set(xyz(vertices[i]),3*i);
      buffer(points,3);
      return exchange(0,points.length/3,current,[path,points],points.length);
    },
    /** Flat [Ex,Ey,Ez,Bx,By,Bz] rows, one common observer velocity in m/s. */
    boostFields(fields, velocity) {
      buffer(fields,6);
      return exchange(1,fields.length/6,0,[xyz(velocity),fields],fields.length);
    },
    /** Positive angular frequencies, interleaved complex εᵣ. */
    sweepPermittivity(material, frequencies) {
      const {epsilonInf,oscillators=[]} = validateMaterial(material);
      const poles = oscillators.flatMap(p => [p.omega0,p.gamma,p.strength]);
      return exchange(2,buffer(frequencies).length,epsilonInf,[poles,frequencies],2*frequencies.length);
    },
    /** Optional curl kernel for createFDTD. No writes to the caller on error. */
    yee(e,h,current,epsilonInf,courant) {
      evolution(3,e,h,[current,epsilonInf],courant,e.length);
    },
    /** Multiple source-free steps in a nondispersive cavity with PEC ends. */
    yeePEC(e,h,epsilon,courant,steps) {
      evolution(7,e,h,[epsilon],courant,steps);
    },
    /** [block][sample][S11,S12,S21,S22], complex entries as real/imaginary pairs. */
    cascade(blocks, count=1) {
      return exchange(4,count,0,[buffer(blocks,8)],8*count);
    },
    /** [block][sample][a,b,c,d], real matrices in row-major order. */
    blochDiscriminant(blocks, count=1) {
      return exchange(5,count,0,[buffer(blocks,4)],count);
    },
    /** Real symmetric tridiagonal inertia at multiple spectral shifts. */
    sturmCount(diagonal, offDiagonal, shifts) {
      if (buffer(diagonal).length !== buffer(offDiagonal).length+1) throw new RangeError(messages[1]);
      return exchange(6,buffer(shifts).length,0,[diagonal,offDiagonal,shifts],shifts.length);
    }
  };
}

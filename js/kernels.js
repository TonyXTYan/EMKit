// Explicit opt-in. Loading the package performs no I/O and requires no Wasm.
import {validateMaterial} from "./materials.js";

const messages = ["", "Invalid batch or matrix dimensions", "Outside the physical domain",
  "Singular source, pole or internal resonance", "Outside the numerical range",
  "Iteration did not converge. Check the step, material parameters or matrix conditioning."];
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

// Nonlinear kernels accept disjoint, nonempty binary64 views. A bitwise
// equality test on the buffers alone would reject disjoint subarrays.
function disjoint(arrays) {
  for (let i=0;i<arrays.length;i++) {
    const a=arrays[i];
    if (!(a instanceof Float64Array) || !a.length) throw new TypeError("Use nonempty Float64Array views");
    for (let j=0;j<i;j++) if (overlap(a,arrays[j])) throw new RangeError("Overlapping buffers");
  }
}
function sameSize(arrays) {
  disjoint(arrays);
  if (arrays.some(a => a.length !== arrays[0].length)) throw new RangeError(messages[1]);
}
function nonlinear(exchange) {
  function spectral(re,im,hr,hi,steps,halfPhase,driveRe,driveIm,response) {
    sameSize([re,im,hr,hi,...response]);
    if (!Number.isSafeInteger(steps) || steps<0 || steps>0xffffffff) throw new RangeError(messages[1]);
    exchange(9,re.length,halfPhase,[re,im,hr,hi,buffer([driveRe,driveIm,steps]),...response],null,2);
  }
  function splitStep(re,im,hr,hi,steps,halfPhase,driveRe=0,driveIm=0) {
    spectral(re,im,hr,hi,steps,halfPhase,driveRe,driveIm,[]);
  }

  return {
    /** Exact local Kerr rotation, factor in inverse watts, offset in radians. */
    phase(re,im,factor,offset=0) {
      sameSize([re,im]);
      exchange(8,re.length,factor,[re,im,buffer([offset])],null,2);
    },
    /** FFT multiplier followed by a spatially uniform coherent drive. */
    linear(re,im,hr,hi,driveRe=0,driveIm=0) {
      splitStep(re,im,hr,hi,1,0,driveRe,driveIm);
    },
    /** Repeated symmetric phase, affine spectral step and phase. */
    splitStep,
    /** NLSE with optional delayed intensity and self-steepening. */
    generalisedStep(re,im,hr,hi,steps,halfPhase,ramanRe,ramanIm,shockFactors) {
      const response=[];
      if (ramanRe!=null || ramanIm!=null) response.push(ramanRe,ramanIm);
      if (shockFactors!=null) response.push(shockFactors);
      spectral(re,im,hr,hi,steps,halfPhase,0,0,response);
    },
    /** Interleaved three-mode rows in √W. weight = fA / fC. */
    mix3(state,weight,p,q) {
      disjoint([state]);
      exchange(10,state.length/6,weight,[state,buffer([p,q])],null,1);
    },
    /** Interleaved four-mode rows in √W. weights = fj / mean(fA,fB). */
    mix4(state,weights,p,q) {
      disjoint([state,weights]);
      if (weights.length!==4) throw new RangeError(messages[1]);
      exchange(11,state.length/8,0,[state,weights,buffer([p,q])],null,1);
    },
    /** Invert the instantaneous saturating dielectric response at every node. */
    invertD(d,eps,chi3,beta,out) {
      sameSize([d,eps,chi3,beta,out]);
      exchange(12,d.length,0,[d,eps,chi3,beta],out);
    },
    /** Update the signs and return interleaved M and heat/μ₀ in field order. */
    relaySweep(down,up,weights,state,fields) {
      disjoint([state,down,up,weights,fields]);
      const n=state.length;
      if (down.length!==n || up.length!==n || weights.length!==n) throw new RangeError(messages[1]);
      return exchange(13,n,0,[state,down,up,weights,fields],2*fields.length,1);
    }
  };
}

// Shared Fourier-mode and material operations. All inputs are read-only.
function metamaterials(exchange) {
  function input(a) {
    if (!(a instanceof Float64Array) || !a.length) throw new TypeError("Expected a nonempty Float64Array");
  }
  return {
    eigen(matrix) {
      input(matrix);
      const n=Math.sqrt(matrix.length);
      if (!Number.isInteger(n)) throw new RangeError(messages[1]);
      const out=exchange(14,n,0,[matrix],n+matrix.length);
      return {values:out.subarray(0,n),vectors:out.subarray(n)};
    },
    solveComplex(matrix,rhs) {
      input(matrix); input(rhs);
      const n=Math.sqrt(matrix.length/2);
      if (!Number.isInteger(n) || rhs.length%(2*n)) throw new RangeError(messages[1]);
      return exchange(15,n,0,[matrix,rhs],rhs.length);
    },
    floquet(detuning,ratios,phases,beta,eta,loss,cycles) {
      input(detuning); input(ratios); input(phases);
      if (detuning.length!==ratios.length) throw new RangeError(messages[1]);
      return exchange(18,detuning.length,0,
        [detuning,ratios,buffer([beta,eta,loss,cycles]),phases],2*detuning.length+3);
    },
    ringBatch(frequencies,resonance,damping,filling) {
      input(frequencies);
      return exchange(16,frequencies.length,resonance,[frequencies,buffer([damping,filling])],2*frequencies.length);
    },
    pushForward(j,t) {
      input(j); input(t);
      if (j.length!==t.length || j.length%9) throw new RangeError(messages[1]);
      return exchange(17,j.length/9,0,[j,t],j.length);
    }
  };
}

/** Create an independent, synchronous backend from fields-simd.wasm bytes
 * or a compiled module. Writable inputs are changed only after the entire call succeeds. */
export function createKernels(bytes) {
  const module = bytes instanceof WebAssembly.Module ? bytes : new WebAssembly.Module(bytes);
  const {memory,reserve,run} = new WebAssembly.Instance(module).exports;
  if (!memory || !reserve || !run) throw new TypeError("Expected the EMKit field kernels");

  // The packed ABI is documented in rust/fields/src/web.rs. Never retain
  // a view over a call to reserve, which can grow the Wasm memory.
  // Output is a length for an owned result, a destination view, or null
  // for in-place updates. The first writes parts are explicitly writable.
  function exchange(id, n, param, parts, output, writes=0) {
    if (!Number.isSafeInteger(n) || n < 0 || n > 0xffffffff) throw new RangeError(messages[1]);
    if (!Number.isFinite(param)) throw new RangeError(messages[2]);
    const length = parts.reduce((size, part) => size + part.length, output instanceof Float64Array ? output.length : output ?? 0);
    if (length > limit) throw new RangeError("Batch exceeds the 64 MiB exchange buffer");
    const pointer = reserve(length);
    if (!pointer) throw new RangeError("Cannot reserve the exchange buffer");
    let view = new Float64Array(memory.buffer, pointer, length);
    let index = 0;
    for (const part of parts) {
      view.set(part,index);
      index += part.length;
    }
    const error = run(id,n,param);
    if (error) throw new RangeError(messages[error] ?? "Field kernel failed");
    // A new FFT plan can grow memory during run and detach the old view.
    if (view.buffer !== memory.buffer) view = new Float64Array(memory.buffer,pointer,length);
    const owned = typeof output === "number" ? view.slice(index) : undefined;
    if (output instanceof Float64Array) output.set(view.subarray(index));
    let pos=0;
    for (let i=0;i<writes;i++) {
      const end=pos+parts[i].length;
      parts[i].set(view.subarray(pos,end));
      pos=end;
    }
    return owned;
  }

  function evolution(id,e,h,readonly,courant,count) {
    const parts = [e,h,...readonly];
    if (!parts.every(p => p instanceof Float64Array)) throw new TypeError("Use Float64Array fields");
    const n = e.length;
    if (h.length !== n-1 || overlap(e,h) ||
        readonly.some(a => a.length !== n || overlap(e,a) || overlap(h,a))) throw new RangeError(messages[1]);
    exchange(id,count,courant,parts,null,2);
  }

  const modal=metamaterials(exchange);
  return {
    ...nonlinear(exchange),
    ...modal,
    solve:modal.solveComplex,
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
    /** Real component-major 3D fields. Signed coefficients include the time step. */
    yeeVolume(shape,e,h,ce,ch,steps) {
      disjoint([e,h,ce,ch]);
      if (![h,ce,ch].every(a => a.length===e.length) ||
          !Number.isSafeInteger(steps) || steps<1 || steps>0xffffffff ||
          !xyz(shape).every(n=>Number.isSafeInteger(n) && n>0)) throw new RangeError(messages[1]);
      exchange(19,e.length,steps,[e,h,ce,ch,shape],null,2);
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

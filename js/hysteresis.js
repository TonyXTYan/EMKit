// Rate-independent, scalar Preisach ensemble. SI fields on one chosen
// material axis. Applied H is the internal field. See docs/hysteresis.md.
import {fft} from "./waves.js";

const mu0 = 1/(8.8541878128e-12 * 299792458**2);

function finite(x) {
  if (!Number.isFinite(x)) throw new RangeError("Expected finite magnetic data");
  return x;
}

function threshold(down,up,weight) {
  if (!(finite(down)<finite(up) && finite(weight)>0))
    throw new RangeError("Expected ordered thresholds and a positive weight");
}

function binary64(input) {
  if (!(Array.isArray(input) || input instanceof Float64Array) || input.length===0)
    throw new TypeError("Expected a nonempty array of samples");
  return Float64Array.from(input,finite);
}

/** Update a batch of weighted relays along a piecewise monotone path.
 * Each output pair is [magnetisation, dissipated energy density / μ₀].
 * The state array is updated in place. All five buffers are disjoint. */
export function relaySweep(down,up,weights,state,fields) {
  const buffers = [down,up,weights,state,fields];
  for (let i=0; i<buffers.length; i++) {
    const a = buffers[i];
    if (!(a instanceof Float64Array) || !a.length || (i<4 && a.length!==down.length))
      throw new TypeError("Expected four equal relay buffers and a nonempty field buffer");
    for (let j=0; j<i; j++) {
      const b = buffers[j];
      if (a.buffer===b.buffer && a.byteOffset<b.byteOffset+b.byteLength && b.byteOffset<a.byteOffset+a.byteLength)
        throw new RangeError("Relay buffers must be disjoint");
    }
  }
  for (let i=0; i<state.length; i++) {
    threshold(down[i],up[i],weights[i]);
    if (Math.abs(state[i])!==1) throw new RangeError("Expected relay signs ±1");
  }
  const result = new Float64Array(2*fields.length), signs = state.slice();
  for (let k=0; k<fields.length; k++) {
    const field = finite(fields[k]);
    let m=0, loss=0;
    for (let i=0; i<signs.length; i++) {
      const sign = field>=up[i] ? 1 : field<=down[i] ? -1 : signs[i];
      if (sign!==signs[i]) loss += weights[i]*(up[i]-down[i]);
      signs[i]=sign;
      m += weights[i]*sign;
    }
    result[2*k] = finite(m);
    result[2*k+1] = finite(loss);
  }
  state.set(signs);
  return result;
}

/** Product Gaussian over coercivity and bias truncated at three standard
 * deviations and positive coercivity. The midpoint weights sum to ms. */
export function gaussianRelays({ms,coercivity,coercivitySpread,bias=0,biasSpread,samples=15}) {
  if (!(finite(ms)>0 && finite(coercivity)>0 && finite(coercivitySpread)>0 &&
        finite(biasSpread)>0 && Number.isSafeInteger(samples) && samples>=1 && samples<=1024))
    throw new RangeError("Invalid Gaussian Preisach grid");
  finite(bias);
  const lower = Math.max(-3,-coercivity/coercivitySpread);
  const relays = [];
  let total=0;
  for (let i=0; i<samples; i++) {
    const u = lower + (i+.5)*(3-lower)/samples;
    const radius = coercivity + u*coercivitySpread;
    for (let j=0; j<samples; j++) {
      const v = -3 + (j+.5)*6/samples;
      const centre = bias + v*biasSpread, weight = Math.exp(-(u*u+v*v)/2);
      relays.push({down:centre-radius, up:centre+radius, weight});
      total += weight;
    }
  }
  for (const r of relays) {
    r.weight *= ms/total;
    threshold(r.down,r.up,r.weight);
  }
  return relays;
}

// Reversible part of ∫ H dM. Use evenness and a bounded large-argument
// representation to avoid overflowing cosh.
function reversibleStorage(H,ms,scale) {
  if (!ms) return 0;
  const x = Math.abs(H)/scale;
  let value = Math.LN2;
  if (x < .5) value = x*Math.tanh(x)-Math.log1p(2*Math.sinh(x/2)**2);
  else if (x < 350) {
    const q = Math.exp(-2*x);
    value -= Math.log1p(q)+2*x*q/(1+q);
  }
  return ms*scale*value;
}

/** Single uniformly timed cycle without a repeated endpoint. Return DC
 * and peak phasors for Re[Xₖ exp(+i k ω t)], from k=1 through order. */
export function harmonics(values,order) {
  const re = binary64(values), n = re.length;
  if (!Number.isSafeInteger(order) || order<1 || order>=n/2)
    throw new RangeError("Requested harmonic at or above Nyquist");
  const im = new Float64Array(n);
  fft(re,im);
  return {dc:finite(re[0]/n), peaks:Array.from({length:order},(_,i) =>
    [finite(2*re[i+1]/n),finite(2*im[i+1]/n)])};
}

/** Persistent population of weighted relays. The initial state defaults
 * to increasing H from negative saturation to initialField. */
export function createHysteresis({relays,initialField=0,initialState,
  reversible={ms:0,scale:1},relaySweep:run=relaySweep}) {
  if (!Array.isArray(relays) || relays.length===0 || typeof run!=="function")
    throw new TypeError("Expected a nonempty relay population and a sweep function");
  const {ms,scale} = reversible;
  if (finite(ms)<0 || !(finite(scale)>0)) throw new RangeError("Invalid reversible branch");
  const n=relays.length;
  const down=new Float64Array(n), up=new Float64Array(n), weights=new Float64Array(n);
  const state = initialState===undefined ? new Float64Array(n) : binary64(initialState);
  if (state.length!==n) throw new RangeError("Wrong initial state length");
  const H = finite(initialField);
  let total=0;
  for (let i=0; i<n; i++) {
    const r=relays[i];
    threshold(r.down,r.up,r.weight);
    down[i]=r.down;
    up[i]=r.up;
    weights[i]=r.weight;
    total += r.weight;
    if (initialState===undefined) state[i] = H>=r.up ? 1 : -1;
    if (Math.abs(state[i])!==1 || (H>=r.up && state[i]!==1) || (H<=r.down && state[i]!==-1))
      throw new RangeError("Initial state incompatible with the field");
  }
  const saturation = finite(total+ms);

  function summary(field,signs) {
    let positive=0, upCount=0, relayEnergy=0, m=0;
    for (let i=0; i<n; i++) {
      if (signs[i]===1) { positive+=weights[i]; upCount++; }
      const bias = down[i]/2+up[i]/2;
      relayEnergy += weights[i]*(Math.abs(bias)+bias*signs[i]);
      m += weights[i]*signs[i];
    }
    const M = finite(m+ms*Math.tanh(field/scale));
    const stored = finite(mu0*(field*field/2 + reversibleStorage(field,ms,scale) + relayEnergy));
    return {H:field,M,B:finite(mu0*(field+M)),stored,upCount,upFraction:positive/total};
  }

  let last = summary(H,state);
  function snapshot() { return {...last,state:state.slice()}; }

  function trace(samples) {
    const fields=binary64(samples), signs=state.slice();
    const data=run(down,up,weights,signs,fields);
    const M=new Float64Array(fields.length), B=new Float64Array(fields.length);
    const lost=new Float64Array(fields.length);
    let loss=0;
    for (let i=0; i<fields.length; i++) {
      M[i]=finite(data[2*i]+ms*Math.tanh(fields[i]/scale));
      B[i]=finite(mu0*(fields[i]+M[i]));
      lost[i]=finite(mu0*data[2*i+1]);
      loss+=lost[i];
    }
    const initialEnergy=last.stored, end=summary(fields.at(-1),signs);
    const work=finite(end.stored-initialEnergy+loss);
    state.set(signs);
    last=end;
    return {H:fields,M,B,lost,initialEnergy,stored:end.stored,loss,work};
  }

  // A visit to both extrema sets every relay that can switch in this
  // cycle. Relays outside its range preserve their earlier history.
  function cycle({amplitude,bias=0,samples=1024,order=9}) {
    if (!(finite(amplitude)>0 && Number.isInteger(samples) && samples>=4 &&
        samples<=2**24 && (samples & (samples-1))===0 &&
        Number.isInteger(order) && order>0 && order<samples/2))
      throw new RangeError("Expected positive amplitude and resolved harmonics on a radix-two grid");
    const low=finite(finite(bias)-amplitude), high=finite(bias+amplitude);
    if (!(low<high)) throw new RangeError("Unresolved applied field interval");
    // Mirror the half-cycle, including exact zero crossings. Sampling
    // cos(π/2) with a tiny residual can cause a one-sample switching bias.
    const fields = new Float64Array(samples+1);
    for (let i=0; i<samples/2; i++) {
      const x = i===samples/4 ? 0 : amplitude*Math.cos(2*Math.PI*i/samples);
      fields[i]=bias-x;
      fields[i+samples/2]=bias+x;
    }
    fields[samples]=low;
    const previous=last, original=state.slice();
    try {
      trace([low,high,low]);
      const result = trace(fields);
      const spectrum = harmonics(result.M.subarray(0,samples),order);
      return {...result,spectrum};
    } catch (error) {
      state.set(original);
      last=previous;
      throw error;
    }
  }
  return {saturation,snapshot,trace,cycle};
}

// A Gaussian burst in one mode of a uniform lossless guide, integrated over its frequencies. exp(+iωt−iβz).
// Time counts periods of the carrier, and distance wavelengths of the carrier in the filling without walls.

const TAU = 2*Math.PI;
const positive = x => Number.isFinite(x) && x > 0;

/** Velocities against that of light in the filling, and the guide wavelength against the one without walls, at
 * ratio = cutoff/frequency. Below cutoff there is no wave to have them, only `decay`, in nepers for each wavelength without walls. */
export function guided(ratio) {
  if (!(Number.isFinite(ratio) && ratio >= 0)) throw new RangeError("Use a nonnegative ratio of cutoff to frequency");
  if (ratio >= 1) return {phase:null, group:ratio === 1 ? 0 : null, wavelength:null, decay:TAU*Math.sqrt((ratio-1)*(ratio+1))};
  const s = Math.sqrt((1-ratio)*(1+ratio));
  return {phase:1/s, group:s, wavelength:1/s, decay:0};
}

const ORDER = 16;
/** Nodes and weights of Gauss and Legendre's rule on [−1, 1]. */
const RULE = Array.from({length:ORDER}, (_, i) => {
  let x = Math.cos(Math.PI*(i+0.75)/(ORDER+0.5)), slope = 1;
  for (let turn = 0; turn < 8; turn++) {
    let p = 1, q = x;
    for (let k = 2; k <= ORDER; k++) [p, q] = [q, ((2*k-1)*x*q-(k-1)*p)/k];
    slope = ORDER*(x*q-p)/(x*x-1);
    x -= q/slope;
  }
  return [x, 2/((1-x*x)*slope*slope)];
});

/**
 * The burst exp(−(t−start)²/(2s²)) cos(2π(t−start)) at z = 0, launched forwards in a single mode whose cutoff is `ratio` carriers.
 * `cycles` is the full width at half maximum of its power, in periods. `span` is the longest time that will be asked for, and how finely
 * the band is cut goes by it. Each frequency keeps its own exact wavenumber, real or decaying. That has a square root at cutoff, so
 * the frequencies there stand at cutoff ± u², for even parts of u, or the sum would be wrong in its third digit just there.
 */
export function burst({ratio, cycles, span, start = 1.9*cycles}) {
  if (!positive(cycles) || cycles < 2 || !positive(span) || !(Number.isFinite(ratio) && ratio >= 0) || !Number.isFinite(start))
    throw new RangeError("Use at least two cycles, a positive span and a nonnegative ratio of cutoff to carrier");
  const s = cycles/(2*Math.sqrt(Math.LN2)), width = 1/(TAU*s);
  const low = Math.max(0, 1-7*width), high = 1+7*width, root = ratio > low-0.1*(high-low) && ratio < high;
  const nu = [], amplitude = [];
  /** Adds the nodes of f(u) for u from a to b, in parts over which the phase turns no more than twice in the span. */
  const add = (a, b, f, slope) => {
    if (!(b > a)) return;
    const parts = Math.max(2, Math.ceil(Math.max(...[0.25, 0.5, 0.75, 1].map(k => Math.abs(slope(a+(b-a)*k))))*(b-a)*span/2));
    for (let part = 0; part < parts; part++) for (const [x, weight] of RULE) {
      const half = (b-a)/(2*parts), u = a+half*(2*part+1+x), v = f(u);
      nu.push(v);
      amplitude.push(weight*half*Math.abs(slope(u))*s*Math.sqrt(TAU)*Math.exp(-(((v-1)/width)**2)/2));
    }
  };
  if (root) {
    add(0, Math.sqrt(Math.max(0, ratio-low)), u => ratio-u*u, u => 2*u);
    add(Math.sqrt(Math.max(0, low-ratio)), Math.sqrt(high-ratio), u => ratio+u*u, u => 2*u);
  } else add(low, high, u => u, () => 1);
  const n = nu.length;
  const kappa = Float64Array.from(nu, f => TAU*Math.sqrt(Math.abs(f-ratio))*Math.sqrt(f+ratio));
  const travels = Uint8Array.from(nu, f => f > ratio);

  /** Complex amplitude of each frequency at a distance, without the turning in time. */
  function spectrum(z) {
    const re = new Float64Array(n), im = new Float64Array(n);
    for (let k = 0; k < n; k++) {
      const angle = -TAU*nu[k]*start-(travels[k] ? kappa[k]*z : 0), size = travels[k] ? amplitude[k] : amplitude[k]*Math.exp(-kappa[k]*z);
      re[k] = size*Math.cos(angle);
      im[k] = size*Math.sin(angle);
    }
    return {re, im};
  }
  /** Analytic signal at one place for each of the times: its real part is the field, its size the envelope. */
  function at(z, times) {
    const {re, im} = spectrum(z);
    return Array.from(times, t => {
      let a = 0, b = 0;
      for (let k = 0; k < n; k++) {
        const c = Math.cos(TAU*nu[k]*t), d = Math.sin(TAU*nu[k]*t);
        a += re[k]*c-im[k]*d;
        b += re[k]*d+im[k]*c;
      }
      return [a, b];
    });
  }
  /** The same at one time for evenly spaced places, kept ready for one time after another. */
  function along(length, count) {
    const all = Array.from({length:count}, (_, j) => spectrum(length*j/(count-1)));
    return t => {
      const c = Float64Array.from(nu, f => Math.cos(TAU*f*t)), d = Float64Array.from(nu, f => Math.sin(TAU*f*t));
      const re = new Float64Array(count), im = new Float64Array(count);
      for (let j = 0; j < count; j++) {
        const {re:x, im:y} = all[j];
        let a = 0, b = 0;
        for (let k = 0; k < n; k++) {
          a += x[k]*c[k]-y[k]*d[k];
          b += x[k]*d[k]+y[k]*c[k];
        }
        re[j] = a;
        im[j] = b;
      }
      return {re, im};
    };
  }
  /** Share of the launched burst's energy in frequencies above cutoff: the integral of its Gaussian power spectrum from there on. */
  let above = 0, total = 0;
  for (let k = 0; k < n; k++) {
    const power = amplitude[k]*Math.exp(-(((nu[k]-1)/width)**2)/2);
    total += power;
    if (travels[k]) above += power;
  }
  return {nu, amplitude, kappa, travels, start, s, at, along, above:above/total};
}

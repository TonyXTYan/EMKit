// Complex scalar amplitudes are [real, imaginary]. Large fields use separate
// real and imaginary Float64Array buffers, with no allocations per FFT bin.
// The DFT sign convention is independent of the choice of temporal phasor.
export const add = ([a,b], [c,d]) => [a+c, b+d];
export const sub = ([a,b], [c,d]) => [a-c, b-d];
export const mul = ([a,b], [c,d]) => [a*c-b*d, a*d+b*c];
export const scale = ([a,b], x) => [a*x, b*x];
export const conj = ([a,b]) => [a,-b];
export const abs2 = ([a,b]) => a*a + b*b;
export const abs = ([a,b]) => Math.hypot(a,b);
export const arg = ([a,b]) => Math.atan2(b,a);
export const cis = angle => [Math.cos(angle), Math.sin(angle)];
export const exp = ([a,b]) => scale(cis(b), Math.exp(a));
export const sinc = x => x === 0 ? 1 : Math.sin(x)/x;

export function div([a,b], [c,d]) {
  // Avoid squaring a large or tiny physical denominator.
  const m = Math.max(Math.abs(c), Math.abs(d));
  if (m === 0) throw new RangeError("Zero complex denominator");
  const x = c/m, y = d/m, norm = x*x + y*y;
  let u = a/m, v = b/m;
  if (Math.max(Math.abs(u), Math.abs(v)) > Number.MAX_VALUE/2) {
    // A representable quotient can still overflow before division by norm.
    // Scale by a power of two, including before the first division.
    u = (a*.25)/m;
    v = (b*.25)/m;
    return [4*((u*x + v*y)/norm), 4*((v*x - u*y)/norm)];
  }
  return [(u*x + v*y)/norm, (v*x - u*y)/norm];
}

// Principal square root. Both signs of zero on the negative real axis
// give +i sqrt(-x). A material's outgoing branch is a separate choice.
export function sqrt([x,y]) {
  if (x === 0 && y === 0) return [0,0];
  const m = Math.max(Math.abs(x), Math.abs(y));
  const t = Math.sqrt(m)*Math.sqrt((Math.hypot(x/m,y/m) + Math.abs(x/m))/2);
  if (x >= 0) return [t, y/(2*t)];
  return [Math.abs(y)/(2*t), y < 0 ? -t : t];
}

function checkSize(n) {
  if (!Number.isSafeInteger(n) || n < 1 || n > 2**24 || (n & (n-1)) !== 0)
    throw new RangeError("Use a power-of-two sample count from 1 to 2²⁴");
}

// Angular frequency in radians per unit of sample spacing. Even transforms
// assign the Nyquist mode to the negative half of the frequency axis.
export function frequencyBin(i, n, step) {
  checkSize(n);
  if (!Number.isInteger(i) || i < 0 || i >= n || !(step > 0 && Number.isFinite(step)))
    throw new RangeError("Invalid bin or sample spacing");
  return (2*Math.PI/n)*(i < n/2 ? i : i-n)/step;
}

const plans = new Map();
function plan(n) {
  if (plans.has(n)) return plans.get(n);
  const rev = new Uint32Array(n);
  for (let j = 1; j < n; ++j) rev[j] = (rev[j>>1] >> 1) | ((j & 1) * (n>>1));
  const cos = new Float64Array(n>>1), sin = new Float64Array(n>>1);
  for (let i = 0; i < (n>>1); ++i) {
    cos[i] = Math.cos(2*Math.PI*i/n);
    sin[i] = Math.sin(2*Math.PI*i/n);
  }
  const result = {rev, cos, sin};
  if (n <= 65536) plans.set(n, result);
  return result;
}

function overlap(a, b) {
  return a === b || (a.buffer && a.buffer === b.buffer &&
    a.byteOffset < b.byteOffset+b.byteLength && b.byteOffset < a.byteOffset+a.byteLength);
}

/** Radix-2 DFT. Forward sums x[j] exp(−2πijk/n), inverse divides by n. */
export function fft(re, im, inverse = false) {
  const n = re.length;
  checkSize(n);
  if (im.length !== n || overlap(re, im))
    throw new RangeError("Use two disjoint FFT buffers of equal length");
  const {rev, cos, sin} = plan(n);
  for (let j = 0; j < n; ++j) {
    const k = rev[j];
    if (k <= j) continue;
    const x = re[k], y = im[k];
    re[k] = re[j]; im[k] = im[j];
    re[j] = x; im[j] = y;
  }
  for (let half = 1; half < n; half *= 2) {
    const stride = n/(2*half);
    for (let base = 0; base < n; base += 2*half) {
      for (let i = base, k = 0; i < base+half; ++i, k += stride) {
        const j = i+half, c = cos[k], s = inverse ? sin[k] : -sin[k];
        const x = c*re[j] - s*im[j], y = s*re[j] + c*im[j];
        re[j] = re[i]-x; im[j] = im[i]-y;
        re[i] += x; im[i] += y;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; ++i) { re[i] /= n; im[i] /= n; }
  }
}

/** Apply a spectral transfer function H to a sampled periodic field in place.
 * H is in unshifted bin order. Use a padded window for isolated signals. */
export function propagate(re, im, hr, hi) {
  if (hr.length !== re.length || hi.length !== re.length ||
      overlap(re, hr) || overlap(re, hi) || overlap(im, hr) || overlap(im, hi))
    throw new RangeError("Use matching transfer buffers separate from the field");
  fft(re, im);
  for (let i = 0; i < re.length; ++i) {
    const a = re[i], b = im[i];
    re[i] = a*hr[i] - b*hi[i];
    im[i] = a*hi[i] + b*hr[i];
  }
  fft(re, im, true);
}

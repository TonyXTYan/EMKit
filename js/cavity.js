// ABCD calculation adapted from QMKit d059297c, demos/parts/laser.js.
// Copyright (c) 2026 Tony Yan, MIT licence. See docs/optical-bench.md.
const {PI, sin, cos, sqrt, abs, log, expm1} = Math;
const positive = x => Number.isFinite(x) && x > 0;

/** Passive Fabry–Pérot. Power reflectances R1,R2 and one-way power
 * survival p. Detuning from resonance in Hz, exp(-iωt), SI units. */
export function fabryPerot({length, index=1, R1, R2, p=1, detuning=0, frequency, time=0}) {
  if (![length,index,frequency].every(positive) || !Number.isFinite(detuning) ||
      !Number.isFinite(time) || time<0 || ![R1,R2,p].every(x=>positive(x) && x<=1) || R1===1)
    throw new RangeError("Expected a coupled passive cavity, positive scales and nonnegative time");
  const fsr = 299792458/(2*length*index);
  if (Math.abs(detuning/fsr)>=2**52) throw new RangeError("Unresolved detuning");
  // Use log losses to resolve gaps far smaller than sqrt(R) rounding.
  const l1 = log(R1)/2, l2 = log(R2)/2+log(p), loss = -(l1+l2);
  const g = Math.exp(-loss), gap = -expm1(-loss);
  // Remove whole round trips before taking the sine. Odd orders reverse t.
  const offset = detuning%(2*fsr);
  const order = Math.round(offset/fsr);
  const phase = 2*PI*((offset-order*fsr)/fsr);
  const s = sin(phase/2), d = gap*gap + 4*g*s*s;
  const buildup = (1-R1)/d;
  const transmission = buildup*p*(1-R2);
  const absorption = buildup*(1-p)*(1+p*R2);
  const mismatch = l1>=l2 ? -sqrt(R1)*expm1(l2-l1) : sqrt(R2)*p*expm1(l1-l2);
  const reflection = (mismatch*mismatch+4*g*s*s)/d;
  const half = gap/(2*sqrt(g));
  const finesse = half<=1 && R2<1 ? PI/(2*Math.asin(half)) : null;
  const linewidth = finesse===null ? null : fsr/finesse;
  const Q = linewidth===null ? null : frequency/linewidth;
  const lifetime = 1/(2*fsr*loss);
  const ringDown = Math.exp(-time/lifetime);
  // Return coherent field coefficients as [real, imaginary].
  const divide = (x,y) => {
    const re = gap+2*g*s*s, im = -g*sin(phase);
    return [(x*re+y*im)/d,(y*re-x*im)/d];
  };
  const back = sqrt(R2)*p;
  const r = divide(mismatch+2*back*s*s,-back*sin(phase));
  const t0 = (order%2 ? -1 : 1)*sqrt(1-R1)*sqrt(1-R2)*sqrt(p);
  const t = divide(t0*cos(phase/2),t0*s);
  if (![fsr,lifetime,g,buildup].every(positive) ||
      ![...r,...t,reflection,transmission,absorption,ringDown].every(Number.isFinite) ||
      (finesse!==null && ![finesse,linewidth,Q].every(positive)))
    throw new RangeError("Unresolved cavity scales");
  return {fsr,finesse,linewidth,Q,lifetime,ringDown,buildup,reflection,transmission,absorption,r,t};
}
const times = ([a, b, c, d], [e, f, g, h]) => [a * e + b * g, a * f + b * h, c * e + d * g, c * f + d * h];
const free = (l) => [1, l, 0, 1];
const bounce = (r) => [1, 0, -2 / r, 1];

/** Gaussian 1/e² intensity radii in metres. Infinity denotes a flat mirror. */
export function cavityMode(length, r1, r2, lambda, at=0) {
  if (![length,lambda].every(positive) || ![r1,r2].every(r=>r===Infinity || (Number.isFinite(r) && r!==0)) ||
      !Number.isFinite(at) || at<0 || at>length)
    throw new RangeError("Invalid cavity geometry or wavelength");
  const g1 = 1-length/r1, g2 = 1-length/r2, g = g1*g2;
  if (!Number.isFinite(g)) throw new RangeError("Unresolved cavity geometry");
  if (!(g>0 && g<1)) return null;
  const radius = x => {
    const [,b] = [free(length-x),bounce(r2),free(length),bounce(r1),free(x)]
      .reduce((m,next)=>times(next,m));
    const w = sqrt(lambda*abs(b)/(2*PI*sqrt(g*(1-g))));
    if (!positive(w)) throw new RangeError("Unresolved beam radius");
    return w;
  };
  return {here:radius(at),first:radius(0),second:radius(length),g1,g2};
}

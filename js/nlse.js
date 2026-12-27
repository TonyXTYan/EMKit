// Scalar envelope in the group frame. Carrier exp(i(kz−ωt)), |A|² in W.
// See docs/nlse.md for the bandwidth and time-window assumptions.
import {fft, frequencyBin, propagate as transfer} from "./waves.js";
import {phase as kerrPhase} from "./kerr.js";

function finite(x) {
  if (!Number.isFinite(x)) throw new RangeError("Expected a finite, representable quantity");
  return x;
}

function size(n) {
  if (!Number.isInteger(n) || n < 4 || n > 2**24 || (n & (n-1)))
    throw new RangeError("Use a power of two from 4 to 2²⁴");
  return n;
}

function checkField(re, im) {
  if (!(re instanceof Float64Array && im instanceof Float64Array))
    throw new TypeError("Use Float64Array quadratures");
  const n = size(re.length);
  if (im.length !== n || (re.buffer === im.buffer && Math.abs(re.byteOffset-im.byteOffset) < re.byteLength))
    throw new RangeError("Use disjoint quadratures of equal length");
  return n;
}

function linearFlow(re, im, hr, hi, driveRe, driveIm) {
  transfer(re,im,hr,hi);
  if (driveRe !== 0 || driveIm !== 0) {
    for (let i = 0; i < re.length; ++i) {
      re[i] += driveRe;
      im[i] += driveIm;
    }
  }
}

// Shared Strang driver for the fibre and ring. transferAt sets one
// full-step multiplier per spectral bin. nonlinear, if supplied, is
// already a half-step and overrides the instantaneous phase kernel.
export function splitSteps({re:inputRe, im:inputIm}, {
  steps, sampleEvery = 0, halfPhase, transferAt, driveRe = 0, driveIm = 0,
  phase = kerrPhase, linear = linearFlow, splitStep, nonlinear, outsideBand
}) {
  const n = checkField(inputRe,inputIm);
  if (!Number.isSafeInteger(steps) || steps < 1 || !Number.isSafeInteger(sampleEvery) || sampleEvery < 0)
    throw new RangeError("Use a positive step count and a nonnegative integer sampling interval");
  for (const fn of [phase,linear,transferAt,splitStep,nonlinear]) {
    if (fn !== undefined && typeof fn !== "function") throw new TypeError("Expected a kernel function");
  }
  finite(halfPhase);
  finite(driveRe);
  finite(driveIm);
  const re = inputRe.slice(), im = inputIm.slice();
  const hr = new Float64Array(n), hi = new Float64Array(n);
  for (let i = 0; i < n; ++i) {
    const [x,y] = transferAt(i);
    hr[i] = finite(x);
    hi[i] = finite(y);
  }

  // Reuse the diagnostic FFT to expose the final coherent line amplitudes.
  const fr = new Float64Array(n), fi = new Float64Array(n), power = new Float64Array(n);
  const samples = [];
  function record(step) {
    let sum = 0, peakPower = 0, edge = 0, high = 0, outside = 0;
    for (let i = 0; i < n; ++i) {
      const p = re[i]**2 + im[i]**2;
      sum += p;
      peakPower = Math.max(peakPower,p);
      // A sixteenth of the window can be less than one sample for
      // n = 4 or 8. Count the same fraction of each end cell.
      if (i < n/16 || n-1-i < n/16) edge += p*Math.min(1,n/16);
    }
    const meanPower = finite(sum)/n;
    fr.set(re);
    fi.set(im);
    fft(fr,fi);
    for (let i = 0; i < n; ++i) {
      fr[i] /= n;
      fi[i] /= n;
      power[i] = finite(fr[i]**2 + fi[i]**2);
      if (i >= n/4 && i <= 3*n/4) high += power[i];
      if (outsideBand?.[i]) outside += power[i];
    }
    samples.push({step, meanPower, peakPower, edgeFraction:sum ? edge/sum : 0,
      highFraction:meanPower ? finite(high/meanPower) : 0});
    if (outsideBand) samples.at(-1).outsideFraction = meanPower ? finite(outside/meanPower) : 0;
  }

  record(0);
  for (let done = 0; done < steps;) {
    const count = Math.min(sampleEvery || steps,steps-done);
    if (splitStep && !nonlinear) {
      splitStep(re,im,hr,hi,count,halfPhase,driveRe,driveIm);
    } else {
      const kick = nonlinear ?? ((x,y) => phase(x,y,halfPhase));
      for (let k = 0; k < count; ++k) {
        kick(re,im);
        linear(re,im,hr,hi,driveRe,driveIm);
        kick(re,im);
      }
    }
    done += count;
    record(done);
  }
  return {re,im,samples,spectrum:{re:fr,im:fi,power}};
}

/** Centred N sech pulse with T = width seconds, β₂ < 0 and γ > 0. */
export function soliton({samples, dt, width, beta2, gamma, order = 1}) {
  const n = size(samples);
  if (finite(dt) <= 0 || finite(width) <= 0 || finite(beta2) >= 0 ||
      finite(gamma) <= 0 || finite(order) <= 0)
    throw new RangeError("A bright soliton needs positive scales, anomalous dispersion and focusing Kerr");
  const amplitude = finite(order*Math.sqrt(-beta2/gamma)/width);
  if (!amplitude) throw new RangeError("Unresolved pulse amplitude");
  const re = new Float64Array(n);
  for (let j = 0; j < n; ++j) re[j] = amplitude/Math.cosh((j-n/2)*dt/width);
  return {re,im:new Float64Array(n)};
}

/** Amplitude growth exponent in m⁻¹ for a lossless CW pump, β₂ only.
 * omega is angular detuning in rad/s. Power grows at twice the rate. */
export function instability({beta2,gamma,power,omega}) {
  if (finite(power) < 0) throw new RangeError("Expected nonnegative power");
  const d = finite(beta2)*finite(omega)*omega/2;
  return Math.sqrt(Math.max(0,finite(-d*(d+2*finite(gamma)*power))));
}

// Delayed susceptibility in the FFT convention (analysis exp(−ikt)).
// The exact periodic response preserves a constant intensity. Only the
// real part of the unpaired Nyquist multiplier can contribute.
function response(omega, {fraction, tau1 = 12.2e-15, tau2 = 32e-15}) {
  if (finite(fraction) < 0 || fraction > 1 || finite(tau1) <= 0 || finite(tau2) <= 0)
    throw new RangeError("Use a Raman fraction in [0,1] and positive time constants");
  if (!fraction) return;
  const n = omega.length, hr = new Float64Array(n), hi = new Float64Array(n);
  const a = tau1/tau2, norm = 1+a*a;
  for (let i = 0; i < n; ++i) {
    const x = -omega[i]*tau1;
    const b = (norm-x*x)/norm, c = 2*a*x/norm, den = b*b+c*c;
    hr[i] = finite(1-fraction + fraction*b/den);
    hi[i] = i === n/2 ? 0 : finite(-fraction*c/den);
  }
  return {hr,hi};
}

function nonlinearFlow(n, h, delayed, factor) {
  const power = new Float64Array(n);
  const imag = delayed && new Float64Array(n);
  function intensity(x,y) {
    for (let i = 0; i < n; ++i) power[i] = x[i]*x[i] + y[i]*y[i];
    if (delayed) {
      imag.fill(0);
      transfer(power,imag,delayed.hr,delayed.hi);
    }
  }
  // With no shock term every intensity (and hence the convolution)
  // remains constant over this nonlinear subflow.
  if (!factor) return (x,y) => {
    intensity(x,y);
    for (let i = 0; i < n; ++i) {
      const c = Math.cos(h*power[i]), s = Math.sin(h*power[i]);
      const a = x[i], b = y[i];
      x[i] = c*a-s*b;
      y[i] = s*a+c*b;
    }
  };

  // Classical RK4 on the nonlinear subflow. Evaluate the derivative
  // of the entire polarisation spectrally at each stage.
  const kr = new Float64Array(n), ki = new Float64Array(n);
  const xr = new Float64Array(n), xi = new Float64Array(n);
  const sr = new Float64Array(n), si = new Float64Array(n);
  return (x,y) => {
    xr.set(x);
    xi.set(y);
    sr.fill(0);
    si.fill(0);
    for (let stage = 0; stage < 4; ++stage) {
      intensity(xr,xi);
      for (let i = 0; i < n; ++i) {
        kr[i] = xr[i]*power[i];
        ki[i] = xi[i]*power[i];
      }
      fft(kr,ki);
      for (let i = 0; i < n; ++i) {
        const a = kr[i];
        kr[i] = -factor[i]*ki[i];
        ki[i] = factor[i]*a;
      }
      fft(kr,ki,true);
      const weight = stage === 0 || stage === 3 ? 1 : 2;
      const advance = stage < 2 ? 0.5 : 1;
      for (let i = 0; i < n; ++i) {
        sr[i] += weight*kr[i];
        si[i] += weight*ki[i];
        xr[i] = x[i]+advance*kr[i];
        xi[i] = y[i]+advance*ki[i];
      }
    }
    for (let i = 0; i < n; ++i) {
      x[i] += sr[i]/6;
      y[i] += si[i]/6;
    }
  };
}

/** Fibre propagation with optional delayed Raman response and optical
 * shock time. beta = [β₂, β₃, ...] in s^m/m. loss is power loss in m⁻¹.
 * Returns a new field, diagnostic samples and its final spectrum. */
export function propagate(field, {
  dt, length, steps, beta = [], gamma, loss = 0, raman, shockTime = 0, carrierOmega,
  phase, linear, splitStep, generalisedStep, sampleEvery
}) {
  const n = checkField(field.re,field.im);
  if (finite(dt) <= 0 || finite(length) < 0 || finite(loss) < 0 || finite(shockTime) < 0)
    throw new RangeError("Use positive spacing and nonnegative length, loss and shock time");
  if (!Array.isArray(beta) && !(beta instanceof Float64Array)) throw new TypeError("Expected β₂, β₃, …");
  for (const b of beta) finite(b);
  const dz = finite(length/steps), halfPhase = finite(finite(gamma)*dz/2);
  const omega = Float64Array.from({length:n}, (_,i) => finite(-frequencyBin(i,n,dt)));
  if (carrierOmega !== undefined && finite(carrierOmega) <= 0)
    throw new RangeError("Use a positive carrier angular frequency");
  const outsideBand = carrierOmega === undefined ? undefined :
    Uint8Array.from(omega,w => w+carrierOmega <= 0);
  const amplitude = Math.exp(-loss*dz/2);
  function transferAt(i) {
    const w = omega[i];
    // Horner form avoids forming high powers of the SI angular frequency.
    let d = 0;
    for (let j = beta.length-1; j >= 0; --j) d = (beta[j]+d)*w/(j+2);
    const angle = d*w*dz;
    return [amplitude*Math.cos(angle),amplitude*Math.sin(angle)];
  }
  const delayed = raman === undefined ? undefined : response(omega,raman);
  const factor = shockTime ? omega.map(w => finite(halfPhase*(1+shockTime*w))) : undefined;
  if (generalisedStep !== undefined && typeof generalisedStep !== "function")
    throw new TypeError("Expected a generalised split-step function");
  let nonlinear;
  if (delayed || factor) {
    if (generalisedStep) {
      splitStep = (re,im,hr,hi,count,h) =>
        generalisedStep(re,im,hr,hi,count,h,delayed?.hr,delayed?.hi,factor);
    } else {
      nonlinear = nonlinearFlow(n,halfPhase,delayed,factor);
    }
  }
  const result = splitSteps(field,{steps,sampleEvery,halfPhase,transferAt,phase,linear,splitStep,
    outsideBand,nonlinear});
  result.spectrum.omega = omega;
  for (const sample of result.samples) {
    sample.z = sample.step*dz;
    sample.energy = finite(sample.meanPower*n*dt);
  }
  return result;
}

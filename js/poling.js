// Collinear type-0 SHG. Forward carriers exp(i(kz - ωt)), time in fs in
// the fundamental group frame and distance in µm. See docs/poling.md.
import { cut, LIGHT, matchPeriod, turn } from "./crystals.js";
import { frequencyBin, propagate, sinc } from "./waves.js";

function between(x, min, max, key) {
  if (!Number.isFinite(x) || x < min || x > max) throw new RangeError("Invalid " + key);
  return x;
}

/** Alternating half domains. Change individual characters to reverse d. */
export function alternating(periods) {
  if (!Number.isInteger(periods)) throw new RangeError("Expected whole periods");
  return "+-".repeat(between(periods, 1, 128, "period count"));
}

/** Material coefficients without any spatially averaged grating correction. */
export function medium({ crystal, nm, temperature }) {
  if (crystal !== "ktp" && crystal !== "mgln") throw new RangeError("Expected KTP or MgO:LiNbO₃");
  between(nm, 1050, 1600, "fundamental wavelength");
  between(temperature, 20, 150, "temperature");
  const options = { crystal, type: "0", temperature };
  const s = cut(options);
  const mode = s.pump;
  const l = nm / 1000;
  const mismatch = s.mismatch(turn(l/2), turn(l));
  const period = matchPeriod(options, { pump: l/2 });
  const n = s.index(mode, l), m = s.index(mode, l/2);
  // g in µm⁻¹ at 1 GW/cm² = 10¹³ W/m². The two length conversions cancel.
  const g = Math.sqrt(8 * Math.PI**2 * (s.of.d[0]*1e-12)**2 * 1e13 /
    (8.8541878128e-12 * LIGHT*1e9 * n*n*m * l*l));
  return {
    mismatch, period, g, expansion: 2*Math.PI / (mismatch * period),
    delay: (s.groupIndex(mode, l/2) - s.groupIndex(mode, l)) / LIGHT,
    beta1: s.dispersion(mode, l), beta2: s.dispersion(mode, l/2)
  };
}

// Integrate the local exchange with complex dimensionless coupling p+iq.
// Implicit midpoint preserves |A|²+|B|² at convergence. Fixed point steps
// are contracted by taking short cells, monitored by the energy diagnostic.
export function exchange(a, b, u, v, p, q, gamma = 0) {
  for (let i = 0; i < a.length; i++) {
    const x = a[i], y = b[i], r = u[i], s = v[i];
    let X = x, Y = y, R = r, S = s;
    for (let k = 0; k < 8; k++) {
      const cr = p*R + q*S, ci = p*S - q*R;
      const sq = X*X - Y*Y, xy = 2*X*Y;
      // The ordered second integral adds two pure phase rotations.
      const powerA = X*X + Y*Y;
      const phaseA = gamma*(R*R + S*S - powerA), phaseB = 2*gamma*powerA;
      const nx = x + (Y*cr - X*ci - phaseA*Y)/2, ny = y + (X*cr + Y*ci + phaseA*X)/2;
      const nr = r - (p*xy + q*sq + phaseB*S)/2, ns = s + (p*sq - q*xy + phaseB*R)/2;
      const err = Math.abs(nx-X) + Math.abs(ny-Y) + Math.abs(nr-R) + Math.abs(ns-S);
      X = nx; Y = ny; R = nr; S = ns;
      if (err < 2e-15) break;
    }
    a[i] = 2*X-x; b[i] = 2*Y-y; u[i] = 2*R-r; v[i] = 2*S-s;
  }
}

// FFT uses exp(−iωt) for analysis. The physical detuning is therefore
// the negative FFT bin. A positive differential delay translates right.
function transport(n, dt, delay, beta) {
  const hr = new Float64Array(n), hi = new Float64Array(n);
  return (a, b, h) => {
    if (delay === 0 && beta === 0) return;
    for (let i = 0; i < n; i++) {
      const w = -frequencyBin(i, n, dt);
      const phase = h * (delay*w + beta*w*w/2);
      hr[i] = Math.cos(phase);
      hi[i] = Math.sin(phase);
    }
    propagate(a, b, hr, hi);
  };
}

function power(x, y) {
  let sum = 0;
  for (let i = 0; i < x.length; i++) sum += x[i]*x[i] + y[i]*y[i];
  return sum;
}

/** Return complex time traces and energy fractions at every domain boundary.
 * period is the mean pitch at 25 °C in µm. chirp sets the percentage change
 * at the exit relative to that mean. A Gaussian intensity FWHM in fs and
 * peak GW/cm² set the incident pulse. Energy is normalised to its integral.
 */
export function simulate(settings, { samples = 256, refinement = 1 } = {}) {
  const m = medium(settings);
  const { period, signs, chirp, width, intensity, walk = true, gvd = true } = settings;
  between(period, 5, 30, "period");
  between(chirp, -20, 20, "grating chirp");
  between(width, 60, 1000, "duration");
  between(intensity, 0, 3, "peak intensity");
  if (typeof signs !== "string" || !/^(?:[+-]{2}){1,128}$/.test(signs))
    throw new RangeError("Expected 1–128 domain pairs");
  if (![256, 512, 1024].includes(samples) || ![1, 2, 4, 8].includes(refinement))
    throw new RangeError("Unsupported resolution");
  if (typeof walk !== "boolean" || typeof gvd !== "boolean") throw new RangeError("Expected switches");

  const count = signs.length, length = m.expansion * period * count/2;
  const delay = walk ? m.delay : 0;
  const slip = delay * length;
  const padding = gvd ? 8*length*Math.max(Math.abs(m.beta1), Math.abs(m.beta2))/width : 0;
  const dt = (10*width + Math.abs(slip) + padding) / samples;
  const t0 = (slip - dt*samples)/2;
  const a = new Float64Array(samples), b = new Float64Array(samples);
  const u = new Float64Array(samples), v = new Float64Array(samples);
  for (let i = 0; i < samples; i++)
    a[i] = Math.exp(-2*Math.LN2*((t0 + i*dt)/width)**2);
  const reference = power(a, b);
  const linearA = transport(samples, dt, 0, gvd ? m.beta1 : 0);
  const linearB = transport(samples, dt, delay, gvd ? m.beta2 : 0);
  const frames = [];
  let error = 0;
  function record(z) {
    const fundamental = power(a, b) / reference;
    const harmonic = power(u, v) / reference;
    error = Math.max(error, Math.abs(fundamental + harmonic - 1));
    frames.push({ z, fundamental, harmonic, a: a.slice(), b: b.slice(), u: u.slice(), v: v.slice() });
  }

  const coupling = m.g * Math.sqrt(intensity);
  let z = 0;
  record(0);
  for (let i = 0; i < count; i++) {
    const f = count === 2 ? 0 : 2*Math.floor(i/2)/(count/2 - 1) - 1;
    const size = m.expansion * period / 2 * (1 + f*chirp/100);
    // Bound the phase span and nonlinear kick separately. Subdivide
    // within each domain, never average across a polarity reversal.
    const steps = refinement * Math.ceil(Math.max(size*m.mismatch/1.65, size*coupling/0.009));
    const h = size / steps;
    const delta = m.mismatch*h;
    const gamma = (coupling/m.mismatch)**2 * (delta - Math.sin(delta));
    const g = (signs[i] === "+" ? 1 : -1) * coupling * h * sinc(m.mismatch*h/2);
    for (let j = 0; j < steps; j++) {
      linearA(a, b, j ? h : h/2);
      linearB(u, v, j ? h : h/2);
      const phi = -m.mismatch * (z + (j+0.5)*h);
      exchange(a, b, u, v, g*Math.cos(phi), g*Math.sin(phi), gamma);
    }
    linearA(a, b, h/2);
    linearB(u, v, h/2);
    z += size;
    record(z);
  }
  return { ...m, length, slip, t0, dt, frames, error };
}

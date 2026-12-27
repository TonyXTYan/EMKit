// Dimensionless driven Kerr ring. The slow time unit is one amplitude
// decay time. Positive D means anomalous dispersion. See docs/resonator.md.
import {div} from "./waves.js";
import {splitSteps} from "./nlse.js";

function finite(x) {
  if (!Number.isFinite(x)) throw new RangeError("Expected a finite, representable quantity");
  return x;
}

function pump(detuning,drive) {
  finite(detuning);
  if (finite(drive) < 0) throw new RangeError("Use a nonnegative real drive");
}

/** Predicted small-signal amplitude growth and absolute oscillation
 * frequency of the conjugate pair ±mode about a homogeneous solution. */
export function sideband({detuning,intensity,dispersion,mode}) {
  if (!Number.isSafeInteger(mode) || finite(intensity) < 0)
    throw new RangeError("Use integer mode number and nonnegative intensity");
  const d = finite(detuning)+finite(dispersion)*mode*mode/2;
  const gainSq = finite((d-intensity)*(3*intensity-d));
  const root = Math.sqrt(Math.max(0,gainSq));
  const growth = (gainSq > 0 ? (gainSq-1)/(root+1) : -1);
  const tolerance = 32*Number.EPSILON*Math.max(1,intensity**2,d**2);
  const atThreshold = Math.abs(gainSq-1) <= tolerance;
  if (atThreshold && tolerance >= 1) throw new RangeError("Cannot resolve the unit stability threshold");
  const stability = atThreshold ? "marginal" : growth > 0 ? "unstable" : "stable";
  return {growth,frequency:Math.sqrt(Math.max(0,-gainSq)),stability};
}

/** All resolved continuous-wave equilibria ordered by increasing intensity.
 * Stability here is for homogeneous perturbations only. */
export function branches({detuning,drive}) {
  pump(detuning,drive);
  const rhs = finite(drive*drive);
  if (drive && !rhs) throw new RangeError("Unresolved pump power");
  const residual = intensity => finite(intensity*(1+(detuning-intensity)**2)-rhs);

  // I ≤ F². Partition at extrema before bisection so a double root
  // survives and the descending branch is searched independently.
  const cuts = [0];
  if (detuning >= Math.sqrt(3)) {
    const width = Math.sqrt(Math.max(0,detuning**2-3));
    for (const sign of [-1,1]) {
      const I = (2*detuning + sign*width)/3;
      if (I > cuts.at(-1) && I < rhs) cuts.push(I);
    }
  }
  if (rhs) cuts.push(rhs);
  const values = cuts.map((v,i) => {
    const y = residual(v);
    return i && i < cuts.length-1 && Math.abs(y) <= 16*Number.EPSILON*rhs ? 0 : y;
  });
  // A cubic cannot have two distinct double roots. Near the cusp both
  // turning points can fall inside the same binary64 residual tolerance.
  if (cuts.length === 4 && values[1] === 0 && values[2] === 0)
    throw new RangeError("Cannot distinguish the two folds near the cusp");
  const roots = [];
  for (let i = 0; i < cuts.length; ++i) {
    if (!values[i]) roots.push(cuts[i]);
    if (!i || !values[i-1] || !values[i] || Math.sign(values[i-1]) === Math.sign(values[i])) continue;
    let a = cuts[i-1], b = cuts[i];
    while (true) {
      const mid = a+(b-a)/2;
      if (mid === a || mid === b) break;
      const r = residual(mid);
      if (!r) { a = b = mid; break; }
      if (Math.sign(r) === Math.sign(values[i-1])) a = mid;
      else b = mid;
    }
    roots.push(Math.abs(residual(a)) < Math.abs(residual(b)) ? a : b);
  }

  return roots.map(intensity => {
    if (Math.abs(residual(intensity)) > 128*Number.EPSILON*rhs*Math.max(1,Math.abs(detuning)))
      throw new RangeError("Unresolved steady state");
    const d = detuning-intensity;
    const re = drive/(1+d*d), im = -d*re;
    const slope = 1-d*(3*intensity-detuning);
    const {growth,stability} = sideband({detuning,intensity,dispersion:0,mode:0});
    return {intensity,re,im,slope,growth,stability};
  });
}

/** Evolve samples at θⱼ = 2πj/n. The input field remains unchanged.
 * The complex drive increment is the exact driven linear zero-mode flow. */
export function evolve({re,im}, {
  duration,steps,detuning,drive,dispersion,sampleEvery,phase,linear,splitStep
}) {
  pump(detuning,drive);
  finite(dispersion);
  if (finite(duration) < 0) throw new RangeError("Use nonnegative duration");
  const h = finite(duration/steps), decay = Math.exp(-h), angle = detuning*h;
  const [driveRe,driveIm] = div([
    drive*(-Math.expm1(-h)+2*decay*Math.sin(angle/2)**2),
    drive*decay*Math.sin(angle)
  ],[1,detuning]);
  const n = re.length;
  function transferAt(i) {
    const m = i < n/2 ? i : i-n;
    const theta = -h*(detuning + dispersion*m*m/2);
    return [decay*Math.cos(theta),decay*Math.sin(theta)];
  }
  const result = splitSteps({re,im},{steps,sampleEvery,halfPhase:h/2,transferAt,driveRe,driveIm,
    phase,linear,splitStep});
  result.spectrum.mode = Int32Array.from({length:n},(_,i)=>i < n/2 ? i : i-n);
  result.combPower = result.spectrum.power.subarray(1).reduce((total,p) => total+p,0);
  for (const sample of result.samples) {
    sample.time = sample.step*h;
    delete sample.edgeFraction; // A ring has no isolated time-window boundaries.
  }
  return result;
}

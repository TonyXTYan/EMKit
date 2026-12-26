// Proton magnetisation in a rotating frame, in units of equilibrium M₀.
// See docs/nmr.md for signs, units, approximations and checks.

function within(name, value, min, max) {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${name} must be between ${min} and ${max}`);
  }
}

/** Free proton resonance in MHz for a static field in tesla (CODATA 2022). */
export function larmorMHz(fieldTesla) {
  within("fieldTesla", fieldTesla, 0, 100);
  return 42.577478461 * fieldTesla;
}

// Instantaneous excitation about −y, then an optional half-turn about x.
// Times in ms. The latter conjugates Mx + i My and reverses Mz.
function evolve({ flip, tau, echo, t1, t2, offset, spread }, timeMs) {
  within("timeMs", timeMs, 0, 1000);
  within("flip", flip, 0, 180);
  within("tau", tau, 25, 250);
  within("t1", t1, 300, 2000);
  within("t2", t2, 50, 600);
  within("offset", offset, -50, 50);
  within("spread", spread, 0, 30);
  if (typeof echo !== "boolean") throw new TypeError("echo must be a boolean");

  const angle = flip * Math.PI / 180;
  const x0 = flip === 180 ? 0 : Math.sin(angle);
  const z0 = flip === 90 ? 0 : Math.cos(angle);
  const recover = (z, dt) => z - (1 - z) * Math.expm1(-dt / t1);
  const refocused = echo && timeMs >= tau;
  const z = refocused ? recover(-recover(z0, tau), timeMs - tau) : recover(z0, timeMs);
  const phaseTime = refocused ? timeMs - 2 * tau : timeMs;
  return { z, amplitude: x0 * Math.exp(-timeMs / t2), radiansPerHz: -2 * Math.PI * phaseTime / 1000 };
}

function vector(radius, phase, z) {
  if (radius === 0) return { x: 0, y: 0, z };
  return { x: radius * Math.cos(phase), y: phase === 0 ? 0 : radius * Math.sin(phase), z };
}

/** Exact Gaussian ensemble average. At a pulse, return the state just after it. */
export function sample(settings, timeMs) {
  const { z, amplitude, radiansPerHz } = evolve(settings, timeMs);
  const width = radiansPerHz * settings.spread;
  const transverse = amplitude * Math.exp(-0.5 * width * width);
  return { ...vector(transverse, radiansPerHz * settings.offset, z), transverse };
}

// Standard normal probability between 0 and x for 0 ≤ x ≤ 4, by the
// series exp(−x²/2) (x + x³/3 + x⁵/(3·5) + …) / √(2π).
function normalArea(x) {
  let term = x;
  let sum = x;
  for (let k = 3; term > sum * Number.EPSILON; k += 2) {
    term *= x * x / k;
    sum += term;
  }
  return Math.exp(-x * x / 2) * sum / Math.sqrt(2 * Math.PI);
}

// Only the illustration needs discrete offsets. Cache one symmetric set of
// equal-probability bin midpoints, avoiding any new quadrature on each frame.
let points = [];
function quantiles(count) {
  if (points.length === count) return points;
  points = Array(count).fill(0);
  for (let i = 0; i < Math.floor(count / 2); i++) {
    const area = 0.5 - (i + 0.5) / count;
    let lo = 0;
    let hi = 4;
    for (let step = 0; step < 50; step++) {
      const mid = (lo + hi) / 2;
      if (normalArea(mid) < area) lo = mid;
      else hi = mid;
    }
    points[i] = -(lo + hi) / 2;
    points[count - 1 - i] = -points[i];
  }
  return points;
}

/** Illustrative frequency packets from low to high. Use sample for the signal. */
export function spins(settings, timeMs, count = 41) {
  within("count", count, 1, 1024);
  if (!Number.isInteger(count)) throw new RangeError("count must be an integer");
  const { z, amplitude, radiansPerHz } = evolve(settings, timeMs);
  return quantiles(count).map(q =>
    vector(amplitude, radiansPerHz * (settings.offset + q * settings.spread), z));
}

// Adapted from QMKit f33b0c1, demos/parts/polarisers.js and QMKitChecks/Polarisers.lean.
// Copyright (c) 2026 Tony Yan. MIT licence. See docs/provenance.md.
// Angles in degrees, anticlockwise facing the incoming light. Re(J exp(i(kz − ωt))).

// Reduce before converting to radians so that crossed axes and quarter turns are exact.
function rotation(degrees) {
  if (!Number.isFinite(degrees)) throw new RangeError("Expected a finite angle in degrees");
  const a = degrees % 360;
  const quadrant = Math.round(a / 90);
  const angle = ((a - 90 * quadrant) * Math.PI) / 180;
  const c = Math.cos(angle), s = Math.sin(angle);
  switch ((quadrant + 4) % 4) {
    case 1: return [-s, c];
    case 2: return [-c, -s];
    case 3: return [s, -c];
    default: return [c, s];
  }
}

function axis(degrees) {
  if (!Number.isFinite(degrees)) throw new RangeError("Expected a finite angle in degrees");
  return rotation(2 * (degrees % 180));
}

function checkState(s) {
  if (s?.length !== 4 || ![s[0], s[1], s[2], s[3]].every(Number.isFinite) ||
      s[0] < 0 || Math.hypot(s[1], s[2], s[3]) > s[0] * (1 + 1e-12)) {
    throw new RangeError("Expected a physical Stokes vector [S0, S1, S2, S3]");
  }
}

function checkJones(j) {
  if (j?.length !== 2 || ![j[0], j[1]].every(z => z?.length === 2 && Number.isFinite(z[0]) && Number.isFinite(z[1]))) {
    throw new RangeError("Expected a Jones field [[Re x, Im x], [Re y, Im y]]");
  }
}

function transmission(passes, leaks) {
  for (const t of [passes, leaks]) {
    if (!Number.isFinite(t) || t < 0 || t > 1) throw new RangeError("Power transmission must be in [0, 1]");
  }
}

/** A unit-power Stokes vector for unpolarised, linear or circular light. */
export function light(kind, angle = 0) {
  if (kind === "plain") return [1, 0, 0, 0];
  if (kind === "linear") return [1, ...axis(angle), 0];
  if (kind === "left" || kind === "right") return [1, 0, 0, kind === "left" ? 1 : -1];
  throw new RangeError("Expected plain, linear, left or right");
}

/** Convert a coherent Jones field to a Stokes vector. S3 = 2 Im(conj(x) y). */
export function stokes(j) {
  checkJones(j);
  const [[a, b], [c, d]] = j;
  const xx = a * a + b * b, yy = c * c + d * d;
  if (!Number.isFinite(xx + yy)) throw new RangeError("Field power overflow");
  return [xx + yy, xx - yy, 2 * (a * c + b * d), 2 * (a * d - b * c)];
}

/** Power transmission along and across the filter axis, with no retardance. */
export function filter(s, { angle, passes = 1, leaks = 0 }) {
  checkState(s);
  transmission(passes, leaks);
  const [s0, s1, s2, s3] = s;
  const [c, sn] = axis(angle);
  const along = s1 * c + s2 * sn;
  const across = s2 * c - s1 * sn;
  const both = Math.sqrt(passes) * Math.sqrt(leaks);
  // Near extinction S0 − |along| can lose all its digits. Separate unpolarised
  // power and use (P − |along|)(P + |along|) = across² + S3² for the rest.
  const polarised = Math.hypot(s1, s2, s3);
  const unpolarised = s0 - polarised;
  const floor = unpolarised > 4 * Number.EPSILON * s0 ? unpolarised / 2 : 0;
  const transverse = Math.hypot(across, s3);
  const major = polarised / 2 + Math.abs(along) / 2;
  const minor = major === 0 ? 0 : (transverse / major) * (transverse / 4);
  const parallel = passes * (floor + (along >= 0 ? major : minor));
  const perpendicular = leaks * (floor + (along >= 0 ? minor : major));
  const a = parallel - perpendicular;
  return [parallel + perpendicular, a * c - both * across * sn, a * sn + both * across * c, both * s3];
}

/** The two output beams of an ideal polarising splitter, expressed in the incident basis. */
export const split = (s, angle) => [filter(s, { angle }), filter(s, { angle: angle % 180 + 90 })];

/** A lossless wave plate with its fast axis at angle. Delay is the phase gained on the slow axis. */
export function plate(s, { angle, delay }) {
  checkState(s);
  const [s0, s1, s2, s3] = s;
  const [c, sn] = axis(angle);
  const [cd, sd] = rotation(delay);
  const along = s1 * c + s2 * sn;
  const across = s2 * c - s1 * sn;
  const b = across * cd - s3 * sd;
  return [s0, along * c - b * sn, along * sn + b * c, across * sd + s3 * cd];
}

/** Input and successive outputs. A piece with delay is a plate, otherwise a filter. */
export function stages(start, pieces) {
  checkState(start);
  const all = [[...start]];
  for (const piece of pieces) {
    const apply = piece.delay === undefined ? filter : plate;
    all.push(apply(all.at(-1), piece));
  }
  return all;
}

/** Fraction of incident power transmitted by the whole train. */
export function share(start, pieces) {
  if (start[0] === 0) throw new RangeError("Transmission needs positive incident power");
  return stages(start, pieces).at(-1)[0] / start[0];
}

/** Degree of polarisation. A dark beam returns zero by convention. */
export function degree(s) {
  checkState(s);
  return s[0] === 0 ? 0 : Math.min(1, Math.hypot(s[1], s[2], s[3]) / s[0]);
}

/** Propagate a Jones field through one filter or wave plate, retaining its complex phase. */
export function through(j, { angle, passes = 1, leaks = 0, delay }) {
  checkJones(j);
  const [x, y] = j;
  const [c, s] = rotation(angle);
  const u = [0, 1].map(k => x[k] * c + y[k] * s);
  const v = [0, 1].map(k => y[k] * c - x[k] * s);
  if (delay === undefined) {
    transmission(passes, leaks);
    for (const k of [0, 1]) {
      u[k] *= Math.sqrt(passes);
      v[k] *= Math.sqrt(leaks);
    }
  } else {
    const [cd, sd] = rotation(delay);
    const [a, b] = v;
    v[0] = a * cd - b * sd;
    v[1] = a * sd + b * cd;
  }
  return [[0, 1].map(k => u[k] * c - v[k] * s), [0, 1].map(k => u[k] * s + v[k] * c)];
}

/** A representative Jones field for the polarised part only. The common phase is arbitrary. */
export function field(s) {
  checkState(s);
  const power = Math.hypot(s[1], s[2], s[3]);
  if (power === 0) return [[0, 0], [0, 0]];
  // Reconstruct the smaller component from the coherence to avoid subtracting near-equal powers.
  const large = Math.sqrt(power) * Math.sqrt((1 + Math.abs(s[1]) / power) / 2);
  const small = Math.hypot(s[2], s[3]) / (2 * large);
  const [x, y] = s[1] >= 0 ? [large, small] : [small, large];
  const phase = Math.atan2(s[3], s[2]);
  return [[x, 0], [y * Math.cos(phase), y * Math.sin(phase)]];
}

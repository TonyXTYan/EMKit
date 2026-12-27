// Split at the source projection. Reflect each piece into the first quadrant
// so every pair of rays has a nonnegative dot product.
function pieces(lo, hi, width) {
  if (hi <= 0) return [[-hi, -lo, width]];
  if (lo >= 0) return [[lo, hi, width]];
  return [[0, -lo, -lo], [0, hi, hi]];
}

// Scale each ray independently. Even the length of a finite ray can overflow.
function ray(u, v, d) {
  const scale = Math.max(u, v, d);
  const x = u / scale, y = v / scale, z = d / scale;
  const length = Math.sqrt(x * x + y * y + z * z);
  return { x: x / length, y: y / length, z: z / length, scale, length };
}

function dot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

// Accumulate angles in units of 2⁻¹⁹² steradians until the final sum. Otherwise
// several individually unrepresentable pieces can lose a nonzero total.
// Multiplying by a power of two leaves normal significands unchanged.
const boost = 2 ** 64, angleScale = boost ** 3;

function scaledRatio(value, ray) {
  const ratio = ray.scale < 1 ? value * boost / ray.scale : value / (ray.scale / boost);
  return ratio / ray.length;
}

function scaledAngle(determinant, denominator) {
  // For x < 2⁻³² the relative correction to atan(x) ≈ x is at most x²/3.
  if (determinant < angleScale * 2 ** -32) return 2 * determinant / denominator;
  return 2 * angleScale * Math.atan2(determinant / angleScale, denominator);
}

function quadrant(d, u0, u1, v0, v1, du, dv) {
  const a = ray(u0, v0, d), b = ray(u1, v0, d);
  const c = ray(u0, v1, d), e = ray(u1, v1, d);

  // Split along BC. Van Oosterom & Strackee's triangle formula
  // (doi:10.1109/TBME.1983.325207) uses 2 atan2(det, 1 + sum of pairwise dots).
  // Before normalisation both determinant magnitudes are d Δu Δv. Factor
  // them into bounded ratios instead of subtracting nearly parallel vectors.
  const area = scaledRatio(du, b) * scaledRatio(dv, c);
  const base = 1 + dot(b, c);
  return scaledAngle(scaledRatio(d, a) * area, base + dot(a, b) + dot(a, c))
       + scaledAngle(scaledRatio(d, e) * area, base + dot(e, b) + dot(e, c));
}

/**
 * Signed solid angle in steradians of a rectangular face seen from a point.
 * All lengths use the same units. Distance is (face − source) dotted with
 * the outward unit normal. Bounds use orthonormal in-plane axes with the
 * projected source at the origin. A source on the closed face is singular.
 */
export function rectangleSolidAngle(distance, u0, u1, v0, v1) {
  if (![distance, u0, u1, v0, v1].every(Number.isFinite)) {
    throw new TypeError("Distance and rectangle bounds must be finite numbers");
  }
  if (!(u0 < u1 && v0 < v1)) throw new RangeError("Rectangle bounds must increase strictly");
  return projectedAngle(distance, u0,u1,v0,v1, u1-u0,v1-v0);
}

// For a distant source, subtracting its projection from both ends can
// round them to the same number. Carry the original box widths into the
// triangle determinants. Split a straddling interval before using its width.
export function projectedAngle(distance, u0,u1,v0,v1, width,height) {
  if (distance === 0) {
    if (u0 <= 0 && 0 <= u1 && v0 <= 0 && 0 <= v1) {
      throw new RangeError("Point source lies on the rectangle");
    }
    return 0;
  }
  const us = pieces(u0, u1, width), vs = pieces(v0, v1, height);
  let angle = 0;
  for (const [a, b, du] of us) {
    for (const [c, e, dv] of vs) angle += quadrant(Math.abs(distance), a, b, c, e, du, dv);
  }
  angle /= angleScale;
  if (angle === 0) throw new RangeError("Solid angle below the numeric range");
  return Math.sign(distance) * Math.min(angle, 2 * Math.PI);
}

// Adapted from TonyXTYan/GRKit at 0a15a86, grkit-metric/src/kerr_newman.rs
// and grkit-metric/tests/metric_algebra.rs. Copyright (c) 2026 Tony Yan, MIT licence.
// See docs/maxwell.md for the coordinate domain, signs and normalisation.

const indices = [0, 1, 2, 3];

function matrix(entry) {
  return indices.map(i => indices.map(j => entry(i, j)));
}

function checkMatrix(value, name) {
  if (!Array.isArray(value) || value.length !== 4 || indices.some(i =>
    !Array.isArray(value[i]) || value[i].length !== 4 ||
    indices.some(j => !Number.isFinite(value[i][j])))) {
    throw new TypeError(`${name} must be a 4×4 array of finite numbers`);
  }
}

function finite(x) {
  if (!Number.isFinite(x)) throw new RangeError("Tensor calculation exceeded the numeric range");
  return x === 0 ? 0 : x; // Keep genuine zeros independent of the charge sign.
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
}

/** Exterior derivative F = dA given derivatives[μ][ν] = ∂μ Aν in a coordinate basis. */
export function fieldTensor(derivatives) {
  checkMatrix(derivatives, "derivatives");
  return matrix((i, j) => finite(derivatives[i][j] - derivatives[j][i]));
}

/** Return covariant Maxwell stress–energy T and F_ab F^ab in the −+++ convention. */
export function maxwellStress(field, metric, inverse) {
  checkMatrix(field, "field");
  checkMatrix(metric, "metric");
  checkMatrix(inverse, "inverse");
  for (const i of indices) {
    for (const j of indices) {
      if (field[i][j] !== -field[j][i]) throw new RangeError("field must be antisymmetric");
      if (metric[i][j] !== metric[j][i] || inverse[i][j] !== inverse[j][i]) {
        throw new RangeError("metric and inverse must be symmetric");
      }
      const residual = finite(dot(metric[i], inverse[j])) - (i === j ? 1 : 0);
      // Off-diagonal terms can carry units (e.g. t against φ). Allow for
      // round-off in their cancellation when the length scale changes.
      const scale = i === j ? 0 : Math.max(...indices.map(k => Math.abs(metric[i][k] * inverse[j][k])));
      if (Math.abs(residual) > 1e-10 + 16 * Number.EPSILON * scale) {
        throw new RangeError("Inconsistent or ill-conditioned metric and inverse");
      }
    }
  }

  // Raise the last index only. The metric trace of P_ij = F_ik F_j^k is F_ab F^ab.
  const raised = matrix((i, j) => dot(field[i], inverse[j]));
  const product = matrix((i, j) => dot(field[i], raised[j]));
  let invariant = 0;
  for (const i of indices) invariant += dot(inverse[i], product[i]);
  finite(invariant);
  // Use one triangle to preserve the exact symmetry of T through rounding.
  const stress = matrix((i, j) => {
    const p = i <= j ? product[i][j] : product[j][i];
    return finite((p - metric[i][j] * (invariant / 4)) / (4 * Math.PI));
  });
  return { stress, invariant };
}

/**
 * Kerr–Newman in Boyer–Lindquist (t,r,θ,φ), G = c = 1.
 * mass M, spin a = J/M, charge Q and radius r are lengths. θ is in radians.
 */
export function kerrNewman({ mass, spin: a, charge, r, theta }) {
  if (![mass, a, charge, r, theta].every(Number.isFinite)) {
    throw new TypeError("mass, spin, charge, r and theta must be finite numbers");
  }
  if (mass < 0 || r <= 0) throw new RangeError("Require mass ≥ 0 and r > 0");
  if (theta <= 0 || theta >= Math.PI) throw new RangeError("Require 0 < theta < π, away from the axis");

  const sin = Math.sin(theta);
  const cos = theta === Math.PI / 2 ? 0 : Math.cos(theta);
  const sin2 = sin * sin;
  const r2 = r * r;
  const a2 = a * a;
  const ac2 = a2 * cos * cos;
  const sigma = finite(r2 + ac2);
  const radial = r2 + a2;
  const twiceMr = 2 * mass * r;
  const q2 = charge * charge;
  const delta = finite(radial - twiceMr + q2);
  // Reject both horizons even when a rounded root gives a tiny nonzero Δ.
  if (Math.abs(delta) <= 64 * Number.EPSILON * (radial + twiceMr + q2)) {
    throw new RangeError("At or too close to a Boyer–Lindquist horizon");
  }

  const wOverSigma = finite((twiceMr - q2) / sigma);
  const azimuthal = radial + a2 * wOverSigma * sin2;
  const gtPhi = finite(-a * wOverSigma * sin2);
  const metric = [
    [wOverSigma - 1, 0, 0, gtPhi],
    [0, finite(sigma / delta), 0, 0],
    [0, 0, sigma, 0],
    [gtPhi, 0, 0, finite(azimuthal * sin2)],
  ];
  // The determinant of the (t,φ) block is −Δ sin²θ. No division by g_tt.
  const inverseTPhi = finite(-a * wOverSigma / delta);
  const inverse = [
    [finite(-azimuthal / delta), 0, 0, inverseTPhi],
    [0, finite(delta / sigma), 0, 0],
    [0, 0, finite(1 / sigma), 0],
    [inverseTPhi, 0, 0, finite((1 - wOverSigma) / delta / sin2)],
  ];

  // A = −f (dt − a sin²θ dφ). Only r and θ derivatives survive.
  const f = finite(charge * r / sigma);
  const potential = [finite(-f), 0, 0, finite(f * a * sin2)];
  const drAt = charge / sigma * ((r2 - ac2) / sigma);
  const angular = 2 * f * sin * cos;
  const field = fieldTensor([
    [0, 0, 0, 0],
    [finite(drAt), 0, 0, finite(-a * sin2 * drAt)],
    [finite(-angular * (a2 / sigma)), 0, 0, finite(angular * a * (radial / sigma))],
    [0, 0, 0, 0],
  ]);
  return { potential, field, metric, inverse, ...maxwellStress(field, metric, inverse) };
}

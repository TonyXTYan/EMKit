// Internal RK4 kernel for the plane-wave second-harmonic power calculation.
// The caller validates parameters and bounds the step count.
const { cos, sin } = Math;

/** Normalised complex amplitudes [Re a₁, Im a₁, Re a₂, Im a₂] at z/L = 1. */
export function integrateDoubling(strength, missing, steps) {
  const h = 1 / steps;
  // Δk = k₂ − 2k₁ − grating; missing = Δk L and z is distance in units of L.
  // With exp(i(kz − ωt)): a₁' = i g a₁* a₂ e^{+i missing z}, a₂' = i g a₁² e^{−i missing z}.
  const slope = (z, [a, b, u, v]) => {
    const [c, s] = [cos(missing * z), sin(missing * z)];
    const [r, i] = [u * c - v * s, v * c + u * s]; // a₂ e^{+iΔz}
    const [x, y] = [a * a - b * b, 2 * a * b]; // a₁²
    return [-strength * (a * i - b * r), strength * (a * r + b * i), strength * (x * s - y * c), strength * (x * c + y * s)];
  };
  let a = [1, 0, 0, 0];
  for (let j = 0; j < steps; j++) {
    const z = j * h;
    const add = (k, by) => a.map((v, m) => v + by * k[m]);
    const k1 = slope(z, a);
    const k2 = slope(z + h / 2, add(k1, h / 2));
    const k3 = slope(z + h / 2, add(k2, h / 2));
    const k4 = slope(z + h, add(k3, h));
    a = a.map((v, m) => v + (h * (k1[m] + 2 * k2[m] + 2 * k3[m] + k4[m])) / 6);
  }
  return a;
}

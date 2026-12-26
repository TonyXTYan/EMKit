// Classical crystal optics, adapted from TonyXTYan/QMKit, js/crystals.js at f33b0c1.
// Copyright (c) 2026 Tony Yan, MIT licence. See docs/crystals.md for conventions, evidence and limits.
//
// Lengths are in micrometres, times in femtoseconds, angular frequencies in rad/fs, angles in radians and temperatures in °C.
// In the laboratory frame light runs along z. An optic axis lies in the plane of x and z, and `angle` is between it and z.

/** The speed of light, in micrometres per femtosecond. */
export const LIGHT = 0.299792458;
const TWO_PI = 2 * Math.PI;

function finite(v, name) {
  if (!Number.isFinite(v)) throw new RangeError(`${name} must be finite`);
  return v;
}

function positive(v, name) {
  if (finite(v, name) <= 0) throw new RangeError(`${name} must be above 0`);
  return v;
}

function nonnegative(v, name) {
  if (finite(v, name) < 0) throw new RangeError(`${name} cannot be negative`);
}

/** Between a wavelength in vacuum and its angular frequency, either way. */
export const turn = (v) => (TWO_PI * LIGHT) / positive(v, "Wavelength or angular frequency");

const { cos, exp, sin, sqrt } = Math;
const square = (v) => v * v;

// --- what is measured of each crystal ---------------------------------------------------------------------------------------------
/** n² = a + b/(λ² − c) + … for each `[b, c]`. */
const poles = (a, ...list) => (s) => list.reduce((sum, [b, c]) => sum + b / (s - c), a);
/** The same from terms printed as b λ²/(λ² − c). */
const sellmeier = (a, ...list) => poles(list.reduce((sum, [b]) => sum + b, a), ...list.map(([b, c]) => [b * c, c]));
/** Gayer's temperature-dependent coefficients. */
const gayer = ([a1, a2, a3, a4, a5, a6], [b1, b2, b3, b4]) => (s, T) => {
  const f = (T - 24.5) * (T + 570.82);
  return a1 + b1 * f + (a2 + b2 * f) / (s - square(a3 + b3 * f)) + (a4 + b4 * f) / (s - a5 * a5) - a6 * s;
};
/** Emanueli and Arie's temperature correction uses two polynomials in 1/λ. */
const warm = (first, second) => (l, T) => {
  const [t, x] = [T - 25, 1 / l];
  const at = (a) => a[0] + x * (a[1] + x * (a[2] + x * a[3]));
  return 1e-6 * t * at(first) + 1e-8 * t * t * at(second);
};
const freeze = (o) => {
  for (const v of Object.values(o)) if (v && typeof v === "object") freeze(v);
  return Object.freeze(o);
};
/**
 * The crystals. `square` has n² of each polarisation against λ² (and T), `shift` what warmth adds to n. `from` and `to` bound the wavelengths that were
 * measured. `types` names the polarisations of pump, signal and idler, and `d`, in pm/V, the coefficient that joins them where the light runs along a
 * principal axis. `grows` is the thermal expansion along the light, for the poling.
 */
export const crystals = freeze({
  bbo: {
    name: "BBO", formula: "β-BaB₂O₄", from: 0.188, to: 5.2,
    square: {
      o: sellmeier(1, [0.90291, 0.003926], [0.83155, 0.018786], [0.76536, 60.01]),
      e: sellmeier(1, [1.151075, 0.007142], [0.21803, 0.02259], [0.656, 263]),
    },
    types: { I: ["e", "o", "o"], II: ["e", "e", "o"] },
    source: "Tamošauskas et al., Opt. Mater. Express 8, 1410 (2018)",
  },
  kdp: {
    name: "KDP", formula: "KH₂PO₄", from: 0.214, to: 1.53,
    square: {
      o: (s) => sellmeier(2.259276, [13.00522, 400])(s) + 0.01008956 / (s - 0.0129426),
      e: (s) => sellmeier(2.132668, [3.2279924, 400])(s) + 0.008637494 / (s - 0.012281),
    },
    types: { I: ["e", "o", "o"], II: ["e", "e", "o"] },
    source: "Zernike, J. Opt. Soc. Am. 54, 1215 (1964)",
  },
  ktp: {
    name: "KTP", formula: "KTiOPO₄", from: 0.43, to: 3.54, poled: true, coldest: 20, hottest: 150,
    square: {
      x: poles(3.291, [0.0414, 0.03978], [9.35522, 31.45571]),
      y: poles(3.45018, [0.04341, 0.04597], [16.98825, 39.43799]),
      z: poles(4.59423, [0.06206, 0.04763], [110.80672, 86.12171]),
    },
    shift: {
      y: warm([6.2897, 6.3061, -6.0629, 2.6486], [-0.14445, 2.2244, -3.577, 1.347]),
      z: warm([9.9587, 9.9228, -8.9603, 4.101], [-1.1882, 10.459, -9.8136, 3.1481]),
    },
    grows: [6.7e-6, 1.1e-8],
    types: { 0: ["z", "z", "z"], II: ["y", "y", "z"] },
    d: { 0: 14.6, II: 3.7 },
    source: "Kato and Takaoka, Appl. Opt. 41, 5040 (2002); warmth: Emanueli and Arie, Appl. Opt. 42, 6661 (2003)",
  },
  mgln: {
    name: "MgO:LiNbO₃", formula: "LiNbO₃ with 5% MgO", from: 0.5, to: 4, poled: true, coldest: 20, hottest: 200,
    square: {
      o: gayer([5.653, 0.1185, 0.2091, 89.61, 10.85, 0.0197], [7.941e-7, 3.134e-8, -4.641e-9, -2.188e-6]),
      e: gayer([5.756, 0.0983, 0.202, 189.32, 12.52, 0.0132], [2.86e-6, 4.7e-8, 6.113e-8, 1.516e-4]),
    },
    grows: [1.54e-5, 5.3e-9],
    types: { 0: ["e", "e", "e"] },
    d: { 0: 25 },
    source: "Gayer et al., Appl. Phys. B 91, 343 (2008), with its erratum 94, 367 (2009)",
  },
});
const known = (name) => {
  if (!Object.hasOwn(crystals, name)) throw new RangeError(`crystals: "${name}" is not one of ${Object.keys(crystals).join(", ")}`);
  return crystals[name];
};

/** Recorded index-model provenance and domain for nominal wavelengths (µm) and temperature (°C).
 * These metadata describe the nominal inputs only. Temperature bounds come from the teaching lab.
 */
export function modelDomain(crystal, { wavelengths = [], temperature = null } = {}) {
  const { from, to, coldest, hottest, source } = known(crystal);
  const valid = wavelengths.every((v) => Number.isFinite(v) && v > 0);
  return {
    source, wavelengthRange: [from, to],
    wavelength: !valid ? "unavailable" : !wavelengths.length ? "unknown" : wavelengths.some((v) => v < from || v > to) ? "outside" : "within",
    temperatureRange: coldest === undefined ? null : [coldest, hottest],
    temperature: temperature === null ? "unknown" : !Number.isFinite(temperature) ? "unavailable" : coldest === undefined ? "unknown" : temperature < coldest || temperature > hottest ? "outside-lab" : "within-lab",
    temperatureFit: "unknown", uncertainty: null,
  };
}

/** The refractive index for light of one polarisation, `"o"` and `"e"` or `"x"`, `"y"` and `"z"`, at a wavelength in vacuum. */
export function index(crystal, polarisation, wavelength, temperature = 25) {
  const it = known(crystal);
  positive(wavelength, "Wavelength");
  finite(temperature, "Temperature");
  if (!Object.hasOwn(it.square, polarisation)) throw new RangeError(`${it.name} has the polarisations ${Object.keys(it.square).join(", ")}`);
  const of = it.square[polarisation];
  return sqrt(of(wavelength * wavelength, temperature)) + (it.shift?.[polarisation]?.(wavelength, temperature) ?? 0);
}

// --- a crystal as it is cut -------------------------------------------------------------------------------------------------------
/**
 * kz of a wave in a crystal with one optic axis, at an angle to z, for given kx and ky. For the ordinary wave it is √(k² − q²). For the other the root of
 * (k·a)²/n_o² + (k² − (k·a)²)/n_e² = (ω/c)², with `a` along the axis.
 */
function uniaxial(polarisation, no, ne, k0, angle) {
  if (polarisation === "o") {
    const all = square(no * k0);
    return (x, y) => sqrt(all - x * x - y * y);
  }
  const [s, c, flat] = [sin(angle), cos(angle), 1 / (ne * ne)];
  const by = 1 / (no * no) - flat;
  const A = c * c * by + flat;
  const [Bx, Cx] = [s * c * by, s * s * by + flat];
  return (x, y) => {
    const b = Bx * x;
    return (sqrt(b * b - A * (Cx * x * x + flat * y * y - k0 * k0)) - b) / A;
  };
}
/** Fresnel's equation for kz² near crystal x. Lab (x,y,z) corresponds to crystal (z,y,x). */
function biaxial(polarisation, [nx, ny, nz], k0) {
  const [a, b, c, k2] = [nx * nx, ny * ny, nz * nz, k0 * k0];
  const way = polarisation === "z" ? 1 : -1; // the slower wave has the larger k
  const middle = k2 * a * (b + c);
  const last = k2 * k2 * a * b * c;
  return (x, y) => {
    const [z2, y2] = [x * x, y * y];
    const P = y2 + z2;
    const Q = b * y2 + c * z2;
    const B = Q + a * P - middle;
    const D = P * Q - k2 * (b * (a + c) * y2 + c * (a + b) * z2) + last;
    return sqrt((way * sqrt(Math.max(B * B - 4 * a * D, 0)) - B) / (2 * a));
  };
}

/** What `fallBy` needs for a wave with one optic axis. */
function uniaxialFall(polarisation, no, ne, k0, angle) {
  if (polarisation === "o") return [0, 1, 1, 0, no * k0, 1, 0, 0];
  const [s, c, flat] = [sin(angle), cos(angle), 1 / (ne * ne)];
  const by = 1 / (no * no) - flat;
  const A = c * c * by + flat;
  return [0, flat / (no * no), A * flat, s * c * by, sqrt(A) * k0, 1 / A, 0, 0];
}
/** And with three indices. */
function biaxialFall(polarisation, [nx, ny, nz], k0) {
  const [a, b, c] = [nx * nx, ny * ny, nz * nz];
  const way = polarisation === "z" ? 1 : -1;
  return [1, k0 * k0 * a * (c - b), a - b, a - c, (a + b) / (2 * a), (a + c) / (2 * a), way / (2 * a), k0 * sqrt(polarisation === "z" ? c : b)];
}
/**
 * kz(0, 0) − kz(x, y) from the eight numbers that `Cut.fall` gives.
 * Rationalising the difference of square roots avoids cancellation near the axis.
 */
export function fallBy(v, x, y) {
  const [xx, yy] = [x * x, y * y];
  if (v[0] === 0) {
    const t = v[1] * xx + v[2] * yy;
    return (t / (v[4] + sqrt(v[4] * v[4] - t)) + v[3] * x) * v[5];
  }
  const [F, G] = [v[2] * yy, v[3] * xx];
  const more = 2 * v[1] * (F - G) - (F + G) * (F + G);
  const w = (v[6] * more) / (Math.abs(v[1]) + sqrt(Math.max(v[1] * v[1] - more, 0))) + v[4] * yy + v[5] * xx;
  return w / (v[7] + sqrt(v[7] * v[7] - w));
}
/** Those numbers for x and y in another unit, `by` of the old ones to one of it, which may be negative. */
export const scaled = ([kind, a, b, c, d, e, f, g], by) => (kind ? [kind, a, b * by * by, c * by * by, d * by * by, e * by * by, f, g] : [kind, a * by * by, b * by * by, c * by, d, e, f, g]);

function checkMode(material, polarisation) {
  const modes = material.square.o ? ["o", "e"] : ["y", "z"];
  if (!modes.includes(polarisation)) throw new RangeError(`Expected a propagating polarisation in ${modes.join(", ")}`);
}

// Bare collinear wave-vector difference, with p and s in rad/fs.
function collinear(it, p, s) {
  return it.k(it.pump, p) - it.k(it.signal, s) - it.k(it.idler, p - s);
}

// A sign change of the preferred grating order is not a phase-matching root.
function matchingResidual(it, p, s) {
  const delta = collinear(it, p, s);
  return it.grating ? Math.abs(delta) - it.grating : delta;
}

/** A crystal that has been cut, poled and brought to a temperature. `cut()` makes one. */
export class Cut {
  constructor({ crystal, type, angle = Math.PI / 2, period = Infinity, temperature = 25 }) {
    const it = known(crystal);
    if (!Object.hasOwn(it.types, type)) throw new RangeError(`crystals: ${it.name} has the types ${Object.keys(it.types).join(", ")} here, not "${type}"`);
    finite(angle, "Angle");
    finite(temperature, "Temperature");
    if (period !== Infinity) positive(period, "Poling period");
    Object.assign(this, { crystal, type, angle, period, temperature, of: it });
    [this.pump, this.signal, this.idler] = it.types[type];
    const [a, b] = it.grows ?? [0, 0];
    const t = temperature - 25;
    /** 2π over the poling period as it is at this temperature. */
    this.grating = Number.isFinite(period) ? TWO_PI / (period * (1 + a * t + b * t * t)) : 0;
  }
  /** Says what kz is for each kx and ky, for one polarisation and angular frequency. Lengths are in µm, so all are in 1/µm. */
  wave(polarisation, omega) {
    checkMode(this.of, polarisation);
    const n = (p) => index(this.crystal, p, turn(omega), this.temperature);
    const k0 = omega / LIGHT;
    return this.of.square.o ? uniaxial(polarisation, n("o"), n("e"), k0, this.angle) : biaxial(polarisation, ["x", "y", "z"].map(n), k0);
  }
  /** Eight numbers from which `fallBy` says how much kz falls short of its value straight ahead. */
  fall(polarisation, omega) {
    checkMode(this.of, polarisation);
    const n = (p) => index(this.crystal, p, turn(omega), this.temperature);
    const k0 = omega / LIGHT;
    return this.of.square.o ? uniaxialFall(polarisation, n("o"), n("e"), k0, this.angle) : biaxialFall(polarisation, ["x", "y", "z"].map(n), k0);
  }
  /** k along z, for light that runs straight through. */
  k(polarisation, omega) {
    checkMode(this.of, polarisation);
    // Along a principal axis, and for the ordinary wave, that is the index itself
    if (this.of.square.x || polarisation === "o") return (index(this.crystal, polarisation, turn(omega), this.temperature) * omega) / LIGHT;
    return this.wave(polarisation, omega)(0, 0);
  }
  /** The index that such light sees. */
  index(polarisation, wavelength) {
    const omega = turn(wavelength);
    return (this.k(polarisation, omega) * LIGHT) / omega;
  }
  /** The group index c dk/dω by fourth-order differences. */
  groupIndex(polarisation, wavelength) {
    const omega = turn(wavelength);
    const h = 1e-3 * omega;
    const k = (i) => this.k(polarisation, omega + i * h);
    return (LIGHT * (8 * (k(1) - k(-1)) - (k(2) - k(-2)))) / (12 * h);
  }
  /** d²k/dω² in fs²/µm, by which pulses spread. */
  dispersion(polarisation, wavelength) {
    const omega = turn(wavelength);
    const h = 4e-3 * omega;
    const k = (i) => this.k(polarisation, omega + i * h);
    return (16 * (k(1) + k(-1)) - (k(2) + k(-2)) - 30 * k(0)) / (12 * h * h);
  }
  /** The signed angle between energy flow and k, with tangent −∂kz/∂kx. */
  walkOff(polarisation, wavelength) {
    const at = this.wave(polarisation, turn(wavelength));
    const h = 1e-3 * at(0, 0);
    return Math.atan(-(at(h, 0) - at(-h, 0)) / (2 * h));
  }
  /** The sign of the first poling order near the specified wavelengths, or 0 without poling. */
  order(pump, signal = 2 * pump) {
    const [p, s] = [turn(pump), turn(signal)];
    if (p <= s) throw new RangeError("The pump frequency must exceed the signal frequency");
    if (!this.grating) return 0;
    return collinear(this, p, s) < 0 ? -1 : 1;
  }
  /**
   * Longitudinal mismatch k_pump − k_signal − k_idler − order·grating, in 1/µm.
   * Frequencies are angular. The two transverse wave vectors sum to the pump's.
   * Hold the collinear grating order for this frequency pair fixed as the angles vary.
   */
  mismatch(pump, signal, [x, y] = [0, 0], other = [-x, -y]) {
    const axial = collinear(this, pump, signal);
    const grating = axial < 0 ? -this.grating : this.grating;
    if (x === 0 && y === 0 && other[0] === 0 && other[1] === 0) return axial - grating;
    const p = this.wave(this.pump, pump)(x + other[0], y + other[1]);
    return p - this.wave(this.signal, signal)(x, y) - this.wave(this.idler, pump - signal)(...other) - grating;
  }
}
export const cut = (options) => new Cut(options);

/** The angle outside the crystal of light with this much sideways wave vector, which the flat face keeps. NaN if it cannot leave. */
export const outside = (sideways, omega) => Math.asin((finite(sideways, "Transverse component") * LIGHT) / positive(omega, "Angular frequency"));
/** And back. */
export const sideways = (angle, omega) => (positive(omega, "Angular frequency") * sin(finite(angle, "Angle"))) / LIGHT;

// --- phase matching ---------------------------------------------------------------------------------------------------------------
/** All roots of f between a and b that a walk of n steps can tell apart. */
function roots(f, a, b, n = 200) {
  const out = [];
  let [x, y] = [a, f(a)];
  for (let i = 1; i <= n; i++) {
    const [u, v] = [a + ((b - a) * i) / n, f(a + ((b - a) * i) / n)];
    if (y === 0) out.push(x);
    else if (y * v < 0) {
      let [low, high] = [x, u];
      for (let j = 0; j < 60; j++) {
        const m = (low + high) / 2;
        if (f(m) * y > 0) low = m;
        else high = m;
      }
      out.push((low + high) / 2);
    }
    [x, y] = [u, v];
  }
  if (y === 0) out.push(x);
  return out;
}
/** First optic-axis angle found for collinear phase matching, or null. Wavelengths are in vacuum. */
export function matchAngle(options, { pump, signal = 2 * pump }) {
  const [p, s] = [turn(pump), turn(signal)];
  return roots((angle) => matchingResidual(cut({ ...options, angle }), p, s), 0.01, Math.PI / 2, 60)[0] ?? null;
}
/** The poling period, as it is at 25 °C, that does the same. */
export function matchPeriod(options, { pump, signal = 2 * pump }) {
  const bare = cut({ ...options, period: Infinity });
  const missing = Math.abs(bare.mismatch(turn(pump), turn(signal)));
  const unit = cut({ ...options, period: 1 });
  return unit.grating / missing;
}
/** First matching temperature found in the recorded lab range, or null. */
export function matchTemperature(options, { pump, signal = 2 * pump }) {
  const { coldest, hottest } = known(options.crystal);
  const [p, s] = [turn(pump), turn(signal)];
  if (coldest === undefined) return null;
  return roots((temperature) => matchingResidual(cut({ ...options, temperature }), p, s), coldest, hottest, 40)[0] ?? null;
}

// --- how sharply it has to match --------------------------------------------------------------------------------------------------
const sinc = (x) => (Math.abs(x) < 1e-4 ? 1 - (x * x) / 6 : sin(x) / x);
/**
 * The normalised amplitude is sin(x)/x with x = Δk·length/2 for a uniform crystal.
 * A Gaussian with the same second moment gives exp(−x²/6).
 */
export function matching(x, profile = "even") {
  finite(x, "Half the phase mismatch");
  if (profile === "gauss") return exp((-x * x) / 6);
  if (profile === "even") return sinc(x);
  throw new RangeError("Expected an even or gauss matching profile");
}

const VACUUM = 8.8541878128e-12;
const C = LIGHT * 1e9;

// These synchronous calculations cannot respond to cancellation during the loop.
function checkSteps(steps) {
  if (!Number.isSafeInteger(steps) || steps > 1_000_000) {
    throw new RangeError("Integration requires a finite step count of at most 1,000,000");
  }
}

function checkDoubling(it, fundamental, length, d) {
  if (it.signal !== it.idler) throw new RangeError("Doubling requires type 0 or I");
  positive(fundamental, "Fundamental wavelength");
  nonnegative(length, "Length");
  if (!Number.isFinite(d) || d < 0) throw new RangeError(`Supply a finite non-negative d in pm/V for ${it.of.name}`);
}

/**
 * The fraction of incident power converted to its second harmonic.
 * Monochromatic plane waves with depletion, no absorption. The input intensity is in W/cm².
 * An explicit d in pm/V includes all polarisation and poling factors.
 */
export function double(it, { fundamental, length, intensity, d = it.of.d?.[it.type] * (it.grating ? 2 / Math.PI : 1) }) {
  checkDoubling(it, fundamental, length, d);
  nonnegative(intensity, "Intensity");
  const half = fundamental / 2;
  const [n1, n2] = [it.index(it.signal, fundamental), it.index(it.pump, half)];
  const missing = it.mismatch(turn(half), turn(fundamental)) * length;
  // The converted fraction at perfect matching is tanh²(strength).
  const strength = sqrt((8 * Math.PI ** 2 * square(d * 1e-12 * length * 1e-6) * intensity * 1e4) / (VACUUM * C * n1 * n1 * n2 * square(fundamental * 1e-6)));
  const steps = Math.ceil(60 + 12 * (strength + Math.abs(missing)));
  checkSteps(steps);
  const h = 1 / steps;
  // a₁' = i g a₁* a₂ e^{−iΔz}, a₂' = i g a₁² e^{iΔz}, with |a₁|² + |a₂|² = 1
  const slope = (z, [a, b, u, v]) => {
    const [c, s] = [cos(missing * z), sin(missing * z)];
    const [r, i] = [u * c + v * s, v * c - u * s]; // a₂ e^{−iΔz}
    const [x, y] = [a * a - b * b, 2 * a * b]; // a₁²
    return [-strength * (a * i - b * r), strength * (a * r + b * i), -strength * (x * s + y * c), strength * (x * c - y * s)];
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
  return a[2] * a[2] + a[3] * a[3];
}

/**
 * Boyd and Kleinman's h (J. Appl. Phys. 39, 3597), without absorption or walk-off and with the focus in the middle.
 * `sharp` is length over twice the Rayleigh length in the crystal. `miss` is −Δk times the Rayleigh length.
 */
export function focusing(sharp, miss = 0) {
  nonnegative(sharp, "Focusing parameter");
  finite(miss, "Mismatch");
  if (sharp === 0) return 0;
  // The integral of e^{i miss τ}/(1 + iτ) over the crystal is real, since its two halves are each other's conjugates. With τ = sinh v it is smooth near the focus and far from it
  const end = Math.asinh(sharp);
  const steps = 2 * Math.ceil(24 + 12 * end + 4 * Math.abs(miss) * sharp);
  checkSteps(steps);
  const h = end / steps;
  let sum = 0;
  for (let j = 0; j <= steps; j++) {
    const t = Math.sinh(j * h);
    sum += ((j === 0 || j === steps ? 1 : j % 2 ? 4 : 2) * (cos(miss * t) + t * sin(miss * t))) / Math.cosh(j * h);
  }
  return square((sum * h) / 3) / sharp;
}
/**
 * Average the plane-wave result over a round Gaussian beam. The undepleted estimate is `weak`.
 * ∫₀¹ tanh²(S√u) du = 1 − 2 tanh(S)/S + 2 ln cosh(S)/S² with S² = 2·weak.
 */
export function given(weak) {
  nonnegative(weak, "Undepleted conversion");
  if (weak < 1e-3) return weak - (8 / 9) * weak * weak;
  if (weak > Number.MAX_VALUE / 2) return 1; // 2·weak would overflow and the correction is below binary64 resolution.
  const s = sqrt(2 * weak);
  return 1 - (2 * Math.tanh(s)) / s + (2 * (s + Math.log1p(exp(-2 * s)) - Math.LN2)) / (s * s);
}
/**
 * A monochromatic Gaussian beam with power in W and a 1/e² intensity radius in µm at the centre of the crystal.
 * `weak` neglects depletion, `share` estimates the depleted fraction and `inside` is peak intensity in W/cm².
 * For types 0 and I along a principal axis. The depletion correction is approximate for tight focusing.
 */
export function doubleBeam(it, { fundamental, length, waist, power, d = it.of.d?.[it.type] * (it.grating ? 2 / Math.PI : 1) }) {
  checkDoubling(it, fundamental, length, d);
  positive(waist, "Waist");
  nonnegative(power, "Power");
  const half = fundamental / 2;
  const [n1, n2] = [it.index(it.signal, fundamental), it.index(it.pump, half)];
  const rayleigh = (Math.PI * n1 * waist * waist) / fundamental; // µm, in the crystal
  const [sharp, miss] = [length / (2 * rayleigh), -it.mismatch(turn(half), turn(fundamental)) * rayleigh];
  const weak = (16 * Math.PI ** 2 * square(d * 1e-12) * length * 1e-6 * power * focusing(sharp, miss)) / (VACUUM * C * n1 * n2 * (fundamental * 1e-6) ** 3);
  return { share: given(weak), weak, sharp, miss, inside: (2 * power) / (Math.PI * square(waist * 1e-4)) };
}

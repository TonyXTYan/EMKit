// Passive, local, scalar electric dispersion. SI, exp(+iωt).
// See docs/materials.md for the causal kernel and singular cases.
import { div, sinc } from "./waves.js";

function checkOscillator(o) {
  if (!o || !Number.isFinite(o.omega0) || o.omega0 < 0 ||
      !Number.isFinite(o.gamma) || o.gamma < 0 ||
      !Number.isFinite(o.strength) || o.strength <= 0)
    throw new RangeError("Expected nonnegative resonance and damping and positive oscillator strength");
}

export function validateMaterial(material) {
  if (!material || !Number.isFinite(material.epsilonInf) || material.epsilonInf <= 0)
    throw new RangeError("Expected positive finite high-frequency relative permittivity");
  if (material.oscillators !== undefined) {
    if (!Array.isArray(material.oscillators)) throw new TypeError("Expected an oscillator array");
    for (const o of material.oscillators) checkOscillator(o);
  }
  return material;
}

function checked(x) {
  if (!Number.isFinite(x)) throw new RangeError("Material response exceeds numerical range");
  return x;
}

function evaluate({ epsilonInf, oscillators = [] }, omega) {
  if (!Number.isFinite(omega) || omega <= 0) throw new RangeError("Expected positive angular frequency");
  let re = epsilonInf, im = 0;
  for (const { omega0, gamma, strength } of oscillators) {
    const a = checked((omega0-omega)*(omega0+omega)), b = checked(gamma*omega);
    if (a === 0 && b === 0) throw new RangeError("Unresolved pole in material response");
    const [r,i] = div([strength,0],[a,b]);
    re += r;
    im += i;
  }
  return [checked(re),checked(im)];
}

/** Complex relative permittivity [real, imaginary] at positive ω in rad/s. */
export function permittivity(material, omega) {
  return evaluate(validateMaterial(material), omega);
}

/** Positive angular frequencies in user order. Interleaved binary64 output. */
export function sweepPermittivity(material, frequencies) {
  validateMaterial(material);
  if (!Array.isArray(frequencies) && !(frequencies instanceof Float64Array))
    throw new TypeError("Expected an array of angular frequencies");
  const out = new Float64Array(2*frequencies.length);
  for (let i = 0; i < frequencies.length; i++)
    out.set(evaluate(material,frequencies[i]),2*i);
  return out;
}

// Resonance splitting and positive decay rates. Use the product of the
// two decay rates to recover the slow one under strong overdamping.
function roots({ omega0, gamma }) {
  const half = gamma/2;
  const split = checked(Math.sqrt(Math.abs(omega0-half))*Math.sqrt(omega0+half));
  if (omega0 >= half) return { half, split, slow: half, fast: half };
  const fast = checked(half+split);
  return { half, split, slow: omega0*(omega0/fast), fast };
}

/** Both poles as [real, imaginary] in the complex ω plane. The causal
 * convention places damped poles above the real axis. A Drude pole at
 * zero remains on that axis, even with nonzero damping. */
export function poles(oscillator) {
  checkOscillator(oscillator);
  const { half, split, slow, fast } = roots(oscillator);
  if (oscillator.omega0 > half) return [[-split,half],[split,half]];
  return [[0,slow],[0,fast]];
}

/** Retarded susceptibility kernel χ(t) in s⁻¹, excluding ε∞ δ(t).
 * Convolve with E to obtain the sum of P/ε₀, starting from rest. */
export function impulseResponse(material, seconds) {
  validateMaterial(material);
  if (!Number.isFinite(seconds)) throw new RangeError("Expected finite time");
  if (seconds <= 0) return 0;
  let response = 0;
  for (const o of material.oscillators ?? []) {
    const { half, split, slow } = roots(o);
    const envelope = Math.exp(-slow*seconds);
    if (envelope === 0) continue;
    let shape;
    if (o.omega0 > half) shape = seconds*sinc(split*seconds);
    else if (split === 0) shape = seconds;
    else shape = -Math.expm1(-2*split*seconds)/(2*split);
    response += o.strength*(envelope*shape);
  }
  return checked(response);
}

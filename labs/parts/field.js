// A complex field as pixels: hue for its phase and brightness for its size, as everywhere in the kits, or its power in one colour.
import { phaseColour } from "../kit/colour.js";

const STEPS = 2048;
const encode = Uint8ClampedArray.from({ length: 4097 }, (_, i) => { const v = i / 4096; return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)); });
let wheel = null, warm = null;
/** Linear-light colours around the circle of phases, and from black through orange to white for a power from 0 to 1. */
const hues = () => (wheel ??= Array.from({ length: STEPS }, (_, i) => { const a = (2 * Math.PI * i) / STEPS; return phaseColour(Math.cos(a), Math.sin(a)); }));
const heat = () => (warm ??= Array.from({ length: STEPS }, (_, i) => { const v = i / (STEPS - 1); return [v ** 0.9 * 1.05, v ** 1.55 * 0.8, v ** 3.2 * 0.62]; }));

const WORK = { lowest: 0.4, low: 1.2, medium: 4, high: 12 }; // millions of steps that a picture may take to work out on each level
/**
 * Columns and rows of a field for a box of so many points: one for each pixel that the screen has there, or fewer where that would take too long. `work` is the steps that one of them
 * takes. It follows the level of the kit's quality.js, and while settings change under a hand it is quicker still. A still, which has no level, is the same everywhere.
 */
export function mesh({ level = null, moves = false, ratio = 2 }, w, h, work = 1) {
  const most = (level ? WORK[level] / (moves ? 4 : 1) : 1) * 1e6, full = level ? ratio * (moves ? 0.6 : 1) : 1.5;
  const by = Math.min(full, Math.sqrt(most / Math.max(1, w * h * work)));
  return [w, h].map((v) => Math.max(16, 4 * Math.round((v * by) / 4)));
}

/** Fills RGBA bytes from two arrays of the same order. `most` is the size that is drawn brightest. */
export function paint(data, re, im, most, phase) {
  const [ring, glow] = [hues(), heat()], turn = STEPS / (2 * Math.PI);
  for (let i = 0; i < re.length; i++) {
    const power = Math.min(1, (re[i] * re[i] + im[i] * im[i]) / (most * most));
    const [r, g, b] = phase ? ring[(Math.round(Math.atan2(im[i], re[i]) * turn) + STEPS) % STEPS] : glow[Math.round(power * (STEPS - 1))];
    const gain = phase ? power ** 0.75 : 1; // a little above the power itself, so that weak light beside the core is seen
    data[4 * i] = encode[Math.min(4096, Math.round(4096 * r * gain))];
    data[4 * i + 1] = encode[Math.min(4096, Math.round(4096 * g * gain))];
    data[4 * i + 2] = encode[Math.min(4096, Math.round(4096 * b * gain))];
    data[4 * i + 3] = 255;
  }
}

const mix = (a, b, s) => a.map((v, i) => v * (1 - s) + b[i] * s);
const [RED, WHITE, BLUE] = [[1, 0.13, 0.06], [0.86, 0.8, 0.84], [0.1, 0.3, 1]];
/** Linear-light colour of light that is redder or bluer than its middle, from −1 to 1. */
export const tint = (v) => (v < 0 ? mix(WHITE, RED, Math.min(1, -v)) : mix(WHITE, BLUE, Math.min(1, v)));
/** One pixel of a brightness from 0 to 1, in the warm colours or, with a tint from −1 to 1, in that. */
export function dot(data, i, level, colour = null) {
  const [r, g, b] = colour === null ? heat()[Math.round(level * (STEPS - 1))] : tint(colour), gain = colour === null ? 1 : level ** 0.85;
  data[4 * i] = encode[Math.min(4096, Math.round(4096 * r * gain))];
  data[4 * i + 1] = encode[Math.min(4096, Math.round(4096 * g * gain))];
  data[4 * i + 2] = encode[Math.min(4096, Math.round(4096 * b * gain))];
  data[4 * i + 3] = 255;
}

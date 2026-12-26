// First-order proton spectra. Areas count protons times molar parts, shifts are in ppm.
// See docs/spectrum.md for the assumptions and independent checks.

const names = ["singlet", "doublet", "triplet", "quartet", "quintet", "sextet", "septet"];

/** Name the splitting from n equivalent neighbouring spin-½ nuclei. */
export function multiplet(n) {
  if (!Number.isInteger(n) || n < 0 || n >= names.length) {
    throw new RangeError("n must be an integer from 0 to 6");
  }
  return names[n];
}

/** Components in descending chemical shift, preserving the original group index. */
export function lines(groups, mhz = 400) {
  if (!Number.isFinite(mhz) || mhz < 60 || mhz > 800) throw new RangeError("Expected 60–800 MHz");
  const result = [];
  for (const [group, { ppm, h, n, j, weight = 1 }] of groups.entries()) {
    multiplet(n);
    if (!Number.isFinite(ppm) || ppm < -1 || ppm > 15) throw new RangeError("Expected −1 to 15 ppm");
    if (!Number.isSafeInteger(h) || h < 1) throw new RangeError("Expected a positive proton count");
    if (!Number.isSafeInteger(weight) || weight < 1 || !Number.isSafeInteger(weight * h)) {
      throw new RangeError("Expected positive integer molar parts with a safe weighted count");
    }
    if (!Number.isFinite(j) || (n === 0 ? j !== 0 : j <= 0)) {
      throw new RangeError("Expected zero splitting for a singlet and positive splitting otherwise");
    }
    const spacing = j / mhz;
    let ways = 1;
    for (let k = 0; k <= n; k++) {
      result.push({ ppm: ppm + (n / 2 - k) * spacing, area: h * weight * ways / 2 ** n, group });
      ways = ways * (n - k) / (k + 1);
    }
  }
  return result.sort((a, b) => b.ppm - a.ppm);
}

function checkShift(ppm) {
  // The limits at either infinity give the baseline and total area.
  if (typeof ppm !== "number" || Number.isNaN(ppm)) throw new RangeError("Expected a shift in ppm");
}

/** Lorentzian lines of full width widthHz at half maximum, with no plotting cut-off. */
export function spectrum(groups, mhz = 400, widthHz = 1.2) {
  if (!Number.isFinite(widthHz) || widthHz < 0.2 || widthHz > 8) throw new RangeError("Expected 0.2–8 Hz");
  const components = lines(groups, mhz);
  const half = widthHz / (2 * mhz);
  return {
    lines: components,
    intensity(ppm) {
      checkShift(ppm);
      let sum = 0;
      for (const line of components) sum += line.area / ((ppm - line.ppm) ** 2 + half ** 2);
      return sum * half / Math.PI;
    },
    integral(ppm) {
      checkShift(ppm);
      let sum = 0;
      // atan2 avoids subtracting nearly equal angles in the high-ppm tail.
      for (const line of components) sum += line.area * Math.atan2(half, ppm - line.ppm);
      return sum / Math.PI;
    },
  };
}

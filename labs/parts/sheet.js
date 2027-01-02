// A curved sheet as pixels, smoothly coloured between its points. It is drawn from back to front, so that what lies behind shows through what is in front.

let deep = new Float32Array(0); // colours times their density, then the density
/**
 * Lays triangles over `rgba`, a picture of `width` by `height`. `points` holds five numbers for each point of the sheet: x and y in pixels, a value from −1 to 1, how much light falls
 * there, and how dense it is from 0 to 1. `faces` holds three places in it for each triangle, those at the back first. `shade` has red, green and blue for evenly spaced values from
 * −1 to 1, one after another. A pixel whose middle lies on an edge belongs to one of the two triangles there, so no seam shows.
 */
export function lay(rgba, width, height, points, faces, shade) {
  const count = 4 * width * height, half = (shade.length / 3 - 1) / 2;
  if (deep.length < count) deep = new Float32Array(count);
  else deep.fill(0, 0, count);
  const all = deep;
  for (let f = 0; f < faces.length; f += 3) {
    let a = 5 * faces[f], b = 5 * faces[f + 1], c = 5 * faces[f + 2], swap;
    if (points[b + 1] < points[a + 1]) { swap = a; a = b; b = swap; }
    if (points[c + 1] < points[a + 1]) { swap = a; a = c; c = swap; }
    if (points[c + 1] < points[b + 1]) { swap = b; b = c; c = swap; }
    const ax = points[a], ay = points[a + 1], bx = points[b], by = points[b + 1], cx = points[c], cy = points[c + 1];
    const first = Math.max(0, Math.ceil(ay - 0.5)), last = Math.min(height, Math.ceil(cy - 0.5));
    if (first >= last) continue;
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < 1e-9) continue;
    // Value, light and density change evenly over a triangle, so a step to the right adds the same each time.
    const a2 = points[a + 2], a3 = points[a + 3], a4 = points[a + 4], b2 = points[b + 2] - a2, b3 = points[b + 3] - a3, b4 = points[b + 4] - a4, c2 = points[c + 2] - a2, c3 = points[c + 3] - a3, c4 = points[c + 4] - a4;
    const [dq, dr] = [(cy - ay) / area, -(by - ay) / area];
    const d2 = (dq * b2 + dr * c2) * half, d3 = dq * b3 + dr * c3, d4 = dq * b4 + dr * c4, long = (cx - ax) / (cy - ay), upper = by > ay ? (bx - ax) / (by - ay) : 0, lower = cy > by ? (cx - bx) / (cy - by) : 0;
    for (let y = first; y < last; y++) {
      const v = y + 0.5, one = ax + long * (v - ay), two = v < by ? ax + upper * (v - ay) : bx + lower * (v - by);
      const from = Math.max(0, Math.ceil(Math.min(one, two) - 0.5)), to = Math.min(width, Math.ceil(Math.max(one, two) - 0.5));
      if (from >= to) continue;
      const u = from + 0.5 - ax, q = (u * (cy - ay) - (cx - ax) * (v - ay)) / area, r = ((bx - ax) * (v - ay) - u * (by - ay)) / area;
      let value = half + half * (a2 + q * b2 + r * c2) + 0.5, light = a3 + q * b3 + r * c3, own = a4 + q * b4 + r * c4;
      for (let k = 4 * (y * width + from), end = 4 * (y * width + to); k < end; k += 4) {
        const it = 3 * (value < 0 ? 0 : value > 2 * half ? 2 * half : value | 0), part = own < 0 ? 0 : own > 1 ? 1 : own, lit = light * part, rest = 1 - part;
        all[k] = shade[it] * lit + all[k] * rest;
        all[k + 1] = shade[it + 1] * lit + all[k + 1] * rest;
        all[k + 2] = shade[it + 2] * lit + all[k + 2] * rest;
        all[k + 3] = part + all[k + 3] * rest;
        value += d2;
        light += d3;
        own += d4;
      }
    }
  }
  for (let k = 0; k < count; k += 4) {
    const d = all[k + 3];
    if (d > 0) {
      const by = 1 / d;
      rgba[k] = all[k] * by;
      rgba[k + 1] = all[k + 1] * by;
      rgba[k + 2] = all[k + 2] * by;
    }
    rgba[k + 3] = 255 * d;
  }
}

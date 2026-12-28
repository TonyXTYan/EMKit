import { spectrum } from "../../js/spectrum.js";
import { disc, polyline, SANS } from "../kit/draw.js";

// δ increases to the left. Thin lines can be much narrower than a pixel.
// Include their centres and shoulders in the sampling grid at any field.
function trace(model, high, low, mhz, count) {
  const shifts = Array.from({ length: count + 1 }, (_, i) => high - i / count * (high - low));
  for (const { ppm } of model.lines) {
    for (let k = -12; k <= 12; k++) {
      const d = ppm + k * 0.25 / mhz;
      if (d > low && d < high) shifts.push(d);
    }
  }
  return shifts.sort((a, b) => b - a).map(ppm => [ppm, model.intensity(ppm)]);
}

// Space the labels out from each end and average the two layouts. Both
// respect the minimum gap, so their average does too. Bound each label by
// the space needed for its neighbours, even if every peak coincides.
function placeLabels(centres, gap, edge, end) {
  const order = centres.map((_, i) => i).sort((i, j) => centres[i] - centres[j]);
  const right = order.map(i => centres[i]);
  const left = [...right];
  const last = centres.length - 1;
  for (let i = 1; i <= last; i++) right[i] = Math.max(right[i], right[i - 1] + gap);
  for (let i = last - 1; i >= 0; i--) left[i] = Math.min(left[i], left[i + 1] - gap);
  const labels = [];
  order.forEach((index, i) => {
    const mean = (left[i] + right[i]) / 2;
    labels[index] = Math.max(edge + i * gap, Math.min(mean, end - (last - i) * gap));
  });
  return labels;
}

function geometry({ w, h, frame: { groups, reference } }) {
  const small = w < 560 || h < 120;
  const edge = small ? 43 : 54;
  const end = w - (small ? 17 : 32);
  const high = Math.max(3, Math.ceil(Math.max(...(reference ?? groups).map(g => g.ppm)) + 0.45));
  const x = ppm => edge + (end - edge) * (1 - ppm / high);
  const centres = groups.map(g => x(g.ppm));
  const gap = Math.min(small ? 42 : 66, (end - edge) / Math.max(1, groups.length - 1));
  const labels = placeLabels(centres, gap, edge, end);
  const size = Math.min(small ? 11 : 14, gap / 3);
  const top = small ? 29 : 45;
  const floor = h - (small ? 47 : 57);
  return { x, edge, high, small, top, floor, centres, labels, size };
}

function text(c, s, x, y, colour, size, align = "center") {
  c.textAlign = align;
  c.textBaseline = "middle";
  c.font = `${size}px ${SANS}`;
  c.fillStyle = colour;
  c.fillText(s, x, y);
}

export function drawSpectrum(c, state) {
  const { w, h, theme, params: { mhz, integrals }, frame: { groups, focus, reference } } = state;
  if (w < 90 || h < 85) return;
  const { x, high, small, top, floor, edge, centres, labels, size } = geometry(state);
  const [blue, amber] = theme.apart;
  const contrast = theme.name === "contrast";
  const height = floor - top;
  const model = spectrum(groups, mhz);
  const data = trace(model, high, 0, mhz, Math.ceil(2 * w));
  // Keep both axes and integral gain fixed while isolating either component.
  const full = reference ? spectrum(reference, mhz) : model;
  const background = reference ? trace(full, high, 0, mhz, Math.ceil(2 * w)) : data;
  const max = background.reduce((v, [, y]) => Math.max(v, y), 0);
  const y = v => floor - v / max * height * 0.94;
  const active = centres[focus];
  const band = Math.max(10, (x(0) - edge) * 0.11 / high);
  c.save();
  c.fillStyle = blue;
  c.globalAlpha = theme.light ? 0.09 : 0.11;
  c.fillRect(active - band, top - 4, band * 2, height + 4);
  c.restore();

  // The full sample's tallest line is 1, even when one component is isolated.
  // The integral overlay has its own gain and does not use this scale.
  const axisSize = small ? 12 : 14;
  const axis = theme.light ? theme.soft : theme.bar;
  c.save();
  c.translate(axisSize / 2 + 2, (floor + y(max)) / 2);
  c.rotate(-Math.PI / 2);
  text(c, "Relative intensity", 0, 0, theme.ink, axisSize);
  c.restore();
  text(c, "Chemical shift δ (ppm)", (edge + x(0)) / 2, h - axisSize, theme.ink, axisSize);
  polyline(c, [[edge, y(max)], [edge, floor]], axis, 1);
  for (let k = 0; k <= 4; k++) {
    const yy = y(max * k / 4);
    polyline(c, [[edge, yy], [x(0), yy]], k ? theme.line : axis, 1, k ? [2, 5] : []);
    if (k % 2 === 0) {
      polyline(c, [[edge - 4, yy], [edge, yy]], axis, 1);
      text(c, String(k / 4), edge - 8, yy, theme.soft, axisSize, "right");
    }
  }
  for (let i = 0; i <= high * 10; i++) {
    const xx = x(i / 10);
    const major = i % 10 === 0;
    if (major) {
      if (i !== high * 10) polyline(c, [[xx, top], [xx, floor]], theme.line, 0.8);
      text(c, String(i / 10), xx, floor + (small ? 17 : 20), theme.soft, axisSize);
    }
    polyline(c, [[xx, floor], [xx, floor + (major ? 7 : 3)]], axis, 1);
  }
  if (reference) {
    polyline(c, background.map(([d, v]) => [x(d), y(v)]), theme.rule, small ? 1.4 : 2);
  }
  if (integrals === "on") {
    const total = full.integral(-Infinity);
    const step = data.map(([d]) => [x(d), floor - height * (0.12 + 0.66 * model.integral(d) / total)]);
    polyline(c, step, amber, contrast ? 2 : small ? 1.4 : 1.9);
  }
  const curve = data.map(([d, v]) => [x(d), y(v)]);
  c.save();
  c.globalAlpha = 0.12;
  polyline(c, curve, blue, small ? 4 : 7);
  c.globalAlpha = 1;
  polyline(c, curve, blue, contrast ? 2.5 : small ? 1.45 : 2.2);
  c.restore();

  // Draw the selected leader last so another signal at the same shift never hides it.
  const mark = i => {
    const selected = i === focus;
    const tip = Math.min(...model.lines.filter(l => l.group === i).map(l => y(model.intensity(l.ppm))));
    const colour = selected ? blue : theme.soft;
    const base = small ? 19 : 29;
    polyline(c, [[labels[i], base], [centres[i], top - 3], [centres[i], tip - 5]], colour, 1, [2, 4]);
    text(c, groups[i].ppm.toFixed(2), labels[i], base / 2, selected ? blue : theme.ink, size);
    if (selected) disc(c, centres[i], tip, small ? 3 : 4, blue, theme.paper, 1);
  };
  for (let i = 0; i < groups.length; i++) if (i !== focus) mark(i);
  mark(focus);
}

function nearest({ x: click, y }, state, view) {
  // The label row picks each contribution separately. A press on the
  // spectrum follows the true positions and keeps the current focus on ties.
  const { labels, centres, top } = geometry(state);
  const places = y < top ? labels : centres;
  const index = places.reduce((best, x, i) =>
    Math.abs(x - click) < Math.abs(places[best] - click) ? i : best, state.frame.focus);
  if (index !== state.frame.focus) view.act("inspect", index);
  return true;
}

export const pickPeak = {
  cursor: "crosshair", scroll: true, down: nearest, move: nearest,
  key(key, { frame }, view) {
    if (key !== "ArrowLeft" && key !== "ArrowRight") return false;
    const n = frame.groups.length;
    view.act("inspect", (frame.focus + n + (key === "ArrowRight" ? 1 : -1)) % n);
    return true;
  },
};

// Magnify the selected contribution on a fixed local ppm scale. Its own
// vertical scale makes even a weak septet legible.
export function detail(group, mhz) {
  const model = spectrum([group], mhz);
  const half = Math.max(0.085, (group.n * group.j / 2 + 6) / mhz);
  const data = trace(model, group.ppm + half, group.ppm - half, mhz, 440);
  const max = Math.max(...data.map(([, v]) => v));
  const path = data.map(([ppm, v]) => `${(150 - (ppm - group.ppm) * 150 / half).toFixed(2)},${(89 - 83 * v / max).toFixed(2)}`).join(" ");
  return `<svg viewBox="0 0 300 96" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 89H300 M150 0V90" stroke="var(--edge)" stroke-dasharray="3 4"/>
    <polyline points="${path}" fill="currentColor" fill-opacity=".12" stroke="currentColor" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
  </svg>`;
}

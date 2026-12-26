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

function geometry({ w, h, frame }) {
  const small = w < 560;
  const edge = small ? 17 : 32;
  const high = Math.max(3, Math.ceil(frame.groups[0].ppm + 0.45));
  const x = ppm => edge + (w - 2 * edge) * (1 - ppm / high);
  const floor = h - (small ? 29 : 42);
  return { x, edge, high, small, floor };
}

function text(c, s, x, y, colour, size, align = "center") {
  c.textAlign = align;
  c.textBaseline = "middle";
  c.font = `${size}px ${SANS}`;
  c.fillStyle = colour;
  c.fillText(s, x, y);
}

export function drawSpectrum(c, state) {
  const { w, h, theme, params: { mhz, integrals }, frame: { groups, focus } } = state;
  if (w < 90 || h < 85) return;
  const { x, high, small, floor, edge } = geometry(state);
  const [blue, amber] = theme.apart;
  const size = small ? 11 : 14;
  const top = small ? 29 : 45;
  const height = floor - top;
  const model = spectrum(groups, mhz);
  const data = trace(model, high, 0, mhz, Math.ceil(2 * w));
  const max = data.reduce((v, [, y]) => Math.max(v, y), 0);
  const y = v => floor - v / max * height * 0.94;
  const active = x(groups[focus].ppm);
  const band = Math.max(10, (w - 2 * edge) * 0.11 / high);
  c.save();
  c.fillStyle = blue;
  c.globalAlpha = theme.light ? 0.09 : 0.11;
  c.fillRect(active - band, top - 4, band * 2, height + 4);
  c.restore();

  for (let k = 0; k <= 4; k++) {
    const yy = floor - height * k / 4;
    polyline(c, [[edge, yy], [w - edge, yy]], k ? theme.line : theme.rule, 1, k ? [2, 5] : []);
  }
  for (let i = 0; i <= high * 10; i++) {
    const xx = x(i / 10);
    const major = i % 10 === 0;
    if (major) {
      polyline(c, [[xx, top], [xx, floor]], theme.line, 0.8);
      text(c, String(i / 10), xx, floor + (small ? 18 : 24), theme.soft, size);
    }
    polyline(c, [[xx, floor], [xx, floor + (major ? 7 : 3)]], theme.rule, 1);
  }
  if (integrals === "on") {
    const total = model.integral(-Infinity);
    const step = data.map(([d]) => [x(d), floor - height * (0.12 + 0.66 * model.integral(d) / total)]);
    polyline(c, step, amber, small ? 1.4 : 1.9);
  }
  const curve = data.map(([d, v]) => [x(d), y(v)]);
  c.save();
  c.globalAlpha = 0.12;
  polyline(c, curve, blue, small ? 4 : 7);
  c.globalAlpha = 1;
  polyline(c, curve, blue, small ? 1.45 : 2.2);
  c.restore();

  // Preserve the true positions of close signals even where their labels
  // must move apart. The detail panel resolves each component separately.
  const xx = groups.map(g => x(g.ppm));
  const gap = Math.min(small ? 42 : 66, (w - 2 * edge) / groups.length);
  const labels = [...xx];
  for (let i = labels.length - 1; i > 0; i--) {
    const overlap = gap - (labels[i] - labels[i - 1]);
    if (overlap > 0) {
      labels[i] = Math.min(w - edge, labels[i] + overlap / 2);
      labels[i - 1] = labels[i] - gap;
    }
  }
  groups.forEach((g, i) => {
    const selected = i === focus;
    const tip = Math.min(...model.lines.filter(l => l.group === i).map(l => y(model.intensity(l.ppm))));
    const colour = selected ? blue : theme.soft;
    const base = small ? 19 : 29;
    polyline(c, [[labels[i], base], [xx[i], top - 3], [xx[i], tip - 5]], colour, 1, [2, 4]);
    text(c, g.ppm.toFixed(2), labels[i], base / 2, selected ? blue : theme.ink, size);
    if (selected) disc(c, xx[i], tip, small ? 3 : 4, blue, theme.paper, 1);
  });
}

function nearest({ x: click }, state, view) {
  const { groups } = state.frame;
  const { x } = geometry(state);
  const distance = g => Math.abs(x(g.ppm) - click);
  const index = groups.reduce((best, group, i) => distance(group) < distance(groups[best]) ? i : best, 0);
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

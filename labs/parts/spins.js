// The sphere and receiver share one clock, including when scrubbing or exporting.
import { SANS, SERIF, disc, polyline } from "../kit/draw.js";
import { Globe } from "../kit/globe.js";

function label(c, text, x, y, ink, size, align = "left", face = SANS) {
  c.textBaseline = "middle";
  c.textAlign = align;
  c.fillStyle = ink;
  c.font = `${size}px ${face}`;
  c.fillText(text, x, y);
}

function layout({ w, h, room = 0 }, chart = false) {
  const small = w < 560;
  const pad = Math.min(small ? 16 : 48, w * 0.04);
  const bottom = h - room - (room ? 12 : 4);
  // In a very shallow frame show the trace alone, with the same hit area.
  const top = chart || bottom < 145 || w < 155 ? 0 : Math.max(0.6 * bottom, bottom - 225);
  return { pad, small, top, bottom, left: pad + 24, right: w - pad - 12 };
}

const vector = ({ x, y, z }) => [x, y, z];
const at = (p, k) => p.map(x => x * k);
const xy = a => [Math.cos(a), Math.sin(a), 0];

function sphere(c, ball, theme) {
  const { radius: r, x, y } = ball;
  const shade = c.createRadialGradient(x, y, 0, x, y, r);
  for (const [stop, amount] of [[0, 0.025], [0.75, 0.06], [0.96, 0.11], [1, 0.22]]) {
    shade.addColorStop(stop, theme.veil(amount));
  }
  disc(c, x, y, r, shade, theme.veil(0.38), 1);
  // Faint parallels and meridians give the sphere depth on either paper.
  for (const degrees of [-60, -30, 30, 60]) {
    const a = degrees * Math.PI / 180;
    ball.circle(c, theme, t => [Math.cos(a) * Math.cos(t), Math.cos(a) * Math.sin(t), Math.sin(a)], [0.13, 0.05]);
  }
  for (let i = 1; i < 6; i++) {
    if (i === 3) continue;
    const [u, v] = xy(i * Math.PI / 6);
    ball.circle(c, theme, t => [u * Math.cos(t), v * Math.cos(t), Math.sin(t)], [0.13, 0.05]);
  }
  ball.circles(c, theme);
  for (let i = 0; i < 120; i++) {
    const p = xy(i * Math.PI / 60);
    const outer = at(p, i % 5 === 0 ? 1.05 : 1.022);
    polyline(c, [ball.put(p), ball.put(outer)], theme.veil(ball.near(p) ? 0.56 : 0.29), 1);
  }
  for (const [axis, name] of [[[1, 0, 0], "x"], [[0, 1, 0], "y"], [[0, 0, 1], "B₀"]]) {
    const [dx, dy] = ball.put(axis);
    const distance = Math.hypot(dx - x, dy - y);
    if (distance < 0.15 * r) continue;
    polyline(c, [ball.put(at(axis, -1.06)), ball.put(at(axis, 1.09))], theme.veil(0.45), 1.2, [5, 5]);
    const [tx, ty] = ball.put(at(axis, 1.09 + 11 / distance));
    label(c, name, tx, ty, theme.ink, r < 120 ? 13 : 18, "center", SERIF);
  }
}

function arrow(c, ball, net, colour, theme) {
  const { x, y, radius } = ball;
  const [u, v] = ball.put(vector(net));
  const length = Math.hypot(u - x, v - y);
  const size = Math.min(19, radius / 9, length * 0.6);
  if (length > 1) {
    c.save();
    c.translate(x, y);
    c.rotate(Math.atan2(v - y, u - x));
    const points = [[0, 0], [length - 0.7 * size, 0]];
    const width = Math.min(5, 0.38 * size);
    polyline(c, points, theme.sheer(0.7), width + 3);
    polyline(c, points, colour, width);
    c.fillStyle = colour;
    c.beginPath();
    c.moveTo(length, 0);
    c.lineTo(length - size, 0.47 * size);
    c.lineTo(length - 0.84 * size, 0);
    c.lineTo(length - size, -0.47 * size);
    c.closePath();
    c.fill();
    c.restore();
  }
  disc(c, x, y, 3.5, theme.strong, theme.paper, 1);
}

function packets(c, ball, { trail, net }, theme) {
  const [blue, orange] = theme.apart;
  const dots = trail.at(-1);
  const r = Math.min(4.8, Math.max(2.5, ball.radius / 44));
  // Draw the far packets first. The sector lines belong to the current time,
  // the curved trails end at the tips and never connect across the RF pulse.
  const tips = dots.map((p, i) => ({ i, near: ball.near(vector(p)), tip: ball.put(vector(p)) }));
  tips.sort((a, b) => a.near - b.near);
  c.save();
  for (const { near, tip } of tips) {
    c.globalAlpha = near ? 0.4 : 0.22;
    polyline(c, [[ball.x, ball.y], tip], blue, 1.15);
  }
  for (const { i, near, tip } of tips) {
    const path = trail.map(group => ball.put(vector(group[i])));
    const alpha = near ? 1 : 0.75;
    for (let j = 0; j < 3; j++) {
      c.globalAlpha = alpha * (j + 1) * 0.18;
      polyline(c, path.slice(j * 4, j * 4 + 5), blue, 1 + j * 0.6);
    }
    c.globalAlpha = alpha * 0.16;
    disc(c, ...tip, 2.4 * r, blue);
    c.globalAlpha = alpha;
    disc(c, ...tip, r, blue, theme.paper, 0.8);
    disc(c, ...tip, r * 0.38, theme.strong);
  }
  c.restore();
  arrow(c, ball, net, orange, theme);
}

function legend(c, state, { pad, small, top }) {
  const { theme, frame, w, angle, hands } = state;
  const tiny = top < 250;
  const size = small ? 11 : 14;
  const y = small ? 16 : 30;
  const [blue, orange] = theme.apart;
  label(c, small ? "¹H · 3 T" : "¹H  ·  3 T  ·  Rotating frame", pad, y, theme.ink, size);
  if (!small) label(c, `${frame.frequency.toFixed(2)} MHz`, pad, y + 23, theme.soft, size);
  label(c, `${Math.round(frame.t)} ms`, w - pad, y, theme.ink, small ? 17 : 26, "right", SERIF);
  if (tiny) return;
  const line = small ? 17 : 24;
  const bottom = top - (small ? 10 : 25);
  disc(c, pad + 5, bottom - line, 4, blue);
  label(c, small ? "Packets" : "Spin packets", pad + 20, bottom - line, theme.text, size);
  polyline(c, [[pad, bottom], [pad + 11, bottom]], orange, 3);
  label(c, small ? "Mean" : "Net magnetisation", pad + 20, bottom, theme.text, size);
  if (!small && hands && !angle.flat) label(c, "Drag to rotate", w - pad, bottom, theme.soft, size, "right");
}

// A view down +z makes the static-frequency fan visible even while the
// three-dimensional sphere is turned. Only show it where it cannot overlap.
function phaseFan(c, state, box, ball) {
  const { theme, frame } = state;
  const { pad, top } = box;
  const r = 50;
  const x = pad + r, y = top * 0.48;
  if (top < 330 || x + r + 32 > ball.x - ball.radius) return;
  const [blue, orange] = theme.apart;
  const xy = ({ x: a, y: b }) => [x + r * a, y - r * b];
  label(c, "Phase fan · xy", x, y - r - 20, theme.ink, 13, "center");
  disc(c, x, y, r, theme.sheer(0), theme.rule, 1);
  polyline(c, [[x-r, y], [x+r, y]], theme.line, 1);
  polyline(c, [[x, y-r], [x, y+r]], theme.line, 1);
  label(c, "+x", x + r + 6, y, theme.soft, 11);
  label(c, "+y", x, y - r - 8, theme.soft, 11, "center");
  c.save();
  c.globalAlpha = 0.4;
  for (const packet of frame.trail.at(-1)) polyline(c, [[x, y], xy(packet)], blue, 1.1);
  c.restore();
  polyline(c, [[x, y], xy(frame.net)], orange, 2.8);
  disc(c, ...xy(frame.net), 3, orange);
  label(c, "View down +z", x, y + r + 13, theme.soft, 11, "center");
}

export function drawStage(c, state) {
  const box = layout(state);
  const { w, angle, theme, frame } = state;
  const { top } = box;
  if (!top) return drawTrace(c, state, box);
  const radius = Math.min(w * 0.37, (top - 22) * 0.43);
  const ball = new Globe(angle, [w / 2, top * 0.505], radius);
  sphere(c, ball, theme);
  packets(c, ball, frame, theme);
  legend(c, state, box);
  phaseFan(c, state, box, ball);
  drawTrace(c, state, box);
}

export function drawTrace(c, state, box = layout(state, true)) {
  const { theme, frame, params: p } = state;
  const { top, bottom, left, right, small } = box;
  const { trace, net, end, t, pulse, freeTrace } = frame;
  const [blue, orange] = theme.apart;
  const width = right - left;
  const height = bottom - top;
  if (width < 65 || height < 54) return;
  const slim = height < 135;
  const font = small || slim ? 11 : 13;
  const x = ms => left + width * ms / end;
  // Move the pulse labels to a second row if either would hit the legend.
  const separate = p.echo && (x(p.tau) - left < 112 || right - x(2 * p.tau) < 120);
  const header = top + (slim ? 7 : 12);
  const compare = p.echo && freeTrace && width >= 175 && height >= 112;
  const markers = header + (compare ? 2 * (font + 5) : separate ? font + 5 : 0);
  const y0 = markers + (slim ? 12 : 18);
  const ticks = bottom - y0 >= 43;
  const y1 = bottom - (ticks ? 21 : 4);
  const y = v => (y0 + y1) / 2 - v * (y1 - y0) / 2;
  const channel = p.channel === "x" ? "Mₓ" : "Mᵧ";
  label(c, width < 180 ? channel : `Receiver ${channel}`, left, header, orange, font);
  if (width >= 100) {
    const gap = 5 * font;
    polyline(c, [[right - gap - 24, header], [right - gap, header]], blue, 1.6, [5, 4]);
    label(c, "Envelope", right, header, blue, font, "right");
  }
  if (compare) {
    const row = header + font + 5;
    polyline(c, [[left, row], [left + 21, row]], theme.soft, 1.4, [2, 4]);
    label(c, "Free decay", left + 27, row, theme.soft, font);
  }
  for (const a of [-1, 0, 1]) {
    polyline(c, [[left, y(a)], [right, y(a)]], a ? theme.line : theme.rule, 1);
    if (a || y1 - y0 > 27) label(c, a === -1 ? "−1" : String(a), left - 9, y(a), theme.soft, font, "right");
  }
  const step = width > 490 ? 50 : width > 225 ? 100 : width > 115 ? 200 : 400;
  for (let ms = 0; ms <= end; ms += step) {
    polyline(c, [[x(ms), y0], [x(ms), y1]], theme.line, 0.7);
    if (ticks) label(c, ms === end ? `${end} ms` : String(ms), x(ms), y1 + 14, theme.soft, font, ms === end ? "right" : "center");
  }
  const points = key => {
    const dt = end / (trace.length - 1);
    const line = trace.map((m, i) => [x(i * dt), y(m[key])]);
    if (pulse && key === "y") {
      const u = x(p.tau);
      line.splice(Math.ceil(p.tau / dt), 0, [u, y(-pulse.y)], [u, y(pulse.y)]);
    }
    return line;
  };
  if (compare) polyline(c, freeTrace.map((v, i) => [x(i * end / (freeTrace.length - 1)), y(v)]), theme.soft, 1.4, [2, 4]);
  polyline(c, points("transverse"), blue, 1.6, [5, 4]);
  polyline(c, points(p.channel), orange, slim ? 1.8 : 2.3);
  if (p.echo) {
    for (const ms of [p.tau, 2 * p.tau]) {
      polyline(c, [[x(ms), y0], [x(ms), y1]], theme.soft, 1.1, [3, 4]);
    }
    const close = x(2 * p.tau) - x(p.tau) < 3 * font;
    label(c, "180°", x(p.tau), markers, theme.ink, font, close ? "right" : "center");
    label(c, "Echo", x(2 * p.tau), markers, theme.ink, font, close ? "left" : "center");
  }
  polyline(c, [[x(t), y0 - 2], [x(t), y1 + 2]], theme.ink, 1.3);
  disc(c, x(t), y(net[p.channel]), 4.2, orange, theme.paper, 1.5);
}

export const hand = {
  scroll: "free",
  time(x, state) {
    const { left, right } = layout(state);
    const fraction = Math.min(1, Math.max(0, (x - left) / (right - left)));
    return Math.round(fraction * state.end);
  },
  down({ x, y }, state, view) {
    if (y < layout(state).top) return false;
    view.pause();
    view.seek(hand.time(x, { ...state, end: view.end }));
    return true;
  },
  move({ x }, state, view) {
    view.seek(hand.time(x, { ...state, end: view.end }));
  },
  key(key, state, view) {
    if (key === " ") view.playing ? view.pause() : view.play();
    else if (key === "Home") view.look({ yaw: null, pitch: null });
    else return false;
    return true;
  },
};

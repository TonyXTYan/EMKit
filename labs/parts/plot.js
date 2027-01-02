// Plots inside a picture: round ticks, axes with their names, curves, and a strip of colour for a field with a sign.
// They draw on a canvas and on the Recorder of kit/draw.js alike, and take every colour from the style that the picture has.
import { css, phaseColour } from "../kit/colour.js";
import { SANS, polyline } from "../kit/draw.js";

/** Round steps of 1, 2 or 5 that cut a range into about `count` parts. */
export function ticks(low, high, count = 5) {
  const rough = (high - low) / count;
  if (!(rough > 0) || !Number.isFinite(rough)) return [];
  const ten = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((k) => k * ten).find((s) => s >= rough * (1 - 1e-9));
  const first = Math.ceil(low / step - 1e-9);
  return Array.from({ length: Math.max(0, Math.floor(high / step + 1e-9) - first + 1) }, (_, i) => +((first + i) * step).toPrecision(12));
}
/** A number in as few digits as say it, with a real minus sign. */
export const plain = (v) => String(+v.toPrecision(4)).replace("-", "−");
/** About three digits, with the zeros that keep its width while it changes. */
export const three = (v) => {
  const size = Math.abs(v);
  return (size >= 100 ? v.toFixed(0) : size >= 10 ? v.toFixed(1) : size >= 1 ? v.toFixed(2) : v.toFixed(3)).replace("-", "−");
};

export const words = (c, text, x, y, style, { size = 12, align = "left", weight = "", base = "alphabetic" } = {}) => {
  c.font = `${weight && `${weight} `}${size}px ${SANS}`;
  c.textAlign = align;
  c.textBaseline = base;
  c.fillStyle = style;
  c.fillText(text, x, y);
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
};

/**
 * Axes in the box [x, y, w, h], which is the plotting area alone: the numbers and the names stand outside it. `across` and `up` are
 * `{ from, to, name, marks, text }`. Gives the two scales, their inverses and `inside`, which draws clipped to the area.
 */
export function axes(c, theme, [x, y, w, h], { across, up, title = "" }) {
  const X = (v) => x + (w * (v - across.from)) / (across.to - across.from);
  const Y = (v) => y + h - (h * (v - up.from)) / (up.to - up.from);
  const number = theme.soft;
  for (const v of across.marks ?? ticks(across.from, across.to, Math.max(2, Math.round(w / 75)))) {
    polyline(c, [[X(v), y], [X(v), y + h]], theme.line, 1);
    words(c, (across.text ?? plain)(v), X(v), y + h + 15, number, { align: "center" });
  }
  for (const v of up.marks ?? ticks(up.from, up.to, Math.max(2, Math.round(h / 42)))) {
    polyline(c, [[x, Y(v)], [x + w, Y(v)]], theme.line, 1);
    words(c, (up.text ?? plain)(v), x - 6, Y(v) + 4, number, { align: "right" });
  }
  polyline(c, [[x, y], [x, y + h], [x + w, y + h]], theme.rule, 1);
  if (across.name) words(c, across.name, x + w, y + h + 30, number, { align: "right" });
  if (up.name) words(c, up.name, x - 34, y - 9, number);
  if (title) words(c, title, x + w, y - 9, theme.ink, { align: "right" });
  return {
    X, Y, box: [x, y, w, h],
    across: (px) => across.from + ((px - x) / w) * (across.to - across.from),
    up: (py) => up.from + ((y + h - py) / h) * (up.to - up.from),
    inside(f) {
      c.save();
      c.beginPath();
      c.rect(x, y - 1, w, h + 2);
      c.clip();
      f();
      c.restore();
    },
  };
}
/** Whether a point is in a box, or as near to it as a finger is. */
export const within = ({ x, y }, [left, top, w, h], near = 0) => x >= left - near && x <= left + w + near && y >= top - near && y <= top + h + near;

const kept = new WeakMap();
const [UP, DOWN] = [phaseColour(0, 1), phaseColour(0, -1)];
/** The colour of a field with a sign, from −1 to 1, as it fades into the paper at 0: yellow one way and blue the other, which the colour-blind can tell apart too. */
export const signed = (theme, v) => colours(theme).css[Math.round(128 + 128 * Math.min(Math.max(v, -1), 1))];
/** The same 257 colours from −1 to 1 as red, green and blue from 0 to 255, for what is made of pixels. */
export const shades = (theme) => colours(theme).bytes;
function colours(theme) {
  if (!kept.has(theme)) {
    const all = Array.from({ length: 257 }, (_, i) => {
      const hue = i > 128 ? UP : DOWN, s = (Math.abs(i - 128) / 128) ** (theme.light ? 0.75 : 1);
      const k = theme.light ? 0.62 : 0.95; // on white paper darker, or the yellow would be lost
      return css(hue.map((part, j) => theme.ground[j] * (1 - s) + k * part * s));
    });
    kept.set(theme, { css: all, bytes: all.map((it) => it.match(/\d+/g).map(Number)) });
  }
  return kept.get(theme);
}

// The light in a fibre seen from outside: every ray of the picture adds up what shines on its way through the glass. A graphics card does that where there is one,
// and otherwise, and in a still, the same sum is done here on fewer pixels.
import { pixels } from "../kit/draw.js";
import { mesh, paint } from "../parts/field.js";

const TAU = 2 * Math.PI;
/** Half the length of the glass and its radius in the picture, and how far the beam in front of it is drawn. The radius stands for `view` core radii. */
export const SIZE = { half: 2.8, radius: 0.8, before: 1.15 };
const STEPS = { lowest: 20, low: 32, medium: 56, high: 110 }; // along each ray
const CELLS = { lowest: [14, 24, 96], low: [20, 32, 160], medium: [28, 48, 256], high: [40, 64, 512] }; // of the light: by radius, about the axis, and along it

/**
 * The patterns of a frame summed at nr radii out to `reach` core radii, nt directions from y towards x, and nz places from 0 to `length` mm, all the way round and both ends included.
 * Patterns with the same number of lines are summed by radius first, so many cost little more than a few. Gives re and im in that order, the radius fastest.
 */
export function everywhere(used, { step }, [nr, nt, nz], { reach, length, from = 0 }) {
  const re = new Float32Array(nr * nt * nz), im = new Float32Array(nr * nt * nz), lines = [...new Set(used.map(({ l }) => l))], sums = new Map(lines.map((l) => [l, new Float64Array(4 * nr)]));
  const at = Array.from({ length: nr }, (_, i) => { const s = (i * reach) / (nr - 1) / step, k = Math.floor(s); return [k, s - k]; });
  const shapes = used.map(({ list }) => Float64Array.from(at, ([k, f]) => (k + 1 < list.length ? list[k] * (1 - f) + list[k + 1] * f : 0)));
  const waves = lines.map((l) => Array.from({ length: nt }, (_, j) => [Math.cos((l * TAU * j) / nt), Math.sin((l * TAU * j) / nt)]));
  for (let k = 0; k < nz; k++) {
    const z = from + (nz > 1 ? (length * k) / (nz - 1) : 0);
    for (const sum of sums.values()) sum.fill(0);
    used.forEach(({ l, turn, c, s }, n) => {
      const sum = sums.get(l), shape = shapes[n], [p, q] = [Math.cos(turn * z), -Math.sin(turn * z)], [a, b, d, e] = [c[0] * p - c[1] * q, c[0] * q + c[1] * p, s[0] * p - s[1] * q, s[0] * q + s[1] * p];
      for (let i = 0, o = 0; i < nr; i++, o += 4) { const v = shape[i]; sum[o] += a * v; sum[o + 1] += b * v; sum[o + 2] += d * v; sum[o + 3] += e * v; }
    });
    lines.forEach((l, n) => {
      const sum = sums.get(l);
      for (let j = 0, to = nr * nt * k; j < nt; j++) {
        const [C, S] = waves[n][j];
        for (let i = 0, o = 0; i < nr; i++, o += 4, to++) { re[to] += sum[o] * C + sum[o + 2] * S; im[to] += sum[o + 1] * C + sum[o + 3] * S; }
      }
    });
  }
  return { re, im };
}

/** How a picture this size is looked at: [right, up, towards the eye] in terms of along the fibre, x across it, and y up, points for a unit, and the middle. */
export function camera([x, y, w, h], { yaw, pitch }, small) {
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)], { half, radius, before } = SIZE;
  const spread = [Math.abs(cy) * (2 * half + before) + 2.2 * radius, sp * Math.abs(sy) * (2 * half + before) + 2.2 * radius];
  const k = Math.min((w - (small ? 16 : 40)) / spread[0], (h - 26) / spread[1]), [right, up, eye] = [[cy, sy, 0], [sp * sy, -sp * cy, cp], [-cp * sy, cp * cy, sp]];
  const shift = before / 2, middle = [x + w / 2 + k * right[0] * shift, y + h / 2 - k * up[0] * shift];
  return { right, up, eye, k, middle, to: (u, v, t) => [middle[0] + k * (right[0] * u + right[1] * v + right[2] * t), middle[1] - k * (up[0] * u + up[1] * v + up[2] * t)] };
}

const VERTEX = `#version 300 es
in vec2 a; out vec2 p; void main() { p = a; gl_Position = vec4(a, 0.0, 1.0); }`;
const FRAGMENT = `#version 300 es
precision highp float; precision highp sampler3D;
in vec2 p; out vec4 colour;
uniform sampler3D light; uniform sampler2D beam;
uniform vec3 right, up, eye; uniform vec2 corner, size; uniform float half_, front, reach, gain, before, steps, wide; uniform vec4 way; uniform vec2 narrow; uniform vec3 cells;
const float TAU = 6.283185307179586;
// The part of a ray inside a pipe about the axis, between two places along it.
vec2 within(vec3 o, float r, float a, float b) {
  float q = dot(eye.yz, eye.yz), s = dot(o.yz, eye.yz), d = s * s - q * (dot(o.yz, o.yz) - r * r);
  if (d <= 0.0) return vec2(0.0);
  vec2 t = (-s + sqrt(d) * vec2(-1.0, 1.0)) / q;
  if (abs(eye.x) < 1e-5) return o.x > a && o.x < b ? t : vec2(0.0);
  vec2 ends = (vec2(a, b) - o.x) / eye.x;
  return vec2(max(t.x, min(ends.x, ends.y)), min(t.y, max(ends.x, ends.y)));
}
void main() {
  vec2 at = corner + (p * 0.5 + 0.5) * size;
  vec3 o = right * at.x + up * at.y, sum = vec3(0.0);
  float shift = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec2 t = within(o, reach, -half_, front);
  if (t.y > t.x) {
    float d = (t.y - t.x) / steps;
    for (float i = 0.0; i < steps; i += 1.0) {
      vec3 q = o + eye * (t.x + d * (i + shift));
      vec3 c = texture(light, vec3((length(q.yz) / reach * (cells.x - 1.0) + 0.5) / cells.x, atan(q.y, q.z) / TAU + 0.5 / cells.y, ((q.x + half_) / (2.0 * half_) * (cells.z - 1.0) + 0.5) / cells.z)).rgb;
      sum += c * c * d;
    }
  }
  t = within(o, wide, -half_ - before, -half_);
  if (t.y > t.x) {
    float d = (t.y - t.x) / steps;
    for (float i = 0.0; i < steps; i += 1.0) {
      vec3 q = o + eye * (t.x + d * (i + shift));
      float z = q.x + half_, s = sqrt((1.0 + (z - narrow.x) * (z - narrow.x) * narrow.y) / (1.0 + narrow.x * narrow.x * narrow.y));
      vec2 m = (q.yz - way.xy - way.zw * z) / s + way.xy, n = m / wide * 0.5 + 0.5;
      if (min(n.x, n.y) < 0.0 || max(n.x, n.y) > 1.0) continue;
      vec3 c = texture(beam, n).rgb;
      sum += c * c * d / (s * s) * smoothstep(-before, -0.6 * before, z);
    }
  }
  colour = vec4(pow(1.0 - exp(-gain * sum), vec3(1.0 / 2.2)), 1.0);
}`;
// The textures hold the square root of the linear colour, which spends the 256 steps of a byte where the eye sees them.

class Card {
  constructor() {
    this.canvas = document.createElement("canvas");
    const gl = (this.gl = this.canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true }));
    if (!gl) throw new Error("no WebGL 2");
    const make = (type, text) => { const it = gl.createShader(type); gl.shaderSource(it, text); gl.compileShader(it); if (!gl.getShaderParameter(it, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(it)); return it; };
    const program = (this.program = gl.createProgram());
    gl.attachShader(program, make(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, make(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(program, "a");
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    this.at = (name) => gl.getUniformLocation(program, name);
    [this.light, this.beam] = [[gl.TEXTURE_3D, 0, "light"], [gl.TEXTURE_2D, 1, "beam"]].map(([kind, unit, name]) => {
      const texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(kind, texture);
      for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(kind, filter, gl.LINEAR);
      for (const wrap of [gl.TEXTURE_WRAP_S, ...(unit ? [gl.TEXTURE_WRAP_T] : [gl.TEXTURE_WRAP_R])]) gl.texParameteri(kind, wrap, gl.CLAMP_TO_EDGE);
      gl.uniform1i(this.at(name), unit);
      return { kind, unit, key: null };
    });
  }
  get lost() { return this.gl.isContextLost(); }
  load(it, { key, size, data }) {
    if (it.key === key) return;
    const { gl } = this;
    it.key = key;
    gl.activeTexture(gl.TEXTURE0 + it.unit);
    if (size.length === 3) gl.texImage3D(it.kind, 0, gl.RGBA8, ...size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    else gl.texImage2D(it.kind, 0, gl.RGBA8, ...size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  }
  draw([width, height], volume, beam, look) {
    const { gl } = this;
    if (this.canvas.width !== width || this.canvas.height !== height) Object.assign(this.canvas, { width, height });
    gl.viewport(0, 0, width, height);
    this.load(this.light, volume);
    this.load(this.beam, beam);
    for (const [name, value] of Object.entries(look)) { const at = this.at(name); if (typeof value === "number") gl.uniform1f(at, value); else gl[`uniform${value.length}fv`](at, value); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return this.canvas;
  }
}

/** The same picture without a graphics card. */
function byHand(data, [width, height], volume, beam, { right, up, eye, corner, size, half_, front, reach, gain, before, steps, wide, way, narrow, cells: [nr, nt, nz] }) {
  const [light, air, n] = [volume.data, beam.data, beam.size[0]], encode = Uint8Array.from({ length: 1025 }, (_, i) => Math.round(255 * (i / 1024) ** (1 / 2.2)));
  const q2 = eye[1] * eye[1] + eye[2] * eye[2];
  const inside = (o, r, a, b) => {
    const s = o[1] * eye[1] + o[2] * eye[2], d = s * s - q2 * (o[1] * o[1] + o[2] * o[2] - r * r);
    if (d <= 0) return [0, 0];
    const t = [(-s - Math.sqrt(d)) / q2, (-s + Math.sqrt(d)) / q2];
    if (Math.abs(eye[0]) < 1e-5) return o[0] > a && o[0] < b ? t : [0, 0];
    const ends = [(a - o[0]) / eye[0], (b - o[0]) / eye[0]];
    return [Math.max(t[0], Math.min(...ends)), Math.min(t[1], Math.max(...ends))];
  };
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    const X = corner[0] + ((i + 0.5) / width) * size[0], Y = corner[1] + (1 - (j + 0.5) / height) * size[1], o = [0, 1, 2].map((k) => right[k] * X + up[k] * Y), sum = [0, 0, 0];
    let [a, b] = inside(o, reach, -half_, front);
    for (let s = 0, d = (b - a) / steps; s < steps && b > a; s++) {
      const t = a + d * (s + 0.5), v = o[1] + eye[1] * t, w = o[2] + eye[2] * t, r = Math.min(nr - 1, (Math.hypot(v, w) / reach) * (nr - 1)), z = ((o[0] + eye[0] * t + half_) / (2 * half_)) * (nz - 1);
      const turn = (Math.atan2(v, w) / TAU + 1) * nt, [i0, j0, k0] = [Math.min(nr - 2, Math.floor(r)), Math.floor(turn), Math.min(nz - 2, Math.max(0, Math.floor(z)))], [f, g, e] = [r - i0, turn - j0, z - k0];
      for (let c = 0; c < 8; c++) {
        const part = (c & 1 ? f : 1 - f) * (c & 2 ? g : 1 - g) * (c & 4 ? e : 1 - e) * d, at = 4 * (i0 + (c & 1) + nr * (((j0 + ((c >> 1) & 1)) % nt) + nt * (k0 + (c >> 2))));
        for (let m = 0; m < 3; m++) sum[m] += (light[at + m] / 255) ** 2 * part;
      }
    }
    [a, b] = inside(o, wide, -half_ - before, -half_);
    for (let s = 0, d = (b - a) / steps; s < steps && b > a; s++) {
      const t = a + d * (s + 0.5), z = o[0] + eye[0] * t + half_, grow = Math.sqrt((1 + (z - narrow[0]) ** 2 * narrow[1]) / (1 + narrow[0] ** 2 * narrow[1]));
      const u = ((o[1] + eye[1] * t - way[0] - way[2] * z) / grow + way[0]) / wide, v = ((o[2] + eye[2] * t - way[1] - way[3] * z) / grow + way[1]) / wide;
      if (Math.max(Math.abs(u), Math.abs(v)) >= 1) continue;
      const fade = Math.min(1, Math.max(0, (z + before) / (0.4 * before))), [g, e] = [u, v].map((one) => Math.min(n - 1.001, Math.max(0, (one * 0.5 + 0.5) * n - 0.5))), [i0, j0] = [Math.floor(g), Math.floor(e)], share = (d * fade * fade * (3 - 2 * fade)) / grow ** 2;
      for (let q = 0; q < 4; q++) { const part = (q & 1 ? g - i0 : 1 - g + i0) * (q & 2 ? e - j0 : 1 - e + j0) * share, at = 4 * ((j0 + (q >> 1)) * n + i0 + (q & 1)); for (let m = 0; m < 3; m++) sum[m] += (air[at + m] / 255) ** 2 * part; }
    }
    const to = 4 * (j * width + i);
    for (let m = 0; m < 3; m++) data[to + m] = encode[Math.round(1024 * (1 - Math.exp(-gain * sum[m])))];
    data[to + 3] = 255;
  }
}
/** From bytes as a screen has them to the square root of the linear colour. */
const rooted = Uint8Array.from({ length: 256 }, (_, i) => { const v = i / 255; return Math.round(255 * Math.sqrt(v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); });
function dye(re, im, most, phase) {
  const data = new Uint8ClampedArray(4 * re.length);
  paint(data, re, im, most, phase);
  for (let i = 0; i < data.length; i++) if (i % 4 < 3) data[i] = rooted[data[i]];
  return new Uint8Array(data.buffer);
}

/**
 * Draws the light in the box, on black. `beam(x, y, out)` is what arrives at the end, in core radii and with the size that `most` belongs to, or null where a pattern is sent in alone;
 * `way` its middle and its slopes, and `narrow` where it is narrowest and its range, in core radii too.
 */
export function shine(c, state, box, look, { used, table, view, reach, length, most, key, beam, way, narrow }) {
  const { frame, params, keep, level = null, moves = false, still } = state, [x, y, w, h] = box, unit = SIZE.radius / view, phase = params.colour === "phase";
  const fine = level ?? "low", cells = CELLS[moves && fine !== "lowest" ? { low: "lowest", medium: "low", high: "medium" }[fine] : fine];
  const waves = used.reduce((v, { l }) => Math.max(v, l), 0), size = [cells[0], Math.min(128, Math.max(cells[1], 8 * waves)), cells[2]], far = Math.min(reach, view);
  const its = (keep.volume ??= {}), name = `${key}${size}${phase}${far}`;
  if (its.key !== name) { const { re, im } = everywhere(used, table, size, { reach: far, length }); Object.assign(its, { key: name, size, data: dye(re, im, most, phase) }); }
  const air = (keep.air ??= {}), wide = 1.5 * SIZE.radius, n = moves ? 48 : 96, called = `${key}${n}${phase}${view}`;
  if (air.key !== called) {
    const re = new Float32Array(n * n), im = new Float32Array(n * n), out = [0, 0];
    if (beam) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { beam((((i + 0.5) / n) * 2 - 1) * (wide / unit), (((j + 0.5) / n) * 2 - 1) * (wide / unit), out); [re[j * n + i], im[j * n + i]] = out; }
    Object.assign(air, { key: called, size: [n, n], data: dye(re, im, most, phase) });
  }
  const { k, middle } = look, values = {
    right: look.right, up: look.up, eye: look.eye, corner: [(x - middle[0]) / k, (middle[1] - y - h) / k], size: [w / k, h / k], half_: SIZE.half, front: -SIZE.half + 2 * SIZE.half * Math.min(1, frame.t / frame.length),
    reach: far * unit, gain: (phase ? 1.3 : 2.1) / Math.max(unit, 0.12), before: beam ? SIZE.before : 0, steps: STEPS[fine], wide, way: [way[0] * unit, way[1] * unit, way[2], way[3]], narrow: [narrow[0] * unit, 1 / (narrow[1] * unit) ** 2], cells: size,
  };
  if (!still && typeof document !== "undefined" && keep.card !== null) {
    try {
      if (keep.card?.lost) keep.card = undefined; // the browser took the graphics card away for a while
      keep.card ??= new Card();
      const ratio = (state.ratio ?? 1) * ({ lowest: 0.5, low: 0.75 }[fine] ?? 1) * (moves && fine !== "high" ? 0.7 : 1), image = keep.card.draw([w, h].map((v) => Math.max(1, Math.round(v * ratio))), its, air, values);
      if (!keep.card.lost) { c.drawImage(image, x, y, w, h); return; }
    } catch { keep.card = null; }
  }
  const dots = mesh({ ...state, ratio: Math.min(1, state.ratio ?? 1) }, w, h, still ? 8 : 40);
  pixels(c, { width: dots[0], height: dots[1], at: box, keep: (keep.hand ??= {}), fill: (data) => byHand(data, dots, its, air, { ...values, steps: 24 }) });
}

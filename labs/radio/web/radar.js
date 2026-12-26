import {meshFor} from './solids.js'
import {prepareSurface} from './surface.js'
import {prepareResponse} from './response.js'
import {themes, PAGE_FONTS, SANS as face} from './kit/style.js'

// Monostatic, nonrelativistic radar. Range in m, bearing clockwise from north,
// speed positive towards the receiver in m/s. Inputs use GHz, MHz and ms.
const c = 299792458
const R = 1000, V = 40, maxTargets = 12, TAU = 2 * Math.PI, deg = Math.PI / 180
const limit = (x, a, b) => Math.max(a, Math.min(b, x))
function wrap(x, period) {
  const residue = x % period
  return residue < 0 ? residue + period : residue
}
const held = new WeakSet()

export const defaults = {
  frequency: 2.4, bandwidth: 10, dwell: 30, selected: 0, tool: 'move',
  targets: [
    {range: 620, bearing: 50, speed: 14, strength: 0, motion: 'radial', drift: 20},
    {range: 425, bearing: 211, speed: -18, strength: 0, motion: 'radial', drift: 20},
    {range: 800, bearing: 304, speed: 7, strength: 0, motion: 'radial', drift: 20}
  ]
}

const velocity = t => t.motion === 'orbit' ? 0 : t.speed
const drift = t => limit(t.drift ?? 20, -V, V)

// Path vertices are [east, north] in metres. The offset is the distance
// travelled, folded back at both ends of a polyline, modulo two traversals.
function geometry(path) {
  const segments = []
  let length = 0
  for (let i = 1; i < (path?.length ?? 0); ++i) {
    const [x, y] = path[i - 1]
    const dx = path[i][0] - x, dy = path[i][1] - y
    const d = Math.hypot(dx, dy)
    if (d > 0) {
      segments.push({x, y, ux: dx / d, uy: dy / d, start: length, end: length + d})
      length += d
    }
  }
  return {segments, length}
}
function sample(track, offset) {
  const {length, segments} = track
  const back = offset >= length
  const distance = back ? 2 * length - offset : offset
  // At corners, use the *outgoing* velocity including after a reversal.
  const s = segments.find(s => distance < s.end || (back && distance === s.end)) ?? segments.at(-1)
  const along = distance - s.start
  const sign = back ? -1 : 1
  return {x: s.x + along * s.ux, y: s.y + along * s.uy, ux: sign * s.ux, uy: sign * s.uy}
}

export function syncTarget(t) {
  if (t.motion === 'orbit') t.speed = 0
  if (t.motion === 'path') {
    const track = geometry(t.path)
    if (!track.length) {
      t.speed = 0
      return t
    }
    t.offset = wrap(t.offset ?? 0, 2 * track.length)
    const {x, y, ux, uy} = sample(track, t.offset)
    const speed = Math.abs(drift(t))
    t.range = Math.hypot(x, y)
    // At the receiver, choose the outgoing direction and right derivative.
    const atCentre = t.range < 1e-9
    t.bearing = wrap(Math.atan2(atCentre ? ux : x, atCentre ? uy : y) / deg, 360)
    t.speed = -speed * (atCentre ? 1 : limit((ux * x + uy * y) / t.range, -1, 1))
  }
  return t
}

export function advance(state, dt) {
  if (!(dt > 0) || !Number.isFinite(dt)) return
  for (const t of state.targets) {
    if (held.has(t)) continue
    if (t.motion === 'orbit') {
      if (t.range > 0) t.bearing = wrap(t.bearing + dt * drift(t) / (t.range * deg), 360)
      t.speed = 0
      continue
    }
    if (t.motion === 'path') {
      t.offset = (t.offset ?? 0) + Math.abs(drift(t)) * dt
      syncTarget(t)
      continue
    }
    // Fold an unbounded trajectory onto [0,R], even for a large time step.
    const x = wrap(t.range - t.speed * dt, 2 * R)
    t.range = x > R ? 2 * R - x : x
    if (x > R) t.speed *= -1
    if (x === 0) t.speed = -Math.abs(t.speed)
    if (x === R) t.speed = Math.abs(t.speed)
  }
}

export function metrics(state) {
  const t = state.targets[state.selected]
  const lambda = c / (state.frequency * 1e9)
  return {
    delay: t ? 2e6 * t.range / c : null,
    doppler: t ? 2 * velocity(t) / lambda : null,
    rangeResolution: c / (2e6 * state.bandwidth),
    velocityResolution: lambda / (2e-3 * state.dwell)
  }
}

// Rectangular spectrum and observation window, constant velocity over the
// dwell. Range-compensated point targets add incoherently in power.
function response(x) {
  if (Math.abs(x) < 1e-8) return 1
  const a = Math.PI * x
  const s = Math.sin(a) / a
  return s * s
}

// Identical transmit and receive patterns. The supplied callback is one-way
// normalised *power* gain, so the two-way factor is its square.
function gain(state, t) {
  const strength = 10 ** (limit(t.strength ?? 0, -20, 0) / 10)
  return strength * (state.gain ? state.gain(t.bearing) ** 2 : 1)
}

// A contour has one bulk speed and a fixed viewing angle independent of its
// bearing. Moving a target need not rebuild the response. Check coordinates
// as well as the shape object so edits in place cannot leave stale echoes.
const prepared = new WeakMap()
function contour(t, bandwidth) {
  if (t.solid) {
    const s = t.solid, mesh = meshFor(s)
    let entry = prepared.get(s)
    if (!entry || entry.bandwidth !== bandwidth || entry.mesh !== mesh ||
        entry.angle !== s.angle || entry.elevation !== s.elevation) {
      entry = {mesh, bandwidth, angle:s.angle, elevation:s.elevation,
        model:prepareSurface(mesh,s.angle,s.elevation,bandwidth)}
      prepared.set(s,entry)
    }
    return entry.model
  }
  const s = t.shape
  if (!s) return null
  let entry = prepared.get(s)
  if (!entry || entry.bandwidth !== bandwidth || entry.angle !== s.angle ||
      entry.closed !== s.closed || entry.points.length !== s.points.length ||
      s.points.some(([x, y], i) => x !== entry.points[i][0] || y !== entry.points[i][1])) {
    entry = {bandwidth, angle: s.angle, closed: s.closed, points: s.points.map(p => [...p]),
      model: prepareResponse(s, bandwidth)}
    prepared.set(s, entry)
  }
  return entry.model
}
const rangePower = (shape, offset, scale) => shape ? shape.profile(offset) : response(offset * scale)

// Prepare weights once for a whole frame, especially for many linked targets.
export function echoProfile(state) {
  const scale = 2e6 * state.bandwidth / c
  const peaks = state.targets.map(t => ({range: t.range, weight: gain(state, t), shape: contour(t, state.bandwidth)}))
  return range => {
    let power = 0
    for (const t of peaks) power += t.weight * rangePower(t.shape, range - t.range, scale)
    return power
  }
}

export function echo(state, range) {
  const scale = 2e6 * state.bandwidth / c
  let power = 0
  for (const t of state.targets) power += gain(state, t) * rangePower(contour(t, state.bandwidth), range - t.range, scale)
  return power
}

export function mapPower(state, range, speed) {
  const {rangeResolution, velocityResolution} = metrics(state)
  let power = 0
  for (const t of state.targets) {
    power += gain(state, t) * rangePower(contour(t, state.bandwidth), range - t.range, 1 / rangeResolution) *
      response((speed - velocity(t)) / velocityResolution)
  }
  return power
}

const mono = PAGE_FONTS.mono
function speedLabel(v) {
  const rounded = Math.round(v * 10) / 10
  return (rounded > 0 ? '+' : rounded < 0 ? '−' : '') + Math.abs(rounded)
}
function line(g, x, y, X, Y, stroke, width = 1) {
  g.beginPath()
  g.moveTo(x, y)
  g.lineTo(X, Y)
  g.lineWidth = width
  g.strokeStyle = stroke
  g.stroke()
}
function circle(g, x, y, r, stroke, width = 1, fill = null) {
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  if (fill) {
    g.fillStyle = fill
    g.fill()
  }
  if (stroke) {
    g.lineWidth = width
    g.strokeStyle = stroke
    g.stroke()
  }
}
function text(g, label, x, y, colour, align = 'center') {
  g.fillStyle = colour
  g.textAlign = align
  g.textBaseline = 'middle'
  g.fillText(label, x, y)
}
function glow(g, x, y, r, colour, opacity) {
  const gradient = g.createRadialGradient(x, y, 0, x, y, r)
  gradient.addColorStop(0, colour + opacity)
  gradient.addColorStop(1, colour + '00')
  circle(g, x, y, r, null, 0, gradient)
}
function scopeLayout(w, h, zoom) {
  // Leave space by the bottom corners for the transport and zoom controls.
  const compact = w < 540
  const r = Math.max(20, Math.min(w, h) / 2 - (compact ? 29 : 34))
  return {w, h, cx: w / 2, cy: h / 2, r, max: R / zoom, compact}
}

// Cache the graticule and fixed background apart from the moving scan.
function scopeBase(g, view) {
  const {cx, cy, r, compact, max, theme, signal} = view
  g.save()
  g.translate(cx, cy)
  const glow = g.createRadialGradient(0, 0, 0, 0, 0, r * 1.24)
  glow.addColorStop(0, signal + '1c')
  glow.addColorStop(.73, signal + '16')
  glow.addColorStop(.81, signal + '0c')
  glow.addColorStop(1, signal + '00')
  circle(g, 0, 0, r * 1.24, null, 0, glow)
  const divisions = compact ? 8 : 12
  for (let k = 1; k <= divisions; ++k) {
    const major = k % (divisions / 4) === 0
    circle(g, 0, 0, r * k / divisions, signal + (major ? '65' : '2a'), major ? 1 : .75)
  }
  for (let a = 0; a < 360; a += 15) {
    const x = Math.sin(a * deg), y = -Math.cos(a * deg)
    const cardinal = a % 90 === 0
    g.setLineDash(cardinal ? [] : [3, 4])
    line(g, x * 9, y * 9, x * r, y * r, signal + (cardinal ? '76' : '4a'), .85)
  }
  g.setLineDash([])
  circle(g, 0, 0, r + 2.5, signal + '55', .8)
  g.font = '12px ' + mono
  for (let a = 0; a < 360; a += compact ? 2 : 1) {
    const x = Math.sin(a * deg), y = -Math.cos(a * deg)
    const major = a % 10 === 0, cardinal = a % 90 === 0
    const tick = major ? 7 : a % 5 === 0 ? 5 : 2.6
    line(g, x * (r + 4), y * (r + 4), x * (r + 4 + tick), y * (r + 4 + tick),
      major ? theme.soft : signal + '70', cardinal ? 1.7 : .9)
    if (a % 30 === 0) {
      g.font = cardinal ? '600 13px ' + face : '12px ' + mono
      const label = cardinal ? 'NESW'[a / 90] : a + '°'
      text(g, label, x * (r + 21), y * (r + 21), cardinal ? theme.ink : theme.soft)
    }
  }
  g.font = '12px ' + mono
  for (let i = 1; i <= 4; ++i) {
    const value = Math.round(max * i / 4)
    const y = -(r * i / 4) + (i === 4 ? 14 : 9)
    text(g, value + (i === 4 ? ' m' : ''), 6, y, theme.text, 'left')
  }
  circle(g, 0, 0, 7, signal + 'bb')
  circle(g, 0, 0, 2.4, null, 0, theme.ink)
  g.restore()
}

// The sweep is illustrative. The point locations show the true positions
// continuously, without scan latency or simulated measurement noise.
function sweep(g, view, angle) {
  const {cx, cy, r, theme, signal} = view
  g.save()
  g.translate(cx, cy)
  g.rotate(angle)
  const spread = 1.35
  if (g.createConicGradient) {
    const beam = g.createConicGradient(-Math.PI / 2 - spread, 0, 0)
    beam.addColorStop(0, signal + '00')
    beam.addColorStop(.55 * spread / TAU, signal + '12')
    beam.addColorStop(.9 * spread / TAU, signal + '36')
    beam.addColorStop(spread / TAU, signal + '62')
    g.beginPath()
    g.moveTo(0, 0)
    g.arc(0, 0, r, -Math.PI / 2 - spread, -Math.PI / 2)
    g.fillStyle = beam
    g.fill()
  }
  g.shadowColor = signal
  g.shadowBlur = 10
  const ray = g.createLinearGradient(0, -6, 0, -r)
  ray.addColorStop(0, signal + '66')
  ray.addColorStop(.58, signal + 'da')
  ray.addColorStop(1, theme.strong)
  line(g, 0, -7, 0, -r, ray, 1.6)
  circle(g, 0, -r, 2.5, null, 0, signal)
  g.restore()
}

// Colour is 10 log10(power / isolated peak). The transfer function extends
// above 0 dB, so superimposed equal peaks can be distinguished.
// In either style, teal is an isolated peak and warm colours show excess
// power. The legend and the map use the same dB stops.
const darkMap = [
  [-40, 0, 0, 0], [-32, 12, 29, 45], [-24, 13, 60, 84],
  [-16, 8, 110, 128], [-8, 29, 190, 178], [0, 150, 255, 222],
  [5, 255, 216, 116], [11, 255, 116, 74]
]
const lightMap = [
  [-40, 255, 255, 255], [-32, 221, 238, 244], [-24, 151, 205, 222],
  [-16, 76, 164, 181], [-8, 12, 129, 127], [0, 0, 100, 92],
  [5, 145, 64, 0], [11, 127, 24, 0]
]
const amplitudeScale = 65535 / 10 ** (11 / 20)
function colourAt(db, palette) {
  let i = 1
  while (i < palette.length - 1 && palette[i][0] < db) i++
  const a = palette[i - 1], b = palette[i]
  const f = limit((db - a[0]) / (b[0] - a[0]), 0, 1)
  return a.slice(1).map((value, j) => Math.round(value + (b[j + 1] - value) * f))
}
const tables = new WeakMap()
function colourTable(palette) {
  if (tables.has(palette)) return tables.get(palette)
  const colours = new Uint8ClampedArray(4 * 65536)
  for (let i = 0; i < 65536; ++i) {
    const values = colourAt(20 * Math.log10(i / amplitudeScale), palette)
    colours.set([...values, 255], 4 * i)
  }
  tables.set(palette, colours)
  return colours
}
function mapLayout(w, h) {
  const compact = w < 540
  const x = compact ? 52 : 66, y = 40
  return {w, h, x, y, width: Math.max(1, w - x - 24), height: Math.max(1, h - y - 55), compact}
}
function mapAxes(g, view) {
  const {x, y, width, height, compact, theme, palette} = view
  const {ink: pale, soft: muted} = theme
  g.save()
  g.font = '12px ' + mono
  for (let i = 0; i <= 10; i++) {
    const px = x + i * width / 10
    line(g, px, y, px, y + height, theme.veil(.14))
    if (i % 2 === 0 || !compact) text(g, i * R / 10, px, y + height + 15, muted)
  }
  for (let i = 0; i <= 8; i++) {
    const py = y + i * height / 8
    line(g, x, py, x + width, py, theme.veil(i === 4 ? .36 : .14))
    text(g, speedLabel(V - i * V / 4), x - 8, py, muted, 'right')
  }
  g.strokeStyle = theme.rule
  g.strokeRect(x, y, width, height)
  g.font = '13px ' + face
  text(g, 'Range (m)', x + width / 2, y + height + 38, pale)
  g.save()
  g.translate(compact ? 9 : 16, y + height / 2)
  g.rotate(-Math.PI / 2)
  text(g, 'Radial velocity (m/s)', 0, 0, pale)
  g.restore()
  const end = x + width - 52, start = end - Math.min(148, width * .39)
  const legend = g.createLinearGradient(start, 0, end, 0)
  for (const [db, red, green, blue] of palette) legend.addColorStop((db + 40) / 51, 'rgb(' + [red, green, blue] + ')')
  g.fillStyle = legend
  g.fillRect(start, 15, end - start, 6)
  g.strokeStyle = theme.line
  g.strokeRect(start, 15, end - start, 6)
  g.font = '12px ' + mono
  text(g, '−40', start - 7, 18, muted, 'right')
  text(g, '+11 dB', end + 7, 18, muted, 'left')
  g.restore()
}

// Compute the response as two one-dimensional tables per target. A point
// narrower than one display pixel retains its peak in the containing bin.
function rowResponse(size, centre, scale) {
  const values = new Float64Array(size)
  for (let i = 0; i < size; ++i) values[i] = response((i + .5 - centre) / scale)
  if (scale < 1) values[limit(Math.floor(centre), 0, size - 1)] = 1
  return values
}
function heatMap(g, view, state, cache) {
  const {x, y, width, height} = view
  const {rangeResolution, velocityResolution} = metrics(state)
  const w = Math.ceil(width), h = Math.ceil(height)
  if (!cache.image || cache.image.width !== w || cache.image.height !== h) {
    cache.surface.width = w
    cache.surface.height = h
    cache.image = cache.context.createImageData(w, h)
  }
  const rgba = cache.image.data, table = colourTable(view.palette)
  const rs = w / R, vs = h / (2 * V)
  const rows = state.targets.map(t => {
    const shape = contour(t, state.bandwidth)
    if (!shape) return rowResponse(w, t.range * rs, rangeResolution * rs)
    const row = shape.profileSamples(.5 / rs - t.range, R - .5 / rs - t.range, w)
    // Retain the actual peak of an unresolved broadside line, as for a point.
    const [near, far] = shape.span
    if (rangeResolution * rs < 1 && near === far && t.range + near >= 0 && t.range + near <= R) {
      row[limit(Math.floor((t.range + near) * rs), 0, w - 1)] = shape.power
    }
    return row
  })
  const cols = state.targets.map(t => rowResponse(h, (V - velocity(t)) * vs, velocityResolution * vs))
  const weights = state.targets.map(t => gain(state, t))
  const powers = new Float64Array(w)
  let p = 0
  for (let j = 0; j < h; ++j) {
    powers.fill(0)
    for (let i = 0; i < rows.length; ++i) {
      const gain = cols[i][j] * weights[i], row = rows[i]
      if (gain < 1e-5) continue
      for (let k = 0; k < w; ++k) powers[k] += gain * row[k]
    }
    for (let k = 0; k < w; ++k) {
      const idx = 4 * Math.min(65535, Math.round(amplitudeScale * Math.sqrt(powers[k])))
      rgba[p++] = table[idx]
      rgba[p++] = table[idx + 1]
      rgba[p++] = table[idx + 2]
      rgba[p++] = 255
    }
  }
  cache.context.putImageData(cache.image, 0, 0)
  g.drawImage(cache.surface, x, y, width, height)
  mapAxes(g, view)
}

// The radial pattern is a normalised one-way power plot, not a range limit.
function pattern(g, view, gain) {
  if (!gain) return
  const {cx, cy, r} = view
  g.save()
  g.translate(cx, cy)
  g.beginPath()
  for (let i = 0; i < 720; i++) {
    const d = gain(i * .5) * r
    const a = i * .5 * deg
    g.lineTo(d * Math.sin(a), -d * Math.cos(a))
  }
  g.closePath()
  g.fillStyle = view.theme.apart[1] + '1f'
  g.fill()
  g.strokeStyle = view.theme.apart[1]
  g.lineWidth = 1.6
  g.stroke()
  g.restore()
}

function chevron(g, x, y, ux, uy, colour) {
  g.beginPath()
  g.moveTo(x - 3 * ux - 3.6 * uy, y - 3 * uy + 3.6 * ux)
  g.lineTo(x + 3 * ux, y + 3 * uy)
  g.lineTo(x - 3 * ux + 3.6 * uy, y - 3 * uy - 3.6 * ux)
  g.lineWidth = 1.7
  g.strokeStyle = colour
  g.stroke()
}

// In this local drawing frame, +x is east and +y is north, as for path data.
function trajectory(g, k, target, active, view, preview = false) {
  const {theme, signal} = view
  const colour = preview ? theme.ink : active ? signal : theme.apart[0]
  const tint = colour + (preview ? 'ef' : active ? 'a6' : '58')
  const moving = drift(target) !== 0
  if (target.motion === 'orbit') {
    const radius = target.range * k
    g.setLineDash([5, 5])
    circle(g, 0, 0, radius, tint, active ? 1.4 : 1)
    g.setLineDash([])
    if (active && moving && radius > 14) {
      const direction = Math.sign(drift(target))
      for (let a = 0; a < 360; a += radius < 45 ? 180 : 90) {
        const theta = (target.bearing + a + 45) * deg
        const sin = Math.sin(theta), cos = Math.cos(theta)
        chevron(g, radius * sin, radius * cos, cos * direction, -sin * direction, colour)
      }
    }
    return
  }
  const path = target.path
  if (target.motion !== 'path' || !path?.length) return
  g.beginPath()
  for (const [x, y] of path) g.lineTo(k * x, k * y)
  g.lineWidth = preview ? 2.4 : active ? 1.6 : 1.15
  g.strokeStyle = tint
  g.stroke()
  if (!active) return
  const [x, y] = path[0], [endX, endY] = path.at(-1)
  circle(g, x * k, y * k, 3, colour, 1.2, theme.well)
  circle(g, endX * k, endY * k, preview ? 5 : 3, colour, 1.2, preview ? signal + '72' : theme.well)
  const track = geometry(path)
  if ((!preview && !moving) || track.length * k < 12) return
  const back = target.offset >= track.length
  const count = Math.max(1, Math.ceil(track.length * k / 80))
  for (let i = 0; i < count; ++i) {
    const d = track.length * (i + .5) / count
    const {x, y, ux, uy} = sample(track, back ? track.length + d : d)
    chevron(g, x * k, y * k, ux, uy, colour)
  }
}
function trajectories(g, view, state, draft) {
  const k = view.r / view.max
  g.save()
  g.translate(view.cx, view.cy)
  g.scale(1, -1)
  g.beginPath()
  g.arc(0, 0, view.r + .75, 0, TAU)
  g.clip()
  g.lineJoin = 'round'
  for (let i = 0; i < state.targets.length; ++i) {
    if (i !== state.selected) trajectory(g, k, state.targets[i], false, view)
  }
  const active = state.targets[state.selected]
  if (draft) trajectory(g, k, {motion: 'path', path: draft}, true, view, true)
  else if (active) trajectory(g, k, active, true, view)
  g.restore()
}

function project(t, view, scope) {
  if (!scope) return {
    x: view.x + t.range / R * view.width,
    y: view.y + (V - velocity(t)) / (2 * V) * view.height
  }
  const a = t.bearing * deg
  const r = view.r * Math.min(1, t.range / view.max)
  return {x: view.cx + r * Math.sin(a), y: view.cy - r * Math.cos(a), a, clipped: t.range > view.max}
}
function hitBox(p, box, padding = 0) {
  return p.x >= box.x - padding && p.x <= box.x + box.w + padding &&
    p.y >= box.y - padding && p.y <= box.y + box.h + padding
}
function overlap(a, b) {
  return Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))
       * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
}

// Choose a nearby leader position away from other marks, labels and controls.
function place(mark, points, areas, view, scope, short) {
  const {w, h, compact} = view
  const width = short ? 20 : compact ? 74 : 89, height = short ? 20 : 38
  const edge = scope ? {x: 6, y: 6, w: w - 12, h: h - 12}
    : {x: view.x + 3, y: view.y + 3, w: view.width - 6, h: view.height - 6}
  const sx = mark.x >= w / 2 ? 1 : -1
  const sy = mark.y >= h / 2 ? 1 : -1
  let best, bestScore = Infinity
  const spans = short ? [12, 24, 39, 57, 76] : compact ? [15, 32, 53] : [28, 49, 75]
  for (const span of spans) {
    for (const dx of [sx, -sx]) {
      for (const dy of [sy, -sy]) {
        const x = mark.x + dx * span - (dx < 0 ? width : 0)
        const y = mark.y + dy * span - height * .5
        const box = {
          x: limit(x, edge.x, edge.x + edge.w - width),
          y: limit(y, edge.y, edge.y + edge.h - height),
          w: width, h: height
        }
        let cost = Math.hypot(box.x - x, box.y - y) * 5 + span
        if (dx !== sx) cost += 8
        if (dy !== sy) cost += 5
        for (const m of points) if (hitBox(m, box, 13)) cost += 10000
        for (const label of areas) cost += overlap(box, label)
        if (cost < bestScore) {
          best = {...box, dx, short}
          bestScore = cost
        }
      }
    }
  }
  return best
}
function blip(g, point, t, view, active, angle, strength) {
  const {x, y, a, clipped} = point
  const {theme, signal} = view
  const accent = active ? signal : theme.apart[0]
  const flare = Math.exp(-wrap(angle - a, TAU) * 3)
  g.save()
  g.translate(x, y)
  g.rotate(a)
  if (clipped) {
    g.beginPath()
    g.moveTo(-6, -2)
    g.lineTo(0, -10)
    g.lineTo(6, -2)
    g.lineWidth = 2
    g.strokeStyle = accent
    g.stroke()
  } else if (t.motion !== 'path' && t.motion !== 'orbit') {
    // Several samples of the constant-speed trajectory, in the past.
    for (let s = 1; s <= 8; ++s) {
      const range = t.range + t.speed * s
      if (range < 0 || range > Math.min(R, view.max)) break
      g.globalAlpha = .62 * (1 - s / 9)
      circle(g, 0, -t.speed * s * view.r / view.max, 1.3 - s * .06, null, 0, accent)
    }
    g.globalAlpha = 1
  }
  glow(g, 0, 0, 14 + 9 * flare, accent, active ? '88' : '5e')
  const size = active ? 11 : 7
  if (active) {
    g.rotate(-a)
    for (let i = 0; i < 4; ++i) {
      g.beginPath()
      g.moveTo(-size + 5, -size)
      g.lineTo(-size, -size)
      g.lineTo(-size, -size + 5)
      g.strokeStyle = signal
      g.lineWidth = 1.6
      g.stroke()
      g.rotate(.5 * Math.PI)
    }
  }
  if (flare > .05) {
    g.globalAlpha = flare
    circle(g, 0, 0, size + 12 * (1 - flare), signal)
    g.globalAlpha = 1
  }
  const relative = limit(1 + Math.log10(Math.max(1e-4, strength)) / 4, 0, 1)
  circle(g, 0, 0, (active ? 3.3 : 2.5) + relative + flare, accent, 1.1, theme.well)
  if (relative > 0) circle(g, 0, 0, relative * (active ? 4 : 3.2) + flare, null, 0, theme.strong)
  g.restore()
}
function label(g, mark, box, t, id, active, view) {
  const {compact, theme, signal} = view
  const {x, y, w, h, dx} = box
  const endX = dx > 0 ? x : x + w, endY = y + h / 2
  const r = Math.hypot(mark.x - endX, mark.y - endY)
  const accent = active ? signal : theme.apart[0]
  if (r > 13) line(g, mark.x + (endX - mark.x) * 13 / r, mark.y + (endY - mark.y) * 13 / r, endX, endY, accent + 'a0')
  g.save()
  const right = dx < 0
  const anchor = right ? 'right' : 'left'
  const px = right ? x + w - 4 : x + 4
  g.shadowColor = theme.paper
  g.shadowBlur = 4
  g.font = 'bold ' + (compact ? 13 : 14) + 'px ' + mono
  const title = String.fromCharCode(65 + id)
  if (box.short) {
    text(g, title, x + w / 2, y + h / 2, accent)
    g.restore()
    return
  }
  const rLabel = Math.round(t.range) + ' m'
  if (right) {
    const gap = g.measureText(rLabel).width + 7
    text(g, title, px - gap, y + 11, accent, anchor)
    text(g, rLabel, px, y + 11, theme.ink, anchor)
  } else {
    text(g, title, px, y + 11, accent, anchor)
    text(g, rLabel, px + 15, y + 11, theme.ink, anchor)
  }
  g.font = (compact ? 12 : 13) + 'px ' + mono
  text(g, speedLabel(velocity(t)) + ' m/s', px, y + 28, theme.text, anchor)
  g.restore()
}
function targets(g, view, state, scope, angle) {
  const points = state.targets.map(t => project(t, view, scope))
  const taken = []
  if (scope) {
    if (!view.compact) {
      taken.push({x: 0, y: view.h - 55, w: Math.min(266, view.w * .4), h: 55})
      taken.push({x: view.w - 192, y: view.h - 55, w: 192, h: 55})
    }
    for (let a = 0; a < 360; a += 30) {
      taken.push({x: view.cx + (view.r + 21) * Math.sin(a * deg) - 15,
        y: view.cy - (view.r + 21) * Math.cos(a * deg) - 8, w: 30, h: 16})
    }
    taken.push({x: view.cx + 4, y: view.cy - view.r, w: 42, h: view.r})
  }
  const order = points.map((_, i) => i).sort((a, b) => (b === state.selected) - (a === state.selected))
  for (const i of order) {
    const point = points[i]
    const short = i !== state.selected && points.length > (view.compact ? 3 : 5)
    point.box = place(point, points, taken, view, scope, short)
    taken.push(point.box)
  }
  for (const i of order.reverse()) {
    const p = points[i], t = state.targets[i], active = i === state.selected
    if (scope) blip(g, p, t, view, active, angle, gain(state, t))
    else {
      if (active) {
        g.setLineDash([3, 5])
        // Leave the actual response unobscured, even for subpixel peaks.
        const colour = view.signal + '8f'
        if (p.y - view.y > 11) line(g, p.x, view.y, p.x, p.y - 11, colour)
        if (view.y + view.height - p.y > 11) line(g, p.x, p.y + 11, p.x, view.y + view.height, colour)
        if (p.x - view.x > 11) line(g, view.x, p.y, p.x - 11, p.y, colour)
        if (view.x + view.width - p.x > 11) line(g, p.x + 11, p.y, view.x + view.width, p.y, colour)
        g.setLineDash([])
      }
      circle(g, p.x, p.y, active ? 11 : 7, active ? view.signal : view.theme.apart[0], active ? 1.5 : 1)
    }
    label(g, p, p.box, t, i, active, view)
  }
  return points
}

// Discard redundant samples first. The saved track stays compact even when
// a high-rate pen is used or the freehand gesture contains many corners.
function simplify(path, threshold, count) {
  while (path.length > 2) {
    let min = Infinity, remove
    for (let i = 1; i < path.length - 1; ++i) {
      const [x, y] = path[i - 1], [u, v] = path[i], [X, Y] = path[i + 1]
      const dx = X - x, dy = Y - y
      const f = limit(((u - x) * dx + (v - y) * dy) / (dx * dx + dy * dy || 1), 0, 1)
      const error = (u - x - f * dx) ** 2 + (v - y - f * dy) ** 2
      if (error < min) { min = error; remove = i }
    }
    if (min > threshold ** 2 && path.length <= count) break
    path.splice(remove, 1)
  }
}

export function createRadar(canvas, onChange, onBeforeEdit = () => {}) {
  canvas.style.touchAction = 'none'
  const g = canvas.getContext('2d')
  const base = document.createElement('canvas')
  const surface = document.createElement('canvas')
  const cache = {surface, context: surface.getContext('2d')}
  let stamp, view, state, points = [], scope = true, zoom = 1, drag, elapsed = 0, tool = 'move'
  function draw(next, mode, time = 0, theme = themes.dark) {
    const rect = canvas.getBoundingClientRect()
    const w = rect.width, h = rect.height
    if (!w || !h) return
    const dpi = Math.min(2.5, window.devicePixelRatio || 1)
    const width = Math.max(1, Math.round(w * dpi)), height = Math.max(1, Math.round(h * dpi))
    if (width !== canvas.width || height !== canvas.height) {
      canvas.width = width
      canvas.height = height
    }
    elapsed = time
    const nextTool = mode === 'scope' ? (next.tool ?? 'move') : 'move'
    if (drag && (scope !== (mode === 'scope') || tool !== nextTool || !next.targets.includes(drag.target))) release()
    if (tool !== nextTool) canvas.style.cursor = nextTool === 'move' ? '' : 'crosshair'
    tool = nextTool
    state = next
    scope = mode === 'scope'
    view = scope ? scopeLayout(w, h, zoom) : mapLayout(w, h)
    view.theme = theme
    view.signal = theme.light ? '#00665d' : '#38ead6'
    view.palette = theme.light ? lightMap : darkMap
    const angle = (time / 3 + .04) * TAU
    g.setTransform(width / w, 0, 0, height / h, 0, 0)
    g.fillStyle = theme.paper
    g.fillRect(0, 0, w, h)
    if (scope) {
      const key = [width, height, zoom, dpi, theme.paper, theme.ink, theme.soft, theme.text].join('/')
      if (stamp !== key) {
        base.width = width
        base.height = height
        const bg = base.getContext('2d')
        bg.setTransform(width / w, 0, 0, height / h, 0, 0)
        scopeBase(bg, view)
        stamp = key
      }
      g.drawImage(base, 0, 0, w, h)
      pattern(g, view, state.gain)
      sweep(g, view, angle)
      trajectories(g, view, state, drag?.draft)
    } else {
      heatMap(g, view, state, cache)
    }
    points = targets(g, view, state, scope, angle)
  }

  function position(event) {
    const rect = canvas.getBoundingClientRect()
    return {x: event.clientX - rect.left, y: event.clientY - rect.top}
  }
  function pick(p) {
    let distance = 20, nearest = -1
    for (let i = 0; i < points.length; ++i) {
      const d = Math.hypot(points[i].x - p.x, points[i].y - p.y)
      if (d < distance || d === distance && i === state.selected) {
        nearest = i
        distance = d
      }
    }
    return nearest !== -1 ? nearest : points.findIndex(point => hitBox(p, point.box))
  }

  function withinScope(p) {
    return Math.hypot(p.x - view.cx, p.y - view.cy) <= view.r * Math.min(1, R / view.max)
  }
  function moveTo(t, x, y) {
    const a = x - view.cx, b = view.cy - y
    const distance = Math.hypot(a, b)
    t.range = Math.round(limit(distance / view.r * view.max, 0, Math.min(R, view.max)))
    if (distance > 1) t.bearing = wrap(Math.round(Math.atan2(a, b) / deg), 360)
  }
  function append(p, end = false) {
    const k = view.max / view.r
    let x = (p.x - view.cx) * k, y = (view.cy - p.y) * k
    const scale = Math.min(1, Math.min(R, view.max) / (Math.hypot(x, y) || 1))
    x = Math.round(x * scale)
    y = Math.round(y * scale)
    // Keep both rounded components inside the 1 km circle.
    if (Math.hypot(x, y) > R) {
      if (Math.abs(x) > Math.abs(y)) x -= Math.sign(x)
      else y -= Math.sign(y)
    }
    const path = drag.draft, last = path.at(-1)
    if (last && Math.hypot(x - last[0], y - last[1]) < (end ? 1 : 2 * k)) return
    path.push([x, y])
    if (path.length > 256) simplify(path, k, 128)
  }
  function release(e) {
    if (!drag || e && e.pointerId !== drag.id) return
    const {target, draft} = drag
    if (draft && e?.type === 'pointerup') {
      append(position(e), true)
      const k = view.max / view.r
      simplify(draft, 1.1 * k, 64)
      if (geometry(draft).length >= 3 * k) {
        onBeforeEdit()
        Object.assign(target, {motion: 'path', path: draft, offset: 0, drift: Math.abs(drift(target))})
        syncTarget(target)
        state.tool = 'move'
      }
    }
    held.delete(target)
    drag = null
    canvas.style.cursor = ''
    if (draft && e) onChange()
  }
  canvas.addEventListener('pointerdown', event => {
    if (drag || event.button !== 0 || !view) return
    const p = position(event)
    let index = pick(p)
    if (tool === 'erase') {
      if (index < 0) return
      onBeforeEdit()
      const selected = state.targets[state.selected]
      state.targets.splice(index, 1)
      state.selected = Math.max(0, state.targets.indexOf(selected))
      onChange()
      return
    }
    if (tool === 'path') {
      const target = state.targets[state.selected]
      if (!target || !withinScope(p)) return
      drag = {id: event.pointerId, target, draft: []}
      append(p)
    } else {
      const adding = tool === 'add'
      if (adding) {
        if (state.targets.length >= maxTargets || !withinScope(p)) return
        onBeforeEdit()
        index = state.targets.length
        const target = {motion: 'radial', speed: 0, range: 0, bearing: 0, strength: 0, drift: 20}
        moveTo(target, p.x, p.y)
        state.targets.push(target)
      }
      if (index < 0) return
      state.selected = index
      const mark = adding ? p : points[index]
      drag = {id: event.pointerId, target: state.targets[index], origin: p,
        dx: mark.x - p.x, dy: mark.y - p.y, editing: adding}
    }
    held.add(drag.target)
    canvas.setPointerCapture(event.pointerId)
    canvas.style.cursor = drag.draft ? 'crosshair' : 'grabbing'
    onChange()
  })
  canvas.addEventListener('pointermove', event => {
    const p = position(event)
    if (!drag) {
      const hit = pick(p) !== -1
      if (tool === 'erase') canvas.style.cursor = hit ? 'pointer' : 'crosshair'
      else if (tool === 'move') canvas.style.cursor = hit ? 'grab' : ''
      else canvas.style.cursor = withinScope(p) && (tool === 'add' ?
        state.targets.length < maxTargets : state.targets.length > 0) ? 'crosshair' : 'not-allowed'
      return
    }
    if (drag.id !== event.pointerId) return
    if (drag.draft) {
      append(p)
      draw(state, 'scope', elapsed, view.theme)
      return
    }
    const t = drag.target
    if (!drag.editing) {
      if (Math.hypot(p.x - drag.origin.x, p.y - drag.origin.y) < 2) return
      onBeforeEdit()
      drag.editing = true
      if (!scope || t.motion === 'path') {
        t.motion = 'radial'
        t.speed = Math.round(t.speed)
        delete t.path
        delete t.offset
      }
    }
    const x = p.x + drag.dx, y = p.y + drag.dy
    if (scope) {
      moveTo(t, x, y)
    } else {
      t.range = Math.round(limit((x - view.x) / view.width, 0, 1) * R)
      t.speed = Math.round(limit(1 - 2 * (y - view.y) / view.height, -1, 1) * V)
    }
    onChange()
  })
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(name, release)
  return {
    draw,
    reset() { release(); zoom = 1 },
    zoom(factor) { zoom = limit(zoom * factor, .75, 3) }
  }
}

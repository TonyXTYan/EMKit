// Relative monostatic echo from a thin, two-sided contour. Points are [x,y]
// in local metres (+x right, +y up). The view points FROM the origin towards
// the receiver, clockwise from +y. No automatic centring of the contour.
//
// Each patch ds scatters independently with power (n · view)² ds / perimeter.
// Combine powers incoherently, with no occlusion, material model, propagation
// loss or multiple scattering. The rectangular spectrum's range response
// is sinc²((offset - patchOffset) / resolution), with sinc(x) = sin(πx)/(πx).
// This is a geometric teaching model, not an absolute radar cross section.

const c = 299792458
const pi = Math.PI
const unit = x => Math.min(1, Math.max(0, x))

function sinc2(x) {
  if (Math.abs(x) < 1e-8) return 1
  const a = pi * x
  const s = Math.sin(a) / a
  return s * s
}

// F(t) = integral from 0 to t of sinc²(u) du. Projected range varies linearly
// along an edge, so two evaluations of F integrate a whole edge even when
// its projected length spans hundreds of resolution cells.
//
// Tabulate F once near the origin. Each interval uses four-point Gauss–Legendre
// quadrature for the area, then quintic Hermite interpolation matching F,
// F' and F'' at both ends. Precomputing the polynomials keeps each query cheap.
const cellsPerUnit = 128, outerRate = 32
const split = 64, innerCells = split * cellsPerUnit
const tabLimit = 1536
let table
function buildTable() {
  // The sidelobe envelope decays as t⁻², so a coarser grid suffices outside.
  const cells = innerCells + (tabLimit - split) * outerRate
  const coefficients = new Float64Array(6 * cells)
  let sum = 0, correction = 0, first = 1 / cellsPerUnit, second = 0
  for (let i = 0; i < cells; ++i) {
    const inner = i < innerCells
    const h = 1 / (inner ? cellsPerUnit : outerRate)
    if (i === innerCells) {
      first *= cellsPerUnit / outerRate
      second *= (cellsPerUnit / outerRate) ** 2
    }
    const t = inner ? (i + 1) * h : split + (i + 1 - innerCells) * h
    const m = t - h / 2, a = .8611363115940526 * h / 2, b = .3399810435848563 * h / 2
    const area = h / 2 * (
      .3478548451374538 * (sinc2(m - a) + sinc2(m + a)) +
      .6521451548625461 * (sinc2(m - b) + sinc2(m + b))
    )
    const s = Math.sin(pi * t) / (pi * t)
    const nextFirst = h * s * s
    const nextSecond = h * h * s * (Math.cos(pi * t) - s) / t
    const A = area - first - second
    const B = nextFirst - first - 2 * second
    const C = nextSecond - second
    coefficients.set([sum, first, second, 10*A - 4*B + C, 7*B - 15*A - 2*C, 6*A - 3*B + C], 6 * i)
    const delta = area - correction, next = sum + delta
    correction = (next - sum) - delta
    sum = next
    first = nextFirst
    second = nextSecond
  }
  return coefficients
}
function primitive(t) {
  const x = Math.abs(t)
  let value
  if (x < tabLimit) {
    table ??= buildTable()
    const u = x < split ? x * cellsPerUnit : innerCells + (x - split) * outerRate
    const cell = Math.floor(u), f = u - cell, j = 6 * cell
    value = table[j] + f * (table[j+1] + f * (table[j+2] + f * (table[j+3] +
      f * (table[j+4] + f * table[j+5]))))
  } else {
    // Integration by parts of the tail, equivalently the large-z expansion
    // of [Si(z) - (1-cos z)/z]/π at z=2πx. Retain terms through z^(-8).
    const z = 2 * pi * x, q = 1 / (z * z)
    const cosine = 2 - q * (24 - 720 * q)
    const sine = 1 - q * (6 - q * (120 - 5040 * q))
    value = .5 - (1 / z + q * (Math.sin(z) * sine - Math.cos(z) * cosine / z)) / pi
  }
  return t < 0 ? -value : value
}

function direction(angle) {
  if (!Number.isFinite(angle)) throw new TypeError('Expected a finite viewing angle')
  const a = (angle % 360) * pi / 180
  const x = Math.sin(a), y = Math.cos(a)
  return [Math.abs(x) < 1e-15 ? 0 : x, Math.abs(y) < 1e-15 ? 0 : y]
}

/**
 * Prepare a snapshot of one target for a given viewing angle and bandwidth.
 * power and aspect(angleDeg) give total relative scattering, not peak-bin
 * height. span gives geometric near/far offsets in metres even for dark edges.
 * profile(offsetMetres) gives range-resolved relative power. profileSamples
 * includes both endpoints. Empty or zero-length outlines produce zero power.
 */
export function prepareResponse(shape, bandwidthMHz) {
  if (!Number.isFinite(bandwidthMHz) || bandwidthMHz <= 0) {
    throw new RangeError('Bandwidth must be positive and finite')
  }
  const points = shape.points
  if (!Array.isArray(points) || points.some(p => !Array.isArray(p) ||
      !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) {
    throw new TypeError('Expected pairs of finite coordinates')
  }
  const [vx, vy] = direction(shape.angle ?? 0)
  const scale = 2e6 * bandwidthMHz / c
  const edges = []
  let length = 0, xx = 0, xy = 0, yy = 0
  let near = Infinity, far = -Infinity
  const count = shape.closed ? points.length : points.length - 1
  for (let i = 0; i < count; ++i) {
    const [x, y] = points[i], [X, Y] = points[(i + 1) % points.length]
    const dx = X - x, dy = Y - y, L = Math.hypot(dx, dy)
    if (!L) continue
    length += L
    // The second moment of the tangents gives all aspects in constant time.
    xx += dx * dx / L
    xy += dx * dy / L
    yy += dy * dy / L
    const a = -(x * vx + y * vy), b = -(X * vx + Y * vy)
    near = Math.min(near, a, b)
    far = Math.max(far, a, b)
    const weight = (dx * vy - dy * vx) ** 2 / L
    if (!weight) continue
    edges.push({a, b, delta: (b - a) * scale, weight})
  }
  function aspect(angleDeg) {
    if (!length) return 0
    const [x, y] = direction(angleDeg)
    return unit((xx*y*y - 2*xy*x*y + yy*x*x) / length)
  }
  const power = aspect(shape.angle ?? 0)
  const span = length ? [near || 0, far || 0] : [0, 0]
  function profile(offsetMetres) {
    if (!power) return 0
    let total = 0, previous = NaN, previousIntegral = 0
    for (const edge of edges) {
      const w = Math.abs(edge.delta)
      let mean
      if (w < .001) {
        // Avoid subtracting nearly equal primitives at broadside.
        const t = (offsetMetres - (edge.a + edge.b) * .5) * scale
        const d = w / Math.sqrt(12)
        mean = w < 1e-7 ? sinc2(t) : .5 * (sinc2(t - d) + sinc2(t + d))
      } else {
        // Adjacent segments share one endpoint of the projected interval.
        const start = edge.a === previous ? previousIntegral : primitive((offsetMetres - edge.a) * scale)
        previousIntegral = primitive((offsetMetres - edge.b) * scale)
        previous = edge.b
        mean = (start - previousIntegral) / edge.delta
      }
      total += edge.weight * mean
    }
    return Math.min(power, Math.max(0, total / length))
  }
  function profileSamples(startOffset, endOffset, count) {
    const values = new Float64Array(count)
    const step = count > 1 ? (endOffset - startOffset) / (count - 1) : 0
    for (let i = 0; i < count; ++i) values[i] = profile(startOffset + i * step)
    return values
  }
  return {power, span, profile, profileSamples, aspect}
}

import assert from 'node:assert/strict'
import {prepareResponse} from '../web/response.js'

function close(actual, expected, tolerance = 2e-11) {
  assert.ok(Math.abs(actual - expected) <= tolerance, actual + ' ≠ ' + expected)
}
const make = (points, angle = 0, closed = false) => ({points, angle, closed})
const line = make([[-3, 2], [4, 2]])
// 1 m resolution. The target is north of the origin, hence 2 m nearer.
const front = prepareResponse(line, 149.896229)
assert.deepEqual(front.span, [-2, -2])
close(front.power, 1)
close(front.profile(-2), 1)
close(front.profile(-1.5), 4 / Math.PI ** 2)
close(front.profile(-3), 0)
close(front.aspect(60), .25)
close(front.aspect(90), 0)
close(front.aspect(180), 1)
const end = prepareResponse({...line, angle:90}, 1)
assert.deepEqual(end.span, [-4, 3])
close(end.power, 0)
close(end.profile(0), 0)

// A square always has equal total weight in two perpendicular directions.
const square = prepareResponse(make([[2,2],[-2,2],[-2,-2],[2,-2]], 0, true), 149.896229)
for (const angle of [-81,0,17,45,135,287,360]) close(square.aspect(angle), .5)
close(square.profile(-2), .25)
close(square.profile(2), .25)
close(square.profile(0), 0)
const triangle = make([[0,0],[3,0],[3,4]])
close(prepareResponse(triangle, 100).power, 3/7)
close(prepareResponse({...triangle, closed:true}, 100).power, .4)

for (const points of [[], [[2,2]], [[2,2],[2,2]]]) {
  const zero = prepareResponse(make(points, 20, true), 2000)
  close(zero.power, 0)
  close(zero.aspect(315), 0)
  close(zero.profile(0), 0)
  assert.deepEqual(zero.span, [0,0])
}
assert.throws(() => prepareResponse(line, 0), RangeError)
assert.throws(() => prepareResponse(make([[0,0],[NaN,5]]), 100), TypeError)

const shape = make([[-8,4],[2,16],[3,-7],[-2,3]], 23, true)
const model = prepareResponse(shape, 360)
const reverse = prepareResponse({...shape, points:[...shape.points].reverse()}, 360)
const opposite = prepareResponse({...shape, angle:203}, 360)
const rotated = prepareResponse(make(shape.points.map(([x,y])=>[y,-x]), 113, true), 360)
const subdivided = prepareResponse(make([[-8,4],[-3,10],[-3,10], ...shape.points.slice(1)], 23, true), 360)
const shift = [1.3, -4.7]
const shifted = prepareResponse(make(shape.points.map(([x,y])=>[x+shift[0],y+shift[1]]), 23, true), 360)
const delta = -shift[0]*Math.sin(23*Math.PI/180) - shift[1]*Math.cos(23*Math.PI/180)
const vector = model.profileSamples(-20, 20, 81)
assert.equal(vector.length, 81)
assert.equal(model.profileSamples(-20, 20, 0).length, 0)
close(model.profileSamples(-20, 20, 1)[0], model.profile(-20))
for (let i = 0; i < vector.length; ++i) {
  const d = i / 2 - 20, p = model.profile(d)
  assert.ok(p >= 0 && p <= model.power)
  close(vector[i], p)
  close(opposite.profile(-d), p)
  close(reverse.profile(d), p)
  close(rotated.profile(d), p)
  close(subdivided.profile(d), p)
  close(shifted.profile(d + delta), p)
}
for (let angle = -90; angle < 360; angle += 3) {
  close(model.aspect(angle), prepareResponse({...shape, angle}, 100).power)
  close(model.aspect(angle), model.aspect(angle+180))
  close(model.aspect(angle) + model.aspect(angle+90), 1)
}

// Independent calculation using composite Simpson integration over actual
// patches along each edge, without a range antiderivative or table.
function direct(shape, bw, d) {
  const a = shape.angle * Math.PI / 180, vx = Math.sin(a), vy = Math.cos(a)
  const resolution = 149.896229 / bw
  const points = shape.closed ? [...shape.points, shape.points[0]] : shape.points
  let length = 0, total = 0
  for (let i = 1; i < points.length; ++i) {
    const [x,y] = points[i-1], [X,Y] = points[i]
    const L = Math.hypot(X-x,Y-y)
    if (!L) continue
    length += L
    const projected = (X-x)*vx + (Y-y)*vy
    const n = 2 * Math.ceil(128 * Math.max(1, Math.abs(projected) / resolution))
    let sum = 0
    for (let j = 0; j <= n; ++j) {
      const phase = Math.PI * (d + x*vx + y*vy + projected*j/n) / resolution
      const response = phase === 0 ? 1 : (Math.sin(phase) / phase) ** 2
      sum += (j === 0 || j === n ? 1 : j % 2 ? 4 : 2) * response
    }
    total += L * (1 - (projected/L) ** 2) * sum / (3*n)
  }
  return total / length
}

let worst = 0
for (const bw of [1, 100, 2000]) {
  for (const target of [shape, make([[-20,30],[30,-20]], 41), make([[-1,0],[1,0]], .0001)]) {
    const response = prepareResponse(target, bw)
    for (const offset of [-50,-4,-.1,0,.09,1.45,11,50,185]) {
      const expected = direct(target, bw, offset)
      const actual = response.profile(offset)
      worst = Math.max(worst, Math.abs(actual - expected))
      close(actual, expected, 5e-10)
    }
  }
}
console.log('Shape response tests passed. Worst absolute patch integration difference', worst)

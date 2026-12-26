import assert from 'node:assert/strict'
import {defaults, advance, echo, metrics, mapPower, syncTarget, echoProfile, createRadar} from '../web/radar.js'
const close = (got, expected, tol = 1e-10) => assert.ok(Math.abs(got - expected) < tol, got + ' ≠ ' + expected)

// 0.1 m wavelength, 0.1 s dwell, 10 m range resolution.
const radar = {frequency: 2.99792458, bandwidth: 14.9896229, dwell: 100, selected: 0,
  targets: [{range: 149.896229, speed: 25, bearing: 20}]}
const m = metrics(radar)
close(m.delay, 1)
close(m.doppler, 500)
close(m.rangeResolution, 10)
close(m.velocityResolution, .5)

const r = radar.targets[0].range
close(echo(radar, r), 1)
close(echo(radar, r + 5), 4 / Math.PI ** 2)
close(echo(radar, r - 10), 0)
close(mapPower(radar, r, 25), 1)
close(mapPower(radar, r + 5, 25.25), 16 / Math.PI ** 4)
close(mapPower(radar, r, 24.5), 0)

// Incoherent point targets at equal range can resolve in velocity.
radar.targets.push({...radar.targets[0], speed: -25, bearing: 180})
close(echo(radar, r), 2)
close(mapPower(radar, r, -25), 1)
close(mapPower(radar, r, 25), 1)
radar.selected = 1
close(metrics(radar).doppler, -500)
radar.gain = bearing => bearing === 20 ? 0.5 : 0
close(echo(radar, r), .25)
close(mapPower(radar, r, -25), 0)
close(mapPower(radar, r, 25), .25)

// Preserve signs, fold long steps onto the display and reverse exactly on contact.
const track = {targets: [
  {range: 12, speed: 20}, {range: 970, speed: -30}, {range: 0, speed: 0}
]}
advance(track, 1)
close(track.targets[0].range, 8)
close(track.targets[0].speed, -20)
close(track.targets[1].range, 1000)
close(track.targets[1].speed, 30)
close(track.targets[2].range, 0)
const a = structuredClone(defaults), b = structuredClone(defaults)
advance(a, 431)
for (let i = 0; i < 431; ++i) advance(b, 1)
assert.deepEqual(a, b)

// No selection still has well-defined range and velocity resolution.
const empty = {...radar, targets: []}
assert.deepEqual(metrics(empty), {...m, delay: null, doppler: null})
close(echo(empty, 400), 0)
close(mapPower(empty, 400, 0), 0)
const group = {...radar, gain: null,
  targets: Array.from({length: 12}, () => ({range: r, bearing: 20, speed: 25, strength: 0}))}
close(echo(group, r), 12)
close(mapPower(group, r, 25), 12)
group.gain = () => .5
for (const target of group.targets) target.strength = -10
close(echo(group, r), .3)
close(mapPower(group, r, 25), .3)
const profile = echoProfile(group)
for (const x of [0, r, 200, 982]) close(profile(x), echo(group, x))

// Resolve a 6 m × 20 m rectangular contour. Two horizontal edges at ±10 m
// each account for 6/52 of the integrated return when viewed from the north.
const outline = {points: [[-3,10],[3,10],[3,-10],[-3,-10]], closed: true, angle: 0}
const rectangle = {range:r, bearing:20, speed:25, strength:-10, shape:outline}
const composed = {...radar, selected:0, targets:[rectangle]}
const weight = .25 * .1
close(echo(composed, r), 0)
close(echo(composed, r + 10), weight * 6 / 52)
close(mapPower(composed, r - 10, 25), weight * 6 / 52)
close(mapPower(composed, r - 10, 25.5), 0)
const mixed = {...composed, targets:[rectangle, {range:r+10, bearing:20, speed:25}]}
close(echo(mixed, r + 10), .25 + weight * 6 / 52)
close(mapPower(mixed, r + 10, 25), .25 + weight * 6 / 52)
const saved = echoProfile(mixed)
for (const sample of [0, r-10, r, r+10, r+12, 1000]) close(saved(sample), echo(mixed, sample))
// Reuse prepared geometry only if the coordinates, viewing angle, closure
// and bandwidth are unchanged. An existing frame must remain a snapshot.
outline.closed = false
close(echo(composed, r + 10), weight * 6 / 32)
outline.angle = 90
close(echo(composed, r - 3), weight * 20 / 32)
outline.points[1][0] = outline.points[2][0] = 5
close(echo(composed, r - 5), weight * 20 / 36)
composed.bandwidth *= 2
close(echo(composed, r), 0)
close(saved(r + 10), .25 + weight * 6 / 52)
rectangle.bearing = 180
close(echo(composed, r - 5), 0)
composed.gain = null
close(echo(composed, r - 5), .1 * 20 / 36)

// Orbit velocity is tangential. Even if the old radial speed field is stale,
// no radial Doppler shift should be generated.
const orbit = {motion: 'orbit', range: 100, bearing: 270, drift: 10, speed: 40}
const scene = {...defaults, targets: [orbit]}
close(metrics(scene).doppler, 0)
close(mapPower(scene, 100, 0), 1)
advance(scene, Math.PI * 5)
close(orbit.bearing, 0)
close(orbit.range, 100)
close(orbit.speed, 0)
orbit.drift = -10
advance(scene, Math.PI * 5)
close(orbit.bearing, 270)
orbit.range = 0
advance(scene, 2)
close(orbit.bearing, 270)

// Along the polyline, compare the closing speed to the derivative of range.
// The 3-4-5 triangle starts with velocity pointing eastward away from the receiver.
const path = {motion: 'path', path: [[300,400],[400,400],[400,400],[400,0]], drift: 20}
syncTarget(path)
close(path.range, 500)
close(path.bearing, 36.86989764584402)
close(path.speed, -12)
advance({targets:[path]}, 5)
close(path.speed, 20 / Math.SQRT2)
advance({targets:[path]}, 20)
close(path.range, 400)
close(path.bearing, 90)
close(path.speed, 0)
advance({targets:[path]}, 15)
close(path.speed, -12)
advance({targets:[path]}, 10)
close(path.offset, 0)
close(path.speed, -12)
const through = {motion: 'path', path: [[-50,0],[50,0]], drift: 25}
advance({targets:[through]}, 2)
close(through.range, 0)
close(through.speed, -25)
close(through.bearing, 90)
advance({targets:[through]}, 2)
close(through.speed, 25)
advance({targets:[through]}, 4000)
close(through.range, 50)
close(through.speed, 25)
for (const d of [33,120,237,407,523,700,987]) {
  path.offset = d
  syncTarget(path)
  const h = 1e-4
  const before = syncTarget({...path, offset:d - h * path.drift})
  const after = syncTarget({...path, offset:d + h * path.drift})
  close(path.speed, (before.range - after.range) / (2 * h), 2e-8)
}

// Minimal canvas test double exercises pointer capture logic, edit grouping,
// responsive rendering and transitions without browser or native dependencies.
const g = new Proxy({
  measureText:t => ({width: t.length * 7}),
  createImageData:(width,height) => ({width, height, data:new Uint8Array(width*height*4)})
}, {get:(target,key) => key in target ? target[key] : () => g})
const events = {}
const canvas = {
  style:{}, getContext:()=>g, setPointerCapture(){},
  getBoundingClientRect:()=>({left:0,top:0,width:600,height:468}),
  addEventListener:(name, listener)=>{events[name] = listener}
}
globalThis.window = {devicePixelRatio:1}
globalThis.document = {createElement:()=>canvas}
const sim = {...defaults, tool:'add', targets:[]}
let mode = 'scope', changes = 0
const app = createRadar(canvas, () => app.draw(sim, mode), () => changes++)
const pointer = (type, x, y) => events['pointer' + type]({type:'pointer' + type, clientX:x, clientY:y, button:0, pointerId:1})
function tool(name) {
  sim.tool = name
  app.draw(sim, mode)
}
app.draw(sim, mode)
pointer('down', 0, 0)
assert.equal(changes, 0)
pointer('down', 300, 134)
pointer('move', 400, 234)
pointer('up', 400, 234)
assert.equal(changes, 1)
close(sim.targets[0].range, 500)
close(sim.targets[0].bearing, 90)
tool('path')
pointer('down', 200, 234)
pointer('move', 300, 134)
pointer('move', 400, 234)
pointer('up', 400, 234)
assert.equal(changes, 2)
assert.deepEqual(sim.targets[0].path, [[-500,0],[0,500],[500,0]])
close(sim.targets[0].bearing, 270)
close(sim.targets[0].speed, 20 / Math.SQRT2)
assert.equal(sim.tool, 'move')
tool('path')
pointer('down', 220, 210)
pointer('move', 234, 211)
pointer('cancel', 250, 220)
assert.equal(changes, 2)
assert.equal(sim.targets[0].path.length, 3)
pointer('down', 400, 234)
for (let i=1; i<=360; ++i) pointer('move', 300 + 180*Math.cos(i/24), 234 + 170*Math.sin(i/24))
pointer('up', 500, 434)
assert.equal(changes, 3)
assert.ok(sim.targets[0].path.length <= 64)
assert.ok(sim.targets[0].path.every(v => Math.hypot(...v) <= 1000))
mode = 'doppler'
sim.targets[0].shape = outline
tool('erase')
const markY = 40 + (40 - sim.targets[0].speed) / 80 * (468 - 95)
pointer('down', 321, markY)
pointer('move', 350, 160)
pointer('move', 355, 130)
pointer('up', 355, 130)
assert.equal(changes, 4)
assert.equal(sim.targets[0].motion, 'radial')
mode = 'scope'
tool('add')
for (let i = 0; i < 12; ++i) {
  pointer('down', 300, 134)
  pointer('up', 300, 134)
}
assert.equal(sim.targets.length, 12)
assert.equal(changes, 15)
tool('erase')
for (let i = 0; i < 11; ++i) pointer('down', 300, 134)
assert.equal(sim.targets.length, 1)
assert.equal(changes, 26)
assert.equal(sim.selected, 0)
console.log('Radar model and editing tests passed')

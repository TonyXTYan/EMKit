import assert from 'node:assert/strict'
import {createWaves, fieldAt} from '../web/waves.js'
import {power} from '../web/antenna.js'

const source = {x:1, y:2, amp:.3, phase:90}
const out = [0, 0]
const close = (x, y, tol=1e-10) => assert.ok(Math.abs(x-y) < tol, x+' vs '+y)
// A quarter-cycle advance means the coefficient of sin(ωt) is negative.
fieldAt(1, 3, [source], out)
close(out[0], 0)
close(out[1], -1)
fieldAt(1, -3, [source], out)
close(out[1], -.2)
fieldAt(1, 2, [source], out)
close(out[1], -1/.15)
for (const arrangement of [[], [{...source, amp:0}], [source, {...source, phase:-90}]]) {
  fieldAt(-2.1, 1.4, arrangement, out)
  close(Math.hypot(...out), 0)
}
fieldAt(1, 3, [source, {...source, amp:.9, phase:-90}], out)
close(out[1], .5)

// Non-symmetric sources exercise both coordinates, weights and phase signs.
const sources = [source, {x:.5, y:-1, amp:.9, phase:-35}, {x:-1, y:.7, amp:.1, phase:160}]
for (const [x,y] of [[-1,1],[3,0],[.5,-1],[1.25,-2.7]]) {
  for (const display of [false,true]) {
    fieldAt(x, y, sources, out, display)
    for (const t of [0, .13, .37, .6]) {
      const expected = sources.reduce((sum, s) => {
        const r = Math.hypot(x-s.x, y-s.y)
        return sum + s.amp * Math.cos(2*Math.PI*(t-r+s.phase/360))/Math.max(.15,r)
      }, 0) / 1.3
      const actual = out[0]*Math.cos(2*Math.PI*t) + out[1]*Math.sin(2*Math.PI*t)
      close(actual, expected, display ? .0007 : 1e-10)
    }
  }
}
// The same asymmetric array should give the far-field power in every
// quadrant as the observation distance grows.
for (const bearing of [-146, -71, 13, 71, 163]) {
  const angle = bearing*Math.PI/180, r = 1e6
  fieldAt(r*Math.sin(angle), r*Math.cos(angle), sources, out)
  close((r*Math.hypot(...out))**2, power({type:'custom',sources}, bearing), 5e-5)
}

// Exercise gesture semantics with a minimal canvas double, including undo
// boundaries, snapping, and the full-resolution redraw on pointer release.
const events = {}, sizes = [], history = []
const ctx = new Proxy({
  createImageData(width, height) {
    sizes.push(width*height)
    return {width, height, data:new Uint8ClampedArray(width*height*4)}
  }
}, {get:(target, key) => target[key] ?? (() => {})})
const canvas = {
  getContext: () => ctx, style:{},
  getBoundingClientRect: () => ({width:360, height:318}),
  addEventListener(name, listener) { events[name] = listener },
  setPointerCapture() {}, setAttribute() {}
}
const state = {type:'custom', sources:[], selected:0, tool:'add', snap:true, frequency:2.4, backed:true}
let edits = 0
globalThis.document = {createElement: () => canvas}
const waves = createWaves(canvas, change => {
  if (change === 'edit') edits++
  waves.draw(state, 0)
}, () => history.push(structuredClone(state.sources)))
delete globalThis.document
waves.draw(state, 0)
function pointer(type, x, y) {
  events['pointer'+type]({pointerId:1, button:0, offsetX:x, offsetY:y})
}
// For this compact viewport, origin is (180,180) with 30 pixels per λ.
pointer('down', 180, 180)
pointer('move', 211, 152)
pointer('move', 217, 122)
pointer('up', 217, 122)
assert.deepEqual(state.sources, [{x:1.25, y:2, amp:1, phase:0}])
assert.equal(state.tool, 'add')
assert.deepEqual(history, [[]])
assert.ok(sizes.at(-1) > sizes[0])
pointer('down', 180, 180)
pointer('up', 180, 180)
assert.equal(state.selected, 1)
state.tool = 'move'
pointer('down', 218, 120)
pointer('up', 218, 120)
assert.equal(state.selected, 0)
assert.equal(history.length, 2)
state.snap = false
pointer('down', 218, 120)
pointer('move', 219, 118)
pointer('up', 219, 118)
assert.deepEqual(state.sources[0], {x:1.28, y:2.07, amp:1, phase:0})
assert.equal(history.length, 3)
state.tool = 'probe'
const beforeProbe = edits
pointer('down', 180, 180)
pointer('move', 204, 141)
pointer('up', 204, 141)
assert.equal(edits, beforeProbe)
state.tool = 'erase'
pointer('down', 50, 90)
pointer('move', 180, 180)
pointer('up', 180, 180)
assert.equal(state.sources.length, 2)
pointer('down', 180, 180)
pointer('up', 180, 180)
assert.equal(state.sources.length, 1)
assert.equal(history.length, 4)
state.tool = 'add'
state.sources = Array.from({length:16}, () => ({...source}))
waves.draw(state, 0)
pointer('down', 180, 180)
assert.equal(state.sources.length, 16)
assert.equal(history.length, 4)
console.log('Custom source amplitudes, phases and gestures passed')

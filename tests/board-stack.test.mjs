import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {
  decode, encode, layerMask, preset, setLayers, validate
} from '../labs/radio/web/board/board.js'
import {
  at, boardSolver, bottom, feedPoint, height, inset, width
} from '../labs/radio/web/board/fdtd.js'
import {initWasm} from '../labs/radio/web/wasm.js'

const cell = (x, y) => x + y*width
const node = (x, y, z) => at(x+inset, y+inset, bottom+z)
const ids = ['back','1','2','3','top']
function stack() {
  const b = setLayers(preset('empty'), 4)
  b.ground = false
  b.er = 4.25
  ids.forEach((id, i) => {
    const mask = layerMask(b, id)
    for (const [x,y] of [[i,0], [width-1,i], [width-1,height-1], [18+i,22], [19+i,22]]) {
      mask[cell(x,y)] = 1
    }
  })
  const vias = layerMask(b,'via')
  for (const [x,y] of [[0,0], [0,3], [width-1,height-1], [19,22]]) vias[cell(x,y)] = 1
  return b
}

test('Board stack · legacy and multilayer files round trip independently', () => {
  const old = preset('loop')
  const v1 = encode(old)
  assert.equal(JSON.parse(v1).version, 1)
  assert.deepEqual(decode(v1), old)
  const b = stack()
  b.ground = true
  const v2 = encode(b)
  assert.equal(JSON.parse(v2).version, 2)
  assert.ok(v2.length<=4096)
  const link = new URL('https://example.org/lab/pcb/')
  link.hash = 'board='+encodeURIComponent(v2)
  const restored = decode(decodeURIComponent(link.hash.slice(7)))
  assert.deepEqual(restored, b)
  // A full ground masks the back traces but preserves them in the design.
  assert.ok(restored.back.some(Boolean))
  restored.back.fill(0)
  assert.ok(b.back.some(Boolean))
  const first = restored.inner[0]
  setLayers(restored, 2)
  assert.equal(restored.inner.length, 1)
  assert.equal(restored.inner[0], first)
  assert.throws(() => layerMask(restored,'2'))
  setLayers(restored, 4)
  assert.ok(layerMask(restored,'3').every(bit=>!bit))
  assert.notEqual(restored.inner[1],restored.inner[2])
  assert.deepEqual(restored.metal,b.metal)
  assert.deepEqual(restored.vias,b.vias)
  assert.deepEqual(decode(encode(restored)),restored)
})

test('Board stack · reject malformed, nonbinary, sparse and out-of-stack masks', () => {
  const b = stack(), obj = JSON.parse(encode(b))
  const bits = new Uint8Array(width*height)
  bits[51] = 2
  for (const patch of [
    {back:new Float32Array(width*height)}, {vias:bits}, {inner:[bits]},
    {inner:new Array(1)}, {inner:null}, {layers:3}, {vias:new Uint8Array(1)}
  ]) assert.throws(()=>validate({...b,...patch}))
  for (const patch of [
    {version:1}, {version:3}, {inner:obj.back}, {inner:[obj.back,null]},
    {inner:Array(4).fill(obj.back)}, {layers:2}, {back:''}, {vias:'not base64'}
  ]) assert.throws(()=>decode(JSON.stringify({...obj,...patch})))
  assert.throws(()=>setLayers(b,5))
  assert.throws(()=>layerMask(b,'4'))
})

test('Board stack · sheet boundaries, through-vias and unmasked dielectric edges', () => {
  const b = stack()
  for (const ground of [false,true]) {
    const f = boardSolver({...b,ground}).fields
    // Independent construction by enumerating the oriented edges of
    // each painted square, including the positive board perimeter.
    const edges = [new Set(), new Set(), new Set()]
    ids.forEach((id,z) => layerMask(b,id).forEach((bit,i) => {
      if (!bit && !(z===0 && ground)) return
      const x=i%width, y=Math.floor(i/width)
      edges[0].add(node(x,y,z)).add(node(x,y+1,z))
      edges[1].add(node(x,y,z)).add(node(x+1,y,z))
    }))
    b.vias.forEach((bit,i) => {
      if (bit) for (let z=0; z<4; z++) edges[2].add(node(i%width,Math.floor(i/width),z))
    })
    // Check each coefficient against the mean of the four adjacent cells.
    for (let z=0; z<=4; z++) for (let y=0; y<=height; y++) for (let x=0; x<=width; x++) {
      const i = node(x,y,z), pos = [x,y,z], size = [width,height,4]
      for (let d=0; d<3; d++) {
        let filled = 0
        for (let u=0; u<=1; u++) for (let v=0; v<=1; v++) {
          const p = pos.slice()
          p[(d+1)%3] -= u
          p[(d+2)%3] -= v
          if (p.every((a,j)=>a>=0 && a<size[j])) filled++
        }
        const coeff = edges[d].has(i) ? 0 : Math.fround(.55/(1+(b.er-1)*filled/4))
        assert.equal([f.ax,f.ay,f.az][d][i], coeff)
      }
    }
  }
})

test('Board stack · via rejects an electric update while its neighbour responds', async () => {
  const bytes = readFileSync(new URL('../labs/radio/web/wasm-radio.wasm',import.meta.url))
  assert.equal(await initWasm(bytes),true)
  const b = stack()
  b.feed = [19,22]
  const pin = feedPoint(b)
  assert.equal(Math.hypot(pin[0]-inset-19,pin[1]-inset-22),1)
  for (const fast of [false,true]) {
    const solver = boardSolver(b,fast), f = solver.fields
    assert.equal(f.backend,fast ? 'wasm-simd' : 'js')
    for (let z=0; z<4; z++) f.hy[node(19,22,z)] = 1
    f.step()
    for (let z=0; z<4; z++) {
      assert.equal(f.ez[node(19,22,z)], 0)
      assert.equal(f.ez[node(20,22,z)], Math.fround(-.55/b.er))
    }
    const voltage = solver.advance()
    for (let z=0; z<4; z++) {
      assert.equal(f.ez[node(19,22,z)], 0)
      assert.equal(f.ez[at(...pin,bottom+z)],Math.fround(voltage/(4*.002)))
    }
  }
})

test('Board stack · TMz uses only the top mask, retaining the other layers for 3D', () => {
  const b = stack()
  b.volume = false
  b.feed = [0,3]
  const copy = decode(encode(b))
  assert.deepEqual(copy,b)
  assert.deepEqual(feedPoint(copy), [inset,inset+3])
  const {back,inner,vias,...single} = copy
  const multi = boardSolver(copy), plain = boardSolver(single)
  for (let i=0; i<24; i++) { multi.advance(); plain.advance() }
  for (const field of ['ez','hx','hy']) assert.deepEqual(multi.fields[field],plain.fields[field])
})

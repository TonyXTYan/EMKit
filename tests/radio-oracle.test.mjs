import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {initWasm} from '../labs/radio/web/wasm.js'
import {power} from '../labs/radio/web/antenna.js'
import {fieldAt} from '../labs/radio/web/waves.js'
import {metrics, mapPower} from '../labs/radio/web/radar.js'
import {prepareSurface} from '../labs/radio/web/surface.js'
import {at, lattice, S} from '../labs/radio/web/board/fdtd.js'

const ref = JSON.parse(readFileSync(new URL('../oracle/radio/reference.json', import.meta.url), 'utf8'))

function comparison(t, tolerance = 2e-14) {
  let worst = -1, sample, count = 0
  t.after(() => t.diagnostic(`${count} values, largest absolute error ${worst} at ${sample}`))
  return (name, actual, expected) => {
    const error = Math.abs(actual - Number(expected))
    if (error > worst) { worst = error; sample = name }
    ++count
    assert.ok(error <= tolerance, `${name} got ${actual}, expected ${expected} ± ${tolerance}`)
  }
}

test('Radio oracle · uniform array compared with feed-pair counts', t => {
  const check = comparison(t)
  for (const row of ref.arrays) {
    check(`n=${row.elements}, az=${row.az}°`, power({type:'array', ...row}, row.az, row.el), row.power)
  }
})

test('Radio oracle · planar feeds and signed wave probe quadratures', t => {
  const check = comparison(t)
  for (const {feeds, az, el, probe, power: expected, field} of ref.custom) {
    const sources = feeds.map(([x, y, amp, phase]) => ({x, y, amp, phase}))
    check(`custom at ${az}°`, power({type:'custom', sources}, az, el), expected)
    const out = []
    fieldAt(...probe, sources, out)
    field.forEach((value, i) => check(`probe (${probe}) component ${i}`, out[i], value))
  }
})

test('Radio oracle · round-trip delay, signed Doppler and off-grid point response', t => {
  const check = comparison(t, 5e-13)
  for (const row of ref.radar) {
    const state = {...row, selected:0, targets:[{range:row.range, speed:row.speed}]}
    const result = {...metrics(state), mapPower:mapPower(state, ...row.sample)}
    for (const key of ['delay', 'doppler', 'rangeResolution', 'velocityResolution', 'mapPower']) {
      check(`${row.frequency} GHz ${key}`, result[key], row[key])
    }
  }
})

test('Radio oracle · mixed facets, area weighting and signed range span', t => {
  const check = comparison(t)
  const triangles = ref.faces.map(([a, b, c]) => ({a, b, c}))
  for (const row of ref.surfaces) {
    const result = prepareSurface(triangles, row.az, row.el, 10)
    check(`power ${row.az}°`, result.power, row.power)
    check(`aspect ${row.az}°`, result.aspect(row.az), row.power)
    for (const key of ['weights', 'span']) {
      row[key].forEach((v, i) => check(`${key}[${i}] ${row.az}°`, result[key][i], v))
    }
  }
})

const wasm = readFileSync(new URL('../labs/radio/web/wasm-radio.wasm', import.meta.url))

test('Radio oracle · SIMD angular sweep', async t => {
  assert.equal(await initWasm(wasm), true)
  const check = comparison(t)
  // Repeat the same faces to activate the large-mesh cache without changing the mean.
  const triangles = Array.from({length:24}, () => ref.faces).flat().map(([a,b,c]) => ({a,b,c}))
  for (const row of ref.surfaces) {
    const model = prepareSurface(triangles, row.az, row.el, 10)
    for (let az=0; az<8; az++) model.aspect(az)
    check(`SIMD aspect ${row.az}°`, model.aspect(row.az), row.power)
  }
})

for (const backend of ['js', 'wasm-simd']) for (const row of ref.yee) {
  test(`Radio oracle · ${backend} oriented edge/face incidence after two Yee steps in ${row.volume ? 3 : 2}D`, async t => {
    const check = comparison(t, 2e-7)
    assert.equal(S, 11/20)
    if (backend === 'wasm-simd') assert.equal(await initWasm(wasm), true)
    const f = lattice(row.volume, 0, backend === 'wasm-simd')
    assert.equal(f.backend, backend)
    const offset = (x, y, z) => at(12+x, 12+y, row.volume ? 12+z : 0)
    const fields = ['ex', 'ey', 'ez', 'hx', 'hy', 'hz']
    for (const a of [f.ax, f.ay, f.az]) a.fill(S/row.er)
    fields.forEach((key, i) => { f[key][offset(0, 0, 0)] = row.start[i] })
    f.step()
    f.step()
    row.probes.forEach((probe, i) => fields.forEach((key, j) => {
      check(`${key}(${probe})`, f[key][offset(...probe)], row.values[i][j])
    }))
  })
}

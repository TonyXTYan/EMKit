import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {at, lattice, nx, ny, nz, stride, S} from '../labs/radio/web/board/fdtd.js'
import {initWasm} from '../labs/radio/web/wasm.js'

const wasm = readFileSync(new URL('../labs/radio/web/wasm-radio.wasm', import.meta.url))
const offsets = [1, nx, stride]
const centre = at(nx/2, ny/2, nz/2)
const axes = ['x', 'y', 'z']

// Relative permittivity on each edge. Powers of two keep the ratios between
// the stored binary32 coefficients exact. All three components vary.
function epsilon(p, axis) {
  return 2 ** ((p + Math.floor(p/nx) + Math.floor(p/stride) + axis) % 3)
}

// Net outward flux over the six faces of a unit cell (H) or a dual cell
// (D). Omit the common cell area. E and Z₀H are in V/m, D is scaled by 1/ε₀.
function flux(f, p, kind) {
  let sum = 0
  for (const [axis, offset] of offsets.entries()) {
    const q = p - offset
    if (kind === 'D') {
      const e = f['e'+axes[axis]]
      sum += epsilon(p, axis)*e[p] - epsilon(q, axis)*e[q]
    } else {
      const h = f['h'+axes[axis]]
      sum += h[p+offset] - h[p]
    }
  }
  return sum
}

test('Yee bulk · conservation of electric displacement and magnetic flux', async t => {
  assert.equal(await initWasm(wasm), true)
  for (const fast of [false, true]) {
    const f = lattice(true, 0, fast)
    assert.equal(f.backend, fast ? 'wasm-simd' : 'js')
    // Deterministic, initially non-solenoidal fields. Compare each cell to
    // its own initial flux, without reproducing either solver's curl stencil.
    for (const [i, a] of axes.entries()) {
      for (let p=0; p<f.ex.length; p++) {
        f['a'+a][p] = S / epsilon(p, i)
        f['e'+a][p] = ((p*(13+i)%53)-26)/32
        f['h'+a][p] = ((p*(19+i)%61)-30)/32
      }
    }
    const probes = []
    for (let z=-2; z<=2; z++) for (let y=-2; y<=2; y++) for (let x=-2; x<=2; x++) {
      const p = centre + at(x,y,z)
      for (const kind of ['D','H']) probes.push({p, kind, initial:flux(f,p,kind), x,y,z})
    }
    let worst = -1, where
    const initialE = f.ex[centre], initialH = f.hx[centre]
    for (let n=1; n<=8; n++) {
      f.step()
      for (const {p,kind,initial,x,y,z} of probes) {
        const error = Math.abs(flux(f,p,kind)-initial)
        const sample = kind+' at ('+[x,y,z]+'), step '+n
        assert.ok(error < 4e-6, sample+' error '+error)
        if (error > worst) { worst = error; where = sample }
      }
    }
    assert.notEqual(f.ex[centre], initialE)
    assert.notEqual(f.hx[centre], initialH)
    t.diagnostic(f.backend+' worst absolute flux change '+worst+' in '+where)
  }
})

test('Yee bulk · a discrete potential gradient leaves the magnetic field zero', async () => {
  assert.equal(await initWasm(wasm), true)
  // Dyadic differences are exactly representable. The potential divided by
  // the 2 mm pitch has units V/m. Sample the interior before walls can enter.
  const potential = p => (p * 23 % 101) / 64
  for (const fast of [false, true]) {
    const f = lattice(true, 0, fast)
    for (const [i, a] of axes.entries()) {
      const e = f['e'+a]
      for (let p=0; p<e.length; p++) e[p] = potential(p) - potential(p+offsets[i])
    }
    for (let n=1; n<=8; n++) {
      f.step()
      for (let p=centre-8; p<=centre+8; p++) for (const [i,a] of axes.entries()) {
        assert.equal(f['h'+a][p], 0)
        assert.equal(f['e'+a][p], potential(p) - potential(p+offsets[i]))
      }
    }
  }
})

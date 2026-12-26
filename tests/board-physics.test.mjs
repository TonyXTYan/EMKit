import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {
  S, at, boardSolver, bottom, height, inset, lattice, nx, ny, nz, width
} from '../labs/radio/web/board/fdtd.js'
import {initWasm} from '../labs/radio/web/wasm.js'

const wasm = readFileSync(new URL('../labs/radio/web/wasm-radio.wasm', import.meta.url))
const fields = ['ex', 'ey', 'ez', 'hx', 'hy', 'hz']
const normalise = v => v.map(x => x / Math.hypot(...v))
const cross = ([a,b,c], [x,y,z]) => [b*z-c*y, c*x-a*z, a*y-b*x]

// Exact monochromatic solution of the lossless discrete equations. k is in
// radians per cell. E is on edges at n and Z₀H on faces at n−1/2.
function planeWave(volume) {
  const k = volume ? [.84,-.47,1.18] : [.9,.57,0]
  const er = volume ? 2.25 : 1
  const symbol = k.map(x => Math.sin(x/2))
  const direction = normalise(symbol)
  const e = volume ? normalise(cross(direction, [1,2,3])) : [0,0,1]
  const h = cross(direction, e).map(x => Math.sqrt(er)*x)
  const omega = 2*Math.asin(.55*Math.hypot(...symbol)/Math.sqrt(er))
  const amplitude = [...e, ...h]
  const phase = [...k.map(x => x/2), ...k.map(x => (k[0]+k[1]+k[2]-x+omega)/2)]
  function value(i, x, y, z, n) {
    return amplitude[i]*Math.cos(k[0]*x+k[1]*y+k[2]*z+phase[i]-omega*n+.31)
  }
  return {er, omega, value}
}

for (const volume of [false, true]) {
  test(`Yee dispersion · oblique ${volume ? '3D dielectric' : 'TMz vacuum'} wave`, async t => {
    assert.equal(await initWasm(wasm), true)
    const {er, omega, value} = planeWave(volume)
    const index = (x,y,z) => at(nx/2+x, ny/2+y, volume ? nz/2+z : 0)
    // A step can reach at most one index further along each axis. The
    // observed points remain inside the initialised region for ten steps.
    const radius = 13, depth = volume ? radius : 0
    for (const fast of [false, true]) {
      const f = lattice(volume, 0, fast)
      assert.equal(f.backend, fast ? 'wasm-simd' : 'js')
      for (const c of [f.ax, f.ay, f.az]) c.fill(S/er)
      for (let z=-depth; z<=depth; z++) for (let y=-radius; y<=radius; y++) {
        for (let x=-radius; x<=radius; x++) {
          const p = index(x,y,z)
          for (let i=0; i<6; i++) f[fields[i]][p] = value(i,x,y,z,0)
        }
      }
      let worst = -1, where
      for (let n=1; n<=10; n++) {
        f.step()
        for (const [x,y,z] of [[0,0,0], [1,-2,volume?2:0], [-2,1,volume?-1:0]]) {
          for (let i=0; i<6; i++) {
            const error = Math.abs(f[fields[i]][index(x,y,z)] - value(i,x,y,z,n))
            const sample = `${fields[i]}(${x},${y},${z}), step ${n}`
            assert.ok(error < 2e-6, `${sample} error ${error}`)
            if (error > worst) { worst = error; where = sample }
          }
        }
      }
      t.diagnostic(`${f.backend}, ωΔt = ${omega}, max absolute error ${worst} at ${where}`)
    }
  })
}

// A diagnostic in vacuum. Time staggering means this sum is not the exact
// invariant of the discrete update.
function normSquared(f) {
  let sum = 0
  for (const field of [f.ez, f.hx, f.hy]) for (const x of field) sum += x*x
  return sum
}

test('TMz Gaussian pulse · absorbing rim suppresses the late return', t => {
  const centre = at(nx/2, ny/2)
  function run(sponge) {
    const f = lattice(false, sponge)
    for (let y=1; y<ny-1; y++) for (let x=1; x<nx-1; x++) {
      const r2 = (x-nx/2)**2 + (y-ny/2)**2
      f.ez[at(x,y)] = Math.exp(-r2/18)
    }
    const initial = normSquared(f)
    let peak = 0
    for (let n=1; n<=300; n++) {
      f.step()
      if (n>110) peak = Math.max(peak, Math.abs(f.ez[centre]))
    }
    return {peak, fraction:normSquared(f)/initial}
  }
  const closed = run(0), open = run(10)
  t.diagnostic(`Late maximum / remaining squared norm. Closed ${closed.peak} / ${closed.fraction}, sponge ${open.peak} / ${open.fraction}`)
  assert.ok(closed.fraction > .9 && closed.fraction < 1.1)
  assert.ok(closed.peak > .05 && open.peak < .1*closed.peak)
  assert.ok(open.fraction < 1e-4)
})

function board(volume) {
  return {volume, feed:[width/2-6,height/2], metal:new Uint8Array(width*height),
    er:1, layers:2, ground:false, frequency:6, pulse:true}
}

test('3D copper and ground · each of four tangential edges responds only when exposed', () => {
  // A unit normal magnetic impulse has a known circulation around its face.
  // Test the last cell too, including its outer two edges on the board rim.
  const cells = [[12,12], [width-1,height-1]]
  for (const covered of [false, true]) {
    const b = {...board(true), er:4, ground:covered}
    if (covered) for (const [x,y] of cells) b.metal[x+y*width] = 1
    const {fields:f, top} = boardSolver(b)
    const edges = []
    for (const [x,y] of cells) for (const z of [bottom,top]) {
      const i = inset+x, j = inset+y
      f.hz[at(i,j,z)] = 1
      edges.push(['ex',at(i,j,z),1,false], ['ey',at(i,j,z),-1,false],
        ['ex',at(i,j+1,z),-1,y===height-1], ['ey',at(i+1,j,z),1,x===width-1])
    }
    f.step()
    for (const [key,p,sign,rim] of edges) {
      const er = 1 + (b.er-1)*(rim ? .25 : .5)
      assert.equal(f[key][p], covered ? 0 : Math.fround(sign*.55/er))
    }
  }
})

test('TMz driven board · finite pulse decays and a copper screen suppresses transmission', t => {
  function run(screen) {
    const b = board(false)
    if (screen) for (let y=0; y<height; y++) b.metal[width/2+width*y] = 1
    const model = boardSolver(b)
    const probe = [inset+width/2+6, inset+height/2]
    let peak = 0, step = 0, largest = 0, norm
    for (let n=1; n<=480; n++) {
      model.advance()
      const value = Math.abs(model.read(probe, 0))
      if (n<=175 && value>peak) { peak = value; step = n }
      if (screen) assert.equal(model.fields.ez[at(inset+width/2, probe[1])], 0)
      if (n%40 === 0) {
        norm = normSquared(model.fields)
        assert.ok(Number.isFinite(norm))
        largest = Math.max(norm, largest)
      }
    }
    const residual = norm/largest
    t.diagnostic(`Screen ${screen}. Early peak ${peak} V/m at step ${step}, residual squared norm ${residual}`)
    assert.ok(residual < 1e-5)
    return peak
  }
  const bare = run(false), screened = run(true)
  assert.ok(bare > 50 && screened < .02*bare)
})

test('3D feed · normal electric field integrates to the imposed gap voltage', async t => {
  assert.equal(await initWasm(wasm), true)
  const b = {...board(true), ground:true, er:4, layers:3, pulse:false, frequency:5.8}
  const [x,y] = b.feed
  b.metal[x+width*y] = 1
  const m = boardSolver(b, true)
  const dt = .55*.002/299792458
  let worst = 0
  for (let n=1; n<=12; n++) {
    m.advance()
    const cycles = n*dt*5.8e9
    const voltage = Math.sin(Math.PI*cycles/4)**2 * Math.sin(2*Math.PI*cycles)
    let integral = 0
    for (let z=bottom; z<bottom+3; z++) {
      integral += .002*m.fields.ez[at(x+inset,y+inset,z)]
    }
    worst = Math.max(worst, Math.abs(integral-voltage))
  }
  assert.ok(worst < 1e-8)
  t.diagnostic(`Maximum absolute gap voltage error ${worst} V`)
})

test('TMz feed · a fully conducting board moves the source onto the free rim', () => {
  const b = board(false)
  b.feed = [3, height/2]
  b.metal.fill(1)
  const m = boardSolver(b)
  const applied = m.advance()
  assert.ok(applied > 0)
  assert.equal(m.fields.ez[at(inset+3, inset+height/2)], 0)
  assert.equal(m.fields.ez[at(inset-1, inset+height/2)], Math.fround(applied/.002))
})

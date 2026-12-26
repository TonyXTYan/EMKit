import assert from 'node:assert/strict'
import test from 'node:test'
import {nx, ny, nz} from '../labs/radio/web/board/fdtd.js'
import {createSurface, farPattern} from '../labs/radio/web/board/far.js'

// Independent vacuum solution in cell units. Each list entry is one field
// component and its offset from a grid node in the right-handed Yee cell.
const stagger = {
  ex:[.5,0,0], ey:[0,.5,0], ez:[0,0,.5],
  hx:[0,.5,.5], hy:[.5,0,.5], hz:[.5,.5,0]
}
const keys = Object.keys(stagger)
const fields = () => Object.fromEntries(keys.map(key => [key, new Float32Array(nx*ny*nz)]))
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const rad = Math.PI/180
const centre = [nx/2,ny/2,nz/2]

// Full Hertzian dipole, including induction and electrostatic terms. The
// outgoing phasor is exp(−ikr) for exp(+iωt). Omit a common amplitude.
// The two arrays contain real snapshots separated by a quarter period.
function snapshots(sources, k, omega) {
  const first = fields(), second = fields()
  for (const {offset, p, phase} of sources) {
    for (const [j,key] of keys.entries()) {
      const axis = j%3, b = (axis+1)%3, c = (axis+2)%3
      const [x0,y0,z0] = stagger[key].map((v,i) => v-centre[i]-offset[i])
      const base = phase + (j<3 ? 1 : .5)*omega
      const u = first[key], v = second[key]
      const rhat = [0,0,0]
      let index = 0
      for (let z=0; z<nz; z++) for (let y=0; y<ny; y++) for (let x=0; x<nx; x++,index++) {
        const dx=x+x0, dy=y+y0, dz=z+z0
        const r = Math.sqrt(dx*dx+dy*dy+dz*dz)
        const q = 1/(k*r)
        rhat[0]=dx/r; rhat[1]=dy/r; rhat[2]=dz/r
        let re, im
        if (j < 3) {
          const projection = rhat[axis]*dot(rhat,p)
          re = p[axis]-projection + (3*projection-p[axis])*q*q
          im = (3*projection-p[axis])*q
        } else {
          re = rhat[b]*p[c]-rhat[c]*p[b]
          im = -re*q
        }
        const cos = Math.cos(base-k*r)/r, sin = Math.sin(base-k*r)/r
        u[index] += re*cos-im*sin
        v[index] -= re*sin+im*cos
      }
    }
  }
  return [first,second]
}

function simulate(period, sources, nAz, nEl) {
  const omega = 2*Math.PI/period
  const k = omega/.55
  const frequency = k*299792458/(2*Math.PI*.002*1e9)
  const pair = snapshots(sources, k, omega)
  const surface = createSurface()
  // Four quadrature samples. The weights cancel the conjugate image of
  // the real signal. H has already been sampled half a step earlier.
  for (let i=0; i<4; i++) {
    const f = pair[i%2]
    if (i>=2) for (const key of keys) {
      const a = f[key]
      for (let j=0; j<a.length; j++) a[j] = -a[j]
    }
    surface.add(f, 1+i*period/4, omega, [1,2,2,1][i])
  }
  const pattern = farPattern(surface, frequency, nAz, nEl)
  assert.equal(pattern.nAz, nAz)
  assert.equal(pattern.nEl, nEl)
  assert.ok(pattern.power instanceof Float64Array)
  assert.equal(pattern.power.length, nAz*nEl)
  return pattern
}

function compare(t, result, reference, expectedD) {
  const {nAz,nEl,power,directivity} = result
  let peak = -1, worst = -1, where, sum = 0
  for (let e=0; e<nEl; e++) for (let a=0; a<nAz; a++) {
    const az = 360*a/nAz, el = -90+180*e/(nEl-1)
    const u = [Math.sin(az*rad)*Math.cos(el*rad), Math.cos(az*rad)*Math.cos(el*rad), Math.sin(el*rad)]
    const p = power[e*nAz+a]
    assert.ok(p>=0 && p<=1+1e-14, `Invalid power ${p} at ${az}°, ${el}°`)
    peak = Math.max(peak,p)
    const error = Math.abs(p-reference(u))
    sum += error**2
    if (error>worst) { worst=error; where=`${az}°, ${el}°` }
  }
  const rms = Math.sqrt(sum/power.length)
  t.diagnostic(`Max error ${worst} at ${where}, RMS ${rms}, D ${directivity}, peak ${result.peakAz}°, ${result.peakEl}°`)
  assert.ok(Math.abs(peak-1)<1e-14)
  assert.ok(worst < .006 && rms < .0025)
  assert.ok(Math.abs(directivity/expectedD-1)<.01)
}

test('Board far field · no radiation has no normalisable power pattern', () => {
  const surface = createSurface()
  surface.add(fields(), 1, 2*Math.PI/64)
  assert.throws(() => farPattern(surface, 4, 12, 7), /radiation|field/i)
})

test('Board far field · central vertical Hertzian dipole', t => {
  const dipole = {offset:[0,0,0], p:[0,0,1], phase:0}
  const result = simulate(64, [dipole], 24, 13)
  compare(t, result, u => 1-u[2]**2, 1.5)
})

test('Board far field · displaced tilted dipole at a different frequency and phase', t => {
  const dipole = {offset:[6.25,-5.25,-2.125], p:[.3,.3*Math.sqrt(3),.8], phase:.73}
  const result = simulate(88, [dipole], 24, 13)
  // This unit moment is orthogonal to azimuth 120° on the horizontal cut,
  // placing an exact unit-power direction on the sampled grid.
  compare(t, result, u => 1-dot(u,dipole.p)**2, 1.5)
})

test('Board far field · quarter-wave phased pair points to 30° with a rear null', t => {
  const period = 56, wavelength = period*.55
  const axis = [.5,Math.sqrt(3)/2,0]
  const sources = [-1,1].map(sign => ({
    offset:axis.map(x => sign*wavelength*x/8), p:[0,0,1], phase:-sign*Math.PI/4
  }))
  const result = simulate(period, sources, 24, 13)
  compare(t, result, u => (1-u[2]**2)*(1+Math.sin(Math.PI/2*dot(axis,u)))/2, 3)
  // The endfire maximum is quartically flat in azimuth. Two adjacent
  // grid samples can swap order after spatial interpolation.
  const forward = result.power[6*24+2], rear = result.power[6*24+14]
  t.diagnostic(`Power at 30° ${forward}, at 210° ${rear}`)
  assert.ok(forward > .995)
  assert.ok(Math.abs(result.peakAz-30) <= 15)
  assert.equal(result.peakEl, 0)
  assert.ok(rear < .00001)
})

test('Board far field · crossed dipoles in quadrature give circular polarisation on axis', t => {
  const sources = [
    {offset:[0,0,0], p:[1,0,0], phase:0},
    {offset:[0,0,0], p:[0,1,0], phase:Math.PI/2}
  ]
  const result = simulate(72, sources, 24, 13)
  compare(t, result, u => (1+u[2]**2)/2, 1.5)
  // The projected unit circle has semi-axes 1 and |sin(elevation)|.
  // Check the reciprocal axial ratio to include linear polarisation.
  let worst = -1, where
  for (let e=0; e<13; e++) for (let a=0; a<24; a++) {
    const el = 15*e-90
    const ratio = result.axialRatio[24*e+a]
    assert.ok(ratio >= 1)
    const error = Math.abs(1/ratio-Math.abs(Math.sin(el*rad)))
    if (error>worst) { worst=error; where=`${a*15}°, ${el}°` }
  }
  t.diagnostic(`Max reciprocal axial ratio error ${worst} at ${where}`)
  assert.ok(worst < .003)
})

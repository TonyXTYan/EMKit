import assert from 'node:assert/strict'
import test from 'node:test'
import {farPattern} from '../labs/radio/web/board/far.js'

// Synthetic face currents bypass Yee interpolation and the temporal DFT.
// With exp(+iωt), J = x + i y/2 and N = −y + i x/2 produce two orthogonal
// transverse vectors of lengths (1+u_z) and (1+u_z)/2. For example,
// |x − u u_x − u × y|² = (1−u_x²) + (1−u_y²) + 2 u_z = (1+u_z)².
// The second copy is 20 cells farther along +x with coefficient i/2.
// Its array factor has power |1 + (i/2) exp(+i k 20 u_x)|².
test('Huygens row · signed projection, ellipse and accumulated spatial phase', t => {
  const data = new Float64Array(21*8)
  data.set([1,0, 0,.5, 0,.5, -1,0])
  data.set([0,.5, -.25,0, -.25,0, 0,-.5], 20*8)
  const faces = [{d:2, b:0, c:1, nb:21, nc:1, r:4, data}]
  const frequency = 299792458/(32*.002*1e9) // GHz, 32 cells per wavelength
  const {power, axialRatio} = farPattern({faces}, frequency, 24, 13)
  const reference = []
  for (let el=-90; el<=90; el+=15) for (let az=0; az<360; az+=15) {
    const ux = Math.sin(az*Math.PI/180)*Math.cos(el*Math.PI/180)
    const uz = Math.sin(el*Math.PI/180)
    reference.push((1+uz)**2 * (1.25 - Math.sin(2*Math.PI*20*ux/32)))
  }
  const peak = Math.max(...reference)
  const worst = {power:0, axialRatio:0}
  for (const [i, expected] of reference.entries()) {
    worst.power = Math.max(worst.power, Math.abs(power[i] - expected/peak))
    // The exact rear null has no polarisation ellipse.
    if (expected > 0) worst.axialRatio = Math.max(worst.axialRatio, Math.abs(axialRatio[i] - 2))
  }
  t.diagnostic(`Max absolute errors in normalised power ${worst.power}, axial ratio ${worst.axialRatio}`)
  assert.ok(worst.power < 2e-14)
  assert.ok(worst.axialRatio < 2e-13)
})

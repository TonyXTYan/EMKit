import test from 'node:test'
import assert from 'node:assert/strict'

// Test fixtures for the two new reference models. Neither runs inside a lab.
test('Normal incidence · boundary signs, admittance and power', t => {
  let worst = 0
  // Exact r, t, R, T from the two linear continuity equations for unit input.
  for (const [a, b, r, tr, R, T] of [
    [1, 1, 0, 1, 0, 1],
    [1, 1.5, -1/5, 4/5, 1/25, 24/25],
    [1.5, 1, 1/5, 6/5, 1/25, 24/25],
    [1, 10, -9/11, 2/11, 81/121, 40/121]
  ]) {
    for (const sign of [1, -1]) {
      // s and p conventions of the tmm comparison in docs/scout/checks.py.
      const reflected = sign * (a-b)/(a+b)
      const transmitted = 1 + sign * reflected
      const error = Math.max(Math.abs(reflected - sign*r), Math.abs(transmitted - tr),
        Math.abs(reflected**2 - R), Math.abs(b/a * transmitted**2 - T),
        Math.abs(a*(1 - sign*reflected) - b*transmitted))
      assert.ok(error < 2e-15)
      worst = Math.max(error, worst)
    }
  }
  t.diagnostic('Worst absolute interface residual '+worst)
})

// One planar Boris step for B along z, E along y, drift u=E/B.
// t = q B Δt / (2m). Velocities are in m/s.
function boris(x, y, u, t) {
  const halfY = y + u*t
  const s = 2*t / (1 + t*t)
  return [x + s*(halfY - t*x), halfY - s*(x + t*halfY) + u*t]
}

test('Uniform crossed fields · Boris drift, orientation, speed and phase convergence', t => {
  const u = 3, a = 4, b = -3
  let speedError = 0, worst = 0
  for (const omega of [-2, 2]) {
    let previous
    for (const n of [16, 32, 64, 128]) {
      // Integrate for 1 s with signed gyrofrequency omega in rad/s.
      const step = omega/(2*n)
      let x = u+a, y = b
      for (let i=0; i<n; i++) {
        ;[x, y] = boris(x, y, u, step)
        speedError = Math.max(speedError, Math.abs(Math.hypot(x-u, y) - 5))
      }
      // Independent continuous orbit. Compare the phase separately from speed.
      const exactX = u + a*Math.cos(omega) + b*Math.sin(omega)
      const exactY = b*Math.cos(omega) - a*Math.sin(omega)
      const err = Math.hypot(x-exactX, y-exactY)
      if (previous !== undefined) assert.ok(previous/err > 3.9 && previous/err < 4.1)
      previous = err
      // |atan(t) − t| ≤ |t|³/3. Chord length is at most arc length.
      assert.ok(err <= 5*2*n*Math.abs(step)**3/3 + 1e-12)
      worst = Math.max(worst, err)
      assert.deepEqual(boris(u, 0, u, step), [u, 0])
    }
  }
  assert.ok(speedError < 1e-12)
  t.diagnostic('Worst speed change '+speedError+' m/s, velocity error '+worst+' m/s')
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {drude, slabMode, solveSlab} from '../js/slab.js'

const tau = 2*Math.PI
const lens = [-1,0], air = [1,0], glass = [2.25,0]
const error = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1])
const sample = (s,z,x) => {
  const p = Math.round(z/s.dz)*s.nx+Math.round((s.radius+x)/s.dx)
  return [s.re[p],s.im[p]]
}
const power = v => v[0]**2 + v[1]**2
const one = [1,0], zero = [0,0]

test('Slab · outgoing branch and complementary phase for both polarisations', t=>{
  let worst=0
  for (const pol of ['TE','TM']) for (const angle of [-82,-45,0,31,45,82]) {
    const theta=angle*Math.PI/180
    const L=3.74
    const s=slabMode(Math.sin(theta),lens,lens,L,pol)
    const phi=L*Math.cos(theta)
    worst=Math.max(worst,Math.abs(s.q[0]+Math.cos(theta)),Math.abs(s.angle+theta),
      error(s.reflection,zero),error(s.transmission,[Math.cos(phi),Math.sin(phi)]))
  }
  assert.ok(worst<2e-14)
  t.diagnostic('Largest absolute branch, angle (rad) or complex amplitude error '+worst)
})

test('Slab · quarter-wave glass, Brewster angle, cutoff and zero admittance', t=>{
  let worst=0
  // A quarter-wave layer transforms unit admittance into n² = 9/4.
  for (const pol of ['TE','TM']) {
    const s=slabMode(0,glass,air,Math.PI/3,pol)
    worst=Math.max(worst,error(s.reflection,[pol==='TE'?-5/13:5/13,0]),
      error(s.transmission,[0,-12/13]))
  }
  const brewster=slabMode(Math.sin(Math.atan(1.5)),glass,air,1.77,'TM')
  worst=Math.max(worst,error(brewster.reflection,zero),Math.abs(power(brewster.transmission)-1))
  // At u = 1/2 with ε = 1/4, μ = 1, q = 0. TE continuity gives a
  // linear solution between transmission 1/(1+i) and 1+reflection.
  const L=4/Math.sqrt(3)
  const cutoff=slabMode(.5,[.25,0],air,L)
  worst=Math.max(worst,error(cutoff.reflection,[.5,.5]),error(cutoff.transmission,[.5,-.5]),
    error(cutoff.inside(L/2),one))
  assert.ok(worst<2e-14)
  t.diagnostic('Largest absolute analytic coefficient or power error '+worst)
  assert.throws(()=>slabMode(0,zero,air,1),RangeError)
  assert.throws(()=>slabMode(1,glass,air,1),RangeError)
  assert.throws(()=>slabMode(.1,[1,.1],air,1),RangeError)
  assert.throws(()=>solveSlab({evanescent:true}),RangeError)
})

test('Slab · near-cutoff scattering is continuous from both sides', t=>{
  const eps=.6500000000000004, u=Math.sqrt(eps)
  // Squaring the rounded square root leaves a tiny nonzero q². For TE
  // and L = 1 use the analytic linear limit t = 1/(1 + i p/2), r = 1−t.
  const a=Math.sqrt(1-u*u)/2
  const tr=[1/(1+a*a),-a/(1+a*a)]
  const s=slabMode(u,[eps,0],air,1)
  let worst=Math.max(error(s.transmission,tr),error(s.reflection,[1-tr[0],-tr[1]]),
    error(s.inside(.5),one))
  for (const pol of ['TE','TM']) for (const delta of [-1e-5,-1e-12,0,1e-12,1e-5]) {
    const m=slabMode(u,[eps+delta,0],air,1,pol)
    worst=Math.max(worst,Math.abs(power(m.reflection)+power(m.transmission)-1),
      error(m.inside(0),[1+m.reflection[0],m.reflection[1]]),error(m.inside(1),m.transmission))
  }
  assert.ok(worst<2e-14)
  t.diagnostic('Largest absolute near-cutoff amplitude or power error '+worst)
})

test('Slab · passive branch, boundary continuity and normal power', t=>{
  let worst=0, calls=0
  for (const pol of ['TE','TM']) for (const eps of [-2.2,-1,.35,2.4]) {
    for (const mu of [-1.2,1]) for (const loss of [0,.01,.16]) {
      for (const u of [-.97,-.55,0,.6,.89]) for (const L of [.3,4,13]) {
        const s=slabMode(u,[eps,-loss],[mu,-loss],L,pol)
        assert.ok(s.q[1]<=0)
        const total=power(s.reflection)+power(s.transmission)
        const front=[1+s.reflection[0],s.reflection[1]]
        worst=Math.max(worst,error(s.inside(0),front),error(s.inside(L),s.transmission),
          loss===0 ? Math.abs(1-total) : Math.max(total-1,0))
        calls++
      }
    }
  }
  assert.ok(worst<2e-13)
  t.diagnostic(calls+' modes, largest absolute continuity or flux error '+worst)
})

test('Slab · Drude passivity and matched attenuation at normal incidence', t=>{
  let worst=0
  for (const g of [0,.005,.1]) {
    const m=drude(1,g)
    const s=slabMode(0,m,m,tau)
    worst=Math.max(worst,error(m,[-1,-2*g]),error(s.reflection,zero),
      error(s.transmission,[Math.exp(-tau*2*g),0]))
    for (const f of [.75,1,1.25]) assert.ok(drude(f,g)[1]<=0)
  }
  assert.ok(worst<2e-14)
  t.diagnostic('Largest absolute material or amplitude error '+worst)
})

test('Slab · a negative-index lens recovers the entire source profile at both image planes', t=>{
  let worst=0
  for (const polarisation of ['TE','TM']) {
    const f=solveSlab({source:'beam',tilt:45,x:-.5,polarisation})
    // An off-axis emitter must peak at its specified position. Sampling
    // the wrong FFT orientation could otherwise mirror all three planes.
    worst=Math.max(worst,error(sample(f,8,-.5),one))
    for (let i=0;i<f.nx;i++) {
      const x=i*f.dx-f.radius
      for (const z of [4,8]) worst=Math.max(worst,error(sample(f,0,x),sample(f,z,x)))
    }
    worst=Math.max(worst,Math.abs(f.T-1),Math.abs(f.R))
  }
  assert.ok(worst<2e-13)
  t.diagnostic('Largest absolute image or power error '+worst)
})

test('Slab · reject unresolved Gaussian power and amplitude before normalising', ()=>{
  const beam={source:'beam',tilt:35}
  // At 700 the amplitudes still survive but their squares round to zero.
  for (const waist of [700,1000,10000]) {
    assert.throws(()=>solveSlab({...beam,waist}), {name:'RangeError',message:/Unresolved source spectrum/})
  }
  // Small but representable off-bin weights and an exactly centred mode.
  for (const options of [{...beam,waist:100},{...beam,tilt:0,waist:10000}]) {
    const f=solveSlab(options)
    assert.ok(f.re.every(Number.isFinite) && f.im.every(Number.isFinite))
    assert.ok(Math.abs(f.T-1)<2e-13 && f.R===0)
  }
})

test('Slab · two coherent sources, finite evanescent band and loss', t=>{
  const pair={micro:true,a:.25,d:.5,source:'pair',separation:.34,evanescent:true}
  const ideal=solveSlab(pair)
  const lossy=solveSlab({...pair,loss:.01})
  const limited=solveSlab({...pair,evanescent:false})
  let worst=0
  for (let i=0;i<ideal.nx;i++) {
    const x=i*ideal.dx-ideal.radius
    worst=Math.max(worst,error(sample(ideal,1,x),sample(ideal,0,x)))
  }
  const ratio=f=>{
    const peak=Math.max(...Array.from({length:f.nx},(_,i)=>power(sample(f,1,i*f.dx-f.radius))))
    return power(sample(f,1,0))/peak
  }
  assert.ok(worst<2e-13)
  assert.ok(ratio(ideal)<.3 && ratio(lossy)>.99 && ratio(limited)>.99)
  assert.ok(lossy.T>.92 && lossy.T<.94)
  t.diagnostic('Ideal profile error '+worst+', midpoint/peak '+[ideal,lossy,limited].map(ratio)+', lossy T '+lossy.T)
})

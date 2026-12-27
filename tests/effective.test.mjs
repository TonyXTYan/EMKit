import test from 'node:test'
import assert from 'node:assert/strict'
import {maxwellGarnett,bruggeman,retrieve,splitRing,ringBatch} from '../js/effective.js'
import {multilayer} from '../js/multilayer.js'
import {abs,add,cis,div,scale,sub} from '../js/waves.js'

const tau=2*Math.PI, c=299792458
const near=(x,y,tol=1e-12)=>assert.ok(Math.abs(x-y)<tol,`${x} vs ${y}`)
const distance=(a,b)=>abs(sub(a,b))
const dipole=(a,h)=>div(sub(a,h),add(a,scale(h,2)))
const geometry={radius:1e-3,wireRadius:8e-5,gap:1e-5,pitch:2.5e-3,capacitance:4e-12,resistance:.5}

test('Effective spheres · verify polarisation balances before clearing denominators',t=>{
  const host=[1.2,-.02], inclusion=[-3,-.4]
  let mg=0,br=0,symmetry=0
  for (let j=0;j<=100;j++) {
    const fraction=j/100, a={host,inclusion,fraction}
    const x=maxwellGarnett(a), y=bruggeman(a)
    assert.ok(x[1]<=0 && y[1]<=0)
    mg=Math.max(mg,distance(dipole(x,host),scale(dipole(inclusion,host),fraction)))
    br=Math.max(br,abs(add(scale(dipole(host,y),1-fraction),scale(dipole(inclusion,y),fraction))))
    symmetry=Math.max(symmetry,distance(y,bruggeman({host:inclusion,inclusion:host,fraction:1-fraction})))
  }
  t.diagnostic(`Maximum polarisation residuals ${mg}, ${br}, Bruggeman exchange ${symmetry}`)
  assert.ok(mg<2e-13 && br<2e-13 && symmetry<2e-13)
  near(maxwellGarnett({host:1,inclusion:4,fraction:.25})[0],10/7)
})

test('Passivity selects the limiting Bruggeman root across real sign changes',()=>{
  for (const [host,inclusion] of [[1,-1],[-10,1],[1,-100],[-1,-4],[3,11]]) {
    for (const fraction of [.01,.37,.5,.83,.99]) {
      const real=bruggeman({host,inclusion,fraction})
      const damped=bruggeman({host:[host,-1e-10],inclusion:[inclusion,-1e-10],fraction})
      assert.ok(real[1]<=0 && distance(real,damped)<2e-8)
    }
  }
  near(bruggeman({host:1,inclusion:-1,fraction:.5})[1],-Math.SQRT1_2)
  for (const closure of [bruggeman,maxwellGarnett]) {
    assert.deepEqual(closure({host:1,inclusion:-2,fraction:0}),[1,0])
    assert.deepEqual(closure({host:1,inclusion:-2,fraction:1}),[-2,0])
    assert.deepEqual(closure({host:3,inclusion:3,fraction:.5}),[3,0])
  }
})

test('Slab inverse · a passive matched sample permits distinct logarithm branches',()=>{
  const frequency=1e9, thickness=.75*c/frequency
  const sample={frequency,thickness,reflection:[0,0],transmission:cis(-2.25*Math.PI)}
  const positive=retrieve({...sample,indexHint:1.5})
  const negative=retrieve({...sample,indexHint:-2.5})
  near(positive.index[0],1.5)
  near(negative.index[0],-2.5)
  assert.equal(positive.branch-negative.branch,3)
  for (const x of [positive,negative]) {
    near(x.spacing,4/3)
    near(x.impedance[0],1)
    assert.ok(x.passive)
    const s=multilayer({frequency,layers:[{eps:x.eps[0],mu:x.mu[0],thickness}]})
    near(distance(s.transmission,sample.transmission),0)
  }
})

test('Slab inverse · recover double negative, evanescent and dissipative slabs',t=>{
  const frequency=1e9,thickness=.053
  const materials=[
    [[-2,-.1],[-.7,-.02]], [[1,0],[-1,0]], [[-1,0],[1,0]], [[2.4,-.02],[1.1,-.01]],
    [[1.2,-.4],[.2,-.8]]
  ]
  let worst=0
  for (const [eps,mu] of materials) {
    const slab=multilayer({frequency,layers:[{eps,mu,thickness}]})
    const x=retrieve({...slab,frequency,thickness})
    assert.ok(x.passive)
    worst=Math.max(worst,distance(x.eps,eps),distance(x.mu,mu))
  }
  t.diagnostic(`Maximum material retrieval error ${worst}`)
  assert.ok(worst<3e-13)
})

test('Slab inverse · thick evanescent samples select decay before division',()=>{
  const frequency=c/tau,thickness=100
  for (const eps of [1,-1]) {
    const slab=multilayer({frequency,layers:[{eps,mu:-eps,thickness}]})
    const x=retrieve({...slab,frequency,thickness})
    near(x.index[1],-1)
    near(x.eps[0],eps)
    near(x.mu[0],-eps)
  }
})

test('Loaded split ring · magnetic dipole from direct Faraday emf and RLC impedance',t=>{
  const {radius,pitch,resistance}=geometry, ring=splitRing(geometry)
  const f=Float64Array.from({length:101},(_,i)=>ring.resonance*(.5+i/100))
  const mu=ring.sweep(f),area=Math.PI*radius**2
  let worst=0
  for (let j=0;j<f.length;j++) {
    const w=tau*f[j]
    const emf=[0,-w*1.25663706212e-6*area] // H=1 A/m
    const current=div(emf,[resistance,w*ring.inductance-1/(w*ring.capacitance)])
    const direct=add([1,0],scale(current,area/pitch**3))
    worst=Math.max(worst,distance(direct,mu.subarray(2*j,2*j+2)))
    assert.ok(mu[2*j+1]<0)
  }
  t.diagnostic(`Worst direct RLC error ${worst}`)
  assert.ok(worst<2e-12)
  near(mu[100],1)
  near(mu[101],-ring.filling*ring.Q)
  assert.ok(ring.mu(1.05*ring.resonance)[0]<0)
  const tuned=splitRing({...geometry,capacitance:geometry.capacitance+3*ring.capacitance})
  near(tuned.resonance/ring.resonance,.5)
  const scaled=ringBatch(Float64Array.of(1e200),1e200,1e198,.2)
  near(scaled[0],1)
  near(scaled[1],-20)
})

test('Poles, nonpassive inputs, ill-conditioned retrieval and invalid rings throw',()=>{
  for (const closure of [bruggeman,maxwellGarnett]) {
    for (const invalid of [{host:0},{inclusion:[1,.01]},{fraction:2}])
      assert.throws(()=>closure({host:1,inclusion:2,fraction:.5,...invalid}),RangeError)
  }
  assert.throws(()=>maxwellGarnett({host:1,inclusion:-5,fraction:.5}),RangeError)
  const slab={frequency:1e9,thickness:.01,reflection:[0,0],transmission:[0,1]}
  for (const invalid of [{branch:1,indexHint:3},{branch:.1},{transmission:[1,0]},
    {transmission:[0,0]},{reflection:[0,.2]}])
    assert.throws(()=>retrieve({...slab,...invalid}),RangeError)
  for (const invalid of [{pitch:.001},{gap:.001},{resistance:-1},{capacitance:-1}])
    assert.throws(()=>splitRing({...geometry,...invalid}),RangeError)
  const ring=splitRing({...geometry,resistance:0})
  assert.equal(ring.Q,Infinity)
  assert.throws(()=>ring.mu(ring.resonance),RangeError)
  assert.throws(()=>ring.mu(0),RangeError)
  assert.throws(()=>ring.sweep(new Float64Array()),RangeError)
})

import test from 'node:test'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {coupling,mix3,threeWave,opaGain,opoThreshold,opo} from '../js/threeWave.js'

const reference=JSON.parse(readFileSync(new URL('./reference/nonlinear.json',import.meta.url),'utf8'))
const frequencies=[90e12,110e12,200e12]
const cell={frequencies,length:1,coupling:1}
const buffer=(...xs)=>new Float64Array(xs)
const close=(x,y,tol=2e-12)=>assert.ok(Math.abs(x-y)<tol,`${x} vs ${y}, tolerance ${tol}`)

test('SFG · SI plane-wave small-signal scale, phase winding and domain reversal',t=>{
  const indices=[1.6,1.65,1.7],area=5e-11,dEff=2e-12,length=.01
  const g=coupling({frequencies,indices,dEff,area})
  const input=buffer(.001,0,.002,0,0,0), opts={...cell,coupling:g,input,length}
  const sfg=threeWave(opts)
  // Integrate the outgoing first-order source analytically. P₃/(P₁P₂L²)
  // = 8π²d²/(ε₀ c n₁ n₂ n₃ λ₃² area).
  const lambda=299792458/frequencies[2]
  const weak=8*Math.PI**2*dEff**2*length**2*4e-12/
    (8.8541878128e-12*299792458*1.6*1.65*1.7*lambda**2*area)
  const mismatch=8*Math.PI/length
  const wound=threeWave({...opts,mismatch})
  const reversed=threeWave({...opts,mismatch,domains:'+-+-+-+-'})
  const scaleError=Math.abs(sfg.powers[2]/weak-1)
  const gratingError=Math.abs(reversed.output[4]/Math.sqrt(weak)-2/Math.PI)
  t.diagnostic(`Weak conversion relative power error ${scaleError}, grating amplitude error ${gratingError}`)
  assert.ok(scaleError<2e-7 && gratingError<2e-7)
  assert.ok(wound.powers[2]/weak<1e-12)
  assert.ok(sfg.output[5]>0)
})

test('Depleted equal-frequency distinguishable inputs follow sech and tanh and retrace on reversal',t=>{
  const a=Math.SQRT1_2, input=buffer(a,0,a,0,0,0)
  const opts={...cell,frequencies:[1e14,1e14,2e14],coupling:2,steps:1024}
  const f=threeWave({...opts,input})
  const b=threeWave({...opts,input:f.output,domains:'-'})
  const error=Math.max(Math.abs(f.output[0]-a/Math.cosh(1)),Math.abs(f.output[5]-Math.tanh(1)))
  t.diagnostic(`Depleted analytic amplitude error ${error}, balance ${f.maxError}`)
  assert.ok(error<2e-7 && f.maxError<1e-12)
  b.output.forEach((x,i)=>close(x,input[i]))
})

test('SFG, DFG and OPA · complex amplitudes against independent Taylor integration',t=>{
  // mpmath 1.3.0 odefun, 36 decimal digits, degree 25, tolerance 1e−28.
  // Integrate both quadratures of the continuous equations with exp(−2iz),
  // evaluating the coupling as a function of z without a cell approximation.
  const {options,expected}=reference.threeWave
  const input=buffer(...options.input)
  let last=Infinity,worst=0
  for (const steps of [128,256,512,1024]) {
    const result=threeWave({...options,input,steps})
    const error=Math.max(...result.output.map((x,i)=>Math.abs(x-Number(expected[i]))))
    assert.ok(error*3.99<last)
    last=error
    worst=Math.max(worst,result.maxError)
  }
  t.diagnostic(`Finest quadrature error ${last}, largest normalised balance error ${worst}`)
  assert.ok(last<2e-8 && worst<2e-12)
})

test('Small-signal amplifier · hyperbolic, threshold and oscillatory gain with an initially dark idler',t=>{
  const opts={...cell,frequencies:[100e12,100e12,200e12]}
  let worst=0
  for (const mismatch of [0,2,5]) {
    const gain=opaGain({...opts,mismatch,pumpPower:4})
    if (mismatch===2) close(gain,2)
    const f=threeWave({...opts,mismatch,steps:2048,input:buffer(1e-6,0,0,0,2,0)})
    worst=Math.max(worst,Math.abs(f.powers[0]/1e-12-gain),Math.abs(f.powers[1]/1e-12-(gain-1)))
    if (mismatch===0) assert.ok(f.output[3]>0)
  }
  t.diagnostic(`Maximum small-signal power ratio discrepancy ${worst}`)
  assert.ok(worst<1e-6)
})

test('Singly resonant OPO · threshold, seed, phase, depletion and returned power',t=>{
  const ring={...cell,feedback:.64,phase:.3,seed:[.001,0],roundTrips:250,steps:64}
  const threshold=opoThreshold(ring)
  close(threshold,Math.log(2)**2/(.45*.55))
  close(ring.feedback*opaGain({...ring,pumpPower:threshold}),1)
  const run=factor=>opo({...ring,pump:[Math.sqrt(factor*threshold),0]})
  const below=run(.75),above=run(1.25)
  assert.ok(below.trips.at(-1).signalPower<1e-15)
  assert.ok(above.trips.at(-1).signalPower>1 && above.trips.at(-1).signalPower<1.1)
  const first=above.trips[0]
  close(Math.atan2(first.signal[1],first.signal[0]),ring.phase)
  const gainError=Math.abs(first.signalPower/1e-6-ring.feedback*opaGain({...ring,pumpPower:1.25*threshold}))
  t.diagnostic(`First-pass gain discrepancy ${gainError}, maximum balance ${above.maxError}`)
  assert.ok(gainError<2e-5 && above.maxError<2e-12)
  let incident=1e-6
  for (const pass of above.trips) {
    const sum=pass.signalPower+pass.outputPower+pass.idler[0]**2+pass.idler[1]**2+pass.pump[0]**2+pass.pump[1]**2
    close(sum,incident+1.25*threshold)
    incident=pass.signalPower
  }
  const dark=opo({...ring,pump:[2,0],seed:[0,0],roundTrips:3})
  assert.equal(dark.trips.at(-1).signalPower,0)
})

test('Three-wave rows are independent, state ownership and failed step are atomic',()=>{
  const a=buffer(.6,.4,.8,-.8,.7,.1),b=buffer(.2,.1,.01,.1,-.3,-.2)
  const input=buffer(...a,...b), copy=input.slice()
  const out=threeWave({...cell,input}).output
  assert.deepEqual(input,copy)
  assert.deepEqual(out.subarray(0,6),threeWave({...cell,input:a}).output)
  assert.deepEqual(out.subarray(6),threeWave({...cell,input:b}).output)
  const bad=buffer(...a,100,0,100,0,100,0),saved=bad.slice()
  assert.throws(()=>mix3(bad,.5,.02,0),RangeError)
  assert.deepEqual(bad,saved)
  assert.throws(()=>mix3(buffer(),.5,0,0),RangeError)
  for (const invalid of [{domains:''},{domains:'+x'},{steps:0},{length:-1},{frequencies:[1,1,3]}])
    assert.throws(()=>threeWave({...cell,input,...invalid}),RangeError)
  assert.throws(()=>opoThreshold({...cell,feedback:.5,mismatch:1}),RangeError)
  assert.throws(()=>opoThreshold({...cell,feedback:.5,domains:'+-'}),RangeError)
  assert.throws(()=>opaGain({...cell,pumpPower:-1}),RangeError)
  assert.throws(()=>opaGain({...cell,pumpPower:1,domains:'+-'}),RangeError)
  close(opaGain({...cell,pumpPower:0}),1)
})

test('Small-signal gain and oscillator threshold scale before squaring',()=>{
  const opts={...cell,frequencies:[1,1,2],coupling:1e155}
  close(opaGain({...opts,pumpPower:1e-310}),Math.cosh(.5)**2,1e-14)
  assert.equal(opaGain({...opts,pumpPower:0}),1)
  const feedback=1e-310
  // acosh(1/√R) = log(1 + √(1−R)) − log(R)/2.
  const expected=4*(Math.log1p(Math.sqrt(1-feedback))-Math.log(feedback)/2)**2
  close(opoThreshold({...opts,coupling:1,feedback})/expected,1,3e-15)
})

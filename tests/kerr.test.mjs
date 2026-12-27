import test from 'node:test'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {phase,crossPhase,coefficient,mix4,fourWave} from '../js/kerr.js'

const reference=JSON.parse(readFileSync(new URL('./reference/nonlinear.json',import.meta.url),'utf8'))
const frequencies=[180e12,220e12,160e12,240e12]
const pumps=[200e12,160e12,240e12]
const cell={frequencies,length:.5,gamma:.75}
const buffer=(...xs)=>new Float64Array(xs)
const close=(x,y,tol=2e-13)=>assert.ok(Math.abs(x-y)<tol,`${x} vs ${y}, tolerance ${tol}`)

test('Kerr · physical coefficient, exact self phase and copolarised cross phase',()=>{
  const area=80e-12, n2=2.6e-20, wavelength=1.55e-6
  const gamma=coefficient({frequency:299792458/wavelength,n2,area})
  close(gamma,2*Math.PI*n2/(area*wavelength))
  const re=buffer(1,0,0),im=buffer(0,2,0)
  phase(re,im,Math.PI/2,Math.PI)
  close(re[0],0);close(im[0],-1)
  close(re[1],0);close(im[1],-2)
  close(re[2],0);close(im[2],0)
  const pair=buffer(1,0,0,2)
  crossPhase(pair,buffer(Math.PI/6,Math.PI/12))
  // Channel phases are (1+2·4)π/6 and (4+2·1)π/12.
  close(pair[0],0);close(pair[1],-1)
  close(pair[2],-2);close(pair[3],0)
})

test('Four-wave mixing · nondegenerate and degenerate coherent evolution against Taylor integrals',t=>{
  // mpmath 1.3.0 odefun, 36 decimal digits, degree 25, tolerance 1e−28.
  // Continuous equations integrated directly with mismatch exp(−2iz).
  // The degenerate reference uses three physical waves and an explicit
  // factor of two on the pump exchange, without splitting its amplitude.
  for (const {options,expected} of [reference.fourWave,reference.degenerate]) {
    const {degenerate}=options, input=buffer(...options.input)
    let last=Infinity,worst=0
    for (const steps of [128,256,512,1024]) {
      const f=fourWave({...options,input,steps})
      const error=Math.max(...f.output.map((v,i)=>Math.abs(v-Number(expected[i]))))
      assert.ok(3.99*error<last)
      last=error
      worst=Math.max(worst,f.maxError)
    }
    t.diagnostic(`${degenerate?'Degenerate':'Distinct'} · finest field error ${last}, largest balance error ${worst}`)
    assert.ok(last<1.2e-8 && worst<2e-12)
  }
})

test('Degenerate pump · two photons per pair, analytic conversion and opposite seeded phases',t=>{
  const opts={...cell,frequencies:pumps,degenerate:true,phaseModulation:false,steps:1024}
  // In photon-scaled variables P0²/2 = 1, S0²/wS = I0²/wI = 1/2.
  // The ±π/2 pair phase is locked. Pump and pair powers follow a
  // logistic exchange with rate 4γ√(wS wI) times their conserved sum.
  let worst=0
  for (const sign of [-1,1]) {
    const input=buffer(Math.SQRT2,0,Math.sqrt(.4),0,0,sign*Math.sqrt(.6))
    const f=fourWave({...opts,input})
    const exponent=4*cell.gamma*Math.sqrt(.8*1.2)*1.5*cell.length*sign
    const p=1.5/(1+.5*Math.exp(exponent))
    worst=Math.max(worst,Math.abs(f.powers[0]-2*p))
    close((f.powers[1]-.4)/.8,(2-f.powers[0])/2,2e-12)
    close((f.powers[2]-.6)/1.2,(2-f.powers[0])/2,2e-12)
    assert.ok((2-f.powers[0])*sign>0)
  }
  t.diagnostic(`Maximum depleted pump error ${worst} W`)
  assert.ok(worst<5e-7)
})

test('A phase-only isolated pump has no idler and accumulates just its own SPM',()=>{
  const x=fourWave({...cell,frequencies:pumps,degenerate:true,input:buffer(1,0,0,0,0,0)})
  close(x.output[0],Math.cos(.375))
  close(x.output[1],Math.sin(.375))
  for(const y of x.output.slice(2)) close(y,0)
})

test('Independent phase scan, exact reversibility of matched mixing and no input mutation',()=>{
  const a=buffer(.3,.1,.2,.4,.7,.2,.3,-.2), b=buffer(.3,.1,.2,.4,.7,.2,-.3,.2)
  const input=buffer(...a,...b), copy=input.slice()
  const f=fourWave({...cell,input})
  const back=fourWave({...cell,input:f.output,gamma:-cell.gamma})
  assert.deepEqual(input,copy)
  assert.deepEqual(f.output.slice(0,8),fourWave({...cell,input:a}).output)
  assert.deepEqual(f.output.slice(8),fourWave({...cell,input:b}).output)
  back.output.forEach((v,i)=>close(v,input[i]))
})

test('Invalid phase, overlap, bad carrier resonance and nonconvergence preserve caller buffers',()=>{
  const aliases=buffer(0,1,2)
  assert.throws(()=>phase(aliases.subarray(0,2),aliases.subarray(1),1),RangeError)
  assert.deepEqual(aliases,buffer(0,1,2))
  const a=buffer(1,NaN),b=buffer(2,0)
  assert.throws(()=>phase(a,b,1),RangeError)
  assert.equal(b[0],2)
  assert.throws(()=>phase(buffer(),buffer(),1),RangeError)
  const row=buffer(.5,.4,.3,.2,.1,.6,.4,.1)
  assert.throws(()=>crossPhase(row,row.subarray(0,4)),RangeError)
  const bad=buffer(...row,...row.map(x=>x*100)),copy=bad.slice()
  assert.throws(()=>mix4(bad,buffer(.9,1.1,.8,1.2),.1,0),RangeError)
  assert.deepEqual(bad,copy)
  for (const invalid of [{gamma:NaN},{mismatch:Infinity},{steps:0},
    {frequencies:[1,1,.8,1.2]},{frequencies:[.9,1.1,.8,1.21]},{degenerate:true}])
    assert.throws(()=>fourWave({...cell,input:row,...invalid}),RangeError)
})

test('Pure phase offset handles unrepresentable powers and rejects overflow atomically',()=>{
  const re=buffer(1e300),im=buffer(0)
  phase(re,im,0,Math.PI/2)
  close(im[0]/1e300,1)
  close(re[0]/1e300,0)
  for (const x of [Number.MAX_VALUE,Infinity,NaN]) {
    const a=buffer(1,x),b=buffer(0,Number.MAX_VALUE)
    assert.throws(()=>phase(a,b,0,Math.PI/4),RangeError)
    assert.deepEqual(a,buffer(1,x))
    assert.deepEqual(b,buffer(0,Number.MAX_VALUE))
  }
})

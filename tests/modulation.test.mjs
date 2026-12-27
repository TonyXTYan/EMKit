import test from 'node:test'
import assert from 'node:assert/strict'
import {modulatedChain,kerrResonator} from '../js/modulation.js'
import {solveComplex} from '../js/scattering.js'
import {abs,cis,conj,div,fft,mul,scale,sub} from '../js/waves.js'

const tau=2*Math.PI
const chain={frequency:1e9,resonance:1e9,modulation:2e6,external:1e6,depth:1e6,
  phases:[0,Math.PI/2],delay:125e-9,orders:12}
const near=(x,y,tol=1e-12)=>assert.ok(Math.abs(x-y)<tol,`${x} vs ${y}`)

// Independent periodic time-grid method. In the envelope ODE write the
// cavity mode as z = v exp(i depth/modulation sin(Ωt−φ)). Differentiating
// this integrating factor cancels the drive modulation. Filter v by an
// ordinary, stationary Lorentzian. No tridiagonal matrix is formed.
function integratingFactor({frequency,resonance,modulation,external,depth,phases,delay,loss},N=128) {
  const width=external+loss
  const re=new Float64Array(N),im=new Float64Array(N)
  const bins=Array.from({length:N},(_,i)=>i<N/2?i:i-N)
  re[0]=N
  for (let site=0;site<phases.length;site++) {
    fft(re,im,true)
    const phase=bins.map(n=>cis(depth/modulation*Math.sin(tau*n/N-phases[site])))
    const r=new Float64Array(N),s=new Float64Array(N)
    for (let i=0;i<N;i++) [r[i],s[i]]=mul([re[i],im[i]],conj(phase[i]))
    fft(r,s)
    for (let i=0;i<N;i++)
      [r[i],s[i]]=div([r[i],s[i]],[width,frequency+bins[i]*modulation-resonance])
    fft(r,s,true)
    for (let i=0;i<N;i++)
      [re[i],im[i]]=sub([re[i],im[i]],scale(mul([r[i],s[i]],phase[i]),2*external))
    fft(re,im)
    if (site+1<phases.length) for (let i=0;i<N;i++)
      [re[i],im[i]]=mul([re[i],im[i]],cis(-tau*(frequency+bins[i]*modulation)*delay))
  }
  return n=>[re[(N+n)%N]/N,im[(N+n)%N]/N]
}

test('Static matched resonators · critical coupling, all-pass response and reciprocity',()=>{
  const a={...chain,depth:0,loss:1e6}, stop=modulatedChain(a)
  near(stop.throughput,0)
  near(stop.absorbed,1)
  const allPass=modulatedChain({...a,loss:0})
  near(allPass.carrier,1)
  near(allPass.converted,0)
  const detuned={...a,frequency:1.001e9}
  near(modulatedChain(detuned).carrier,1/25)
  near(modulatedChain({...detuned,reverse:true}).carrier,1/25)
})

test('Travelling tuning · directional carrier contrast with the same external bias',t=>{
  const forward=modulatedChain(chain), reverse=modulatedChain({...chain,reverse:true})
  t.diagnostic(`Carrier fractions ${forward.carrier}, ${reverse.carrier}`)
  assert.ok(forward.carrier-reverse.carrier>.50)
  for (const port of [forward,reverse]) {
    near(port.photonThroughput,1)
    near(port.converted+port.carrier,1)
    assert.ok(port.edge<1e-14)
  }
  const reversedBias=modulatedChain({...chain,phases:[0,-Math.PI/2]})
  near(reversedBias.carrier,reverse.carrier)
  for (const unbiased of [{depth:0},{phases:[0,Math.PI]},{phases:[.7,.7]}]) {
    const a=modulatedChain({...chain,...unbiased})
    const b=modulatedChain({...chain,...unbiased,reverse:true})
    near(a.carrier,b.carrier)
  }
})

test('Lossy conversion · dense and banded Floquet solves against periodic integrating factors',t=>{
  const opts={...chain,frequency:1.0007e9,loss:2e5,phases:[.2,1.8,2.7],depth:2.7e6}
  const reference=integratingFactor(opts), errors=[]
  for (const orders of [2,4,8,16]) {
    const r=modulatedChain({...opts,orders})
    const worst=Math.max(...r.orders.map(b=>abs(sub(b.amplitude,reference(b.order)))))
    errors.push(worst)
    assert.ok(Math.abs(r.residual)<5e-14)
    t.diagnostic(`±${orders} · max amplitude error ${worst}, edge ${r.edge}, work ${r.work}`)
  }
  assert.ok(errors[0]>.01 && errors[2]<errors[1] && errors[3]<4e-13)
  const dense=modulatedChain({...opts,orders:16,solve:solveComplex})
  const worst=Math.max(...dense.orders.map(b=>abs(sub(b.amplitude,reference(b.order)))))
  t.diagnostic(`Dense error ${worst}, photon residual ${dense.residual}`)
  assert.ok(worst<4e-13 && Math.abs(dense.work)>1e-5)
  near(dense.photonThroughput+dense.photonLoss,1)
  assert.ok(dense.absorbed>0)
})

test('Changing all bias phases shifts sideband phases without changing powers',()=>{
  const phi=.37
  const a=modulatedChain(chain)
  const b=modulatedChain({...chain,phases:chain.phases.map(x=>x+phi)})
  a.orders.forEach(({order,amplitude},j)=>{
    near(abs(sub(mul(amplitude,cis(-order*phi)),b.orders[j].amplitude)),0)
  })
})

test('Stationary nonlinear resonance · exact cubic roots, folds and dissipation',t=>{
  const params={frequency:1.003e9,resonance:1e9,external:5e5,loss:5e5,inputPower:tau,shift:3e12}
  const {states}=kerrResonator(params)
  const expected=[(3-Math.sqrt(5))/6,(3+Math.sqrt(5))/6,1]
  assert.deepEqual(states.map(s=>s.stable),[true,false,true])
  const err=Math.max(...states.map((s,i)=>Math.abs(s.energy*1e6-expected[i])))
  t.diagnostic(`Maximum root error in µJ ${err}`)
  assert.ok(err<1e-13)
  for (const s of states) near(s.outputPower+s.absorbedPower,params.inputPower)
  const fold=kerrResonator({...params,frequency:1.002e9,shift:2e12}).states
  assert.deepEqual(fold.map(s=>s.stable),[null,true])
  near(fold[0].energy*1e6,.5)
  const dark=kerrResonator({...params,inputPower:0}).states
  assert.equal(dark.length,1)
  assert.equal(dark[0].energy,0)
  const linear=kerrResonator({...params,shift:0}).states
  near(linear[0].outputPower/params.inputPower,.9)
})

test('Unsupported orders, linewidths, phases and powers throw',()=>{
  for (const bad of [{external:0},{orders:0},{orders:500},{loss:-1},{depth:1e9},
    {modulation:0},{phases:[]},{phases:[NaN]},{delay:-1},{reverse:1},{solve:()=>[0]}])
    assert.throws(()=>modulatedChain({...chain,...bad}),RangeError)
  for (const bad of [{inputPower:-1},{shift:NaN},{external:0}])
    assert.throws(()=>kerrResonator({...chain,inputPower:1,shift:1,...bad}),RangeError)
})

test('Reversing the detuning and Kerr shift preserves branch powers and reverses phase',()=>{
  const options={resonance:1e9,external:5e5,loss:5e5,inputPower:tau}
  const a=kerrResonator({...options,frequency:1.003e9,shift:3e12}).states
  const b=kerrResonator({...options,frequency:.997e9,shift:-3e12}).states
  assert.equal(a.length,3)
  for (const [j,s] of a.entries()) {
    near(s.energy,b[j].energy,1e-19)
    near(s.outputPower,b[j].outputPower)
    near(abs(sub(s.transmission,conj(b[j].transmission))),0)
    assert.equal(s.stable,b[j].stable)
  }
})

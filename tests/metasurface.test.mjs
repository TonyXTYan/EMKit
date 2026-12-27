import test from 'node:test'
import assert from 'node:assert/strict'
import {abs2} from '../js/waves.js'
import {analyse,design,designWave,field,tiles,quantise} from '../js/metasurface.js'

const pitch=designWave*3/8
const sheet=(kind,options={})=>analyse({pitch,frequency:10,phases:design(kind,pitch),...options})
const order=(s,m)=>s.orders.find(o=>o.m===m)
const close=(a,b,tol=2e-13)=>assert.ok(Math.abs(a-b)<tol,`${a} versus ${b}`)

test('Metasurface · binary symmetry, one-sided steering, squint and TE weighting',t=>{
  const steered=sheet('steer',{phases:design('steer',pitch,-30,30),angle:-30})
  close(steered.peak.angle,30)
  assert.equal(steered.peak.m,12)
  const binary=sheet('twins'), ramp=sheet('ramp')
  for(const m of [-8,8]) close(abs2(order(binary,m).a),4/Math.PI**2)
  for(const s of [binary,ramp]) {
    close(abs2(order(s,0).a),0)
    close(s.reflected,8*Math.sqrt(5)/(3*Math.PI**2))
    close(order(s,12).flux,0)
  }
  close(abs2(order(ramp,-8).a),0)
  close(abs2(order(ramp,8).a),8/Math.PI**2)
  assert.equal(ramp.peak.m,8)
  close(ramp.peak.angle,Math.asin(2/3)*180/Math.PI)
  close(sheet('ramp',{frequency:12}).peak.angle,Math.asin(5/9)*180/Math.PI)
  close(sheet('ramp',{angle:-30}).peak.angle,Math.asin(1/6)*180/Math.PI)
  t.diagnostic('Worst periodic flux difference '+Math.max(...[binary,ramp].map(s=>Math.abs(s.reflected-8*Math.sqrt(5)/(3*Math.PI**2)))))
})

test('Metasurface · oblique uniform impedance and reflected Bloch wave',t=>{
  let worst=0
  for(const angle of [-30,0,45]) for(const loss of [0,.2]) {
    const s=sheet('mirror',{model:'coupled',loss,angle,phases:Array(tiles).fill(90)})
    const q=Math.cos(angle*Math.PI/180), u=Math.sin(angle*Math.PI/180)
    const d=(q+loss)**2+1, ar=(q*q-loss*loss-1)/d, ai=2*q/d
    close(s.reflected,ar*ar+ai*ai)
    close(s.diagnostics.absorbed,4*q*loss/d)
    const g=field(s,35,11)
    for(let i=0;i<g.real.length;i++) {
      const z=35*Math.floor(i/g.cols)/10,x=s.width*((i%g.cols)/g.cols-.5)
      const p=-2*Math.PI*(x*u+z*q)/designWave
      worst=Math.max(worst,Math.hypot(g.real[i]-ar*Math.cos(p)+ai*Math.sin(p),
                                     g.imag[i]-ar*Math.sin(p)-ai*Math.cos(p)))
    }
  }
  t.diagnostic('Worst complex field error '+worst)
  assert.ok(worst<2e-13)
})

test('Metasurface · passive coupled sheet conserves flux with refinement monitored separately',t=>{
  const phases=design('ramp',pitch).map(p=>p+45)
  for(const loss of [0,.12]) {
    const s=sheet('ramp',{phases,loss,model:'coupled',cutoff:96})
    const d=s.diagnostics
    assert.equal(s.peak.m,8)
    close(s.reflected+d.absorbed,1,2e-11)
    assert.ok(d.residual<2e-11)
    assert.equal(d.coarse,64)
    assert.ok(d.change<.01)
    assert.equal(d.absorbed>0,loss>0)
    t.diagnostic(`g ${loss} · +8 flux ${s.peak.flux}, imbalance ${Math.abs(1-s.reflected-d.absorbed)}, residual ${d.residual}, refinement ${d.change}`)
  }
})

test('Metasurface · oblique cutoffs report omitted propagating orders on both sides',()=>{
  // L/λ = 23.52. At +50° orders −41 to +5 propagate, reversed at −50°.
  for(const angle of [-50,50]) {
    const params={model:'coupled',pitch:1.4*pitch,frequency:14,angle}
    const low=sheet('mirror',{...params,cutoff:32}), high=sheet('mirror',{...params,cutoff:48})
    assert.equal(low.diagnostics.missingOpen,9)
    assert.equal(high.diagnostics.missingOpen,0)
    assert.equal(high.orders.length,47)
    close(low.reflected,1)
  }
})

test('Metasurface · finite slit and lens',t=>{
  const s=sheet('mirror',{model:'finite'})
  let worst=0
  for(const {angle,flux} of s.orders) {
    const a=angle*Math.PI/180, x=12*Math.PI*Math.sin(a)
    worst=Math.max(worst,Math.abs(flux-12*Math.cos(a)**2*(Math.sin(x)/x)**2))
  }
  assert.ok(worst<2e-13)
  const z=4*designWave,x=1.5*designWave
  const g=field(sheet('lens',{model:'finite',phases:design('lens',pitch,0,x,z)}),z,51)
  const line=Array.from(g.real.slice(-g.cols),(r,j)=>Math.hypot(r,g.imag[50*g.cols+j]))
  const peak=line.indexOf(Math.max(...line))
  assert.ok(Math.abs(peak-5*g.cols/8)<=2)
  assert.ok(line[peak]>3)
  t.diagnostic(`Peak at column ${peak} vs ${5*g.cols/8}, worst slit flux error ${worst}`)
})

test('Metasurface · phase wrapping and bad configuration',()=>{
  assert.equal(quantise(-90,4),270)
  assert.equal(quantise(359,4),0)
  assert.equal(quantise(-15),345)
  assert.equal(quantise(Number.MAX_VALUE,4),quantise(Number.MAX_VALUE%360,4))
  for(const args of [[NaN,4],[Infinity,0],[0,-1],[0,1.5],[0,NaN]])
    assert.throws(()=>quantise(...args),RangeError)
  for(const args of [['steer',10,0,NaN],['steer',10,0,91],['lens',-10],['lens',10,0,0,-50],
    ['split',10,0,0,0],['ramp',Infinity],['mirror',10,90],['steer',10,0,30,120,-1]])
    assert.throws(()=>design(...args),RangeError)
  assert.ok(design('steer',10,0,90).every(Number.isFinite))
  for(const bad of [{phases:[0]},{phases:Array(tiles).fill(NaN)},{angle:90},{loss:-1},{pitch:0},{cutoff:1000}])
    assert.throws(()=>sheet('mirror',bad),RangeError)
})

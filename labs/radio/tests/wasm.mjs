import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {angularSweep, initWasm, wasmReady, waveGrid} from '../web/wasm.js'
import {fieldAt} from '../web/waves.js'
import {prepareSurface} from '../web/surface.js'
import {makeModel} from '../web/models.js'
import {lattice,boardSolver,at,width,height,S} from '../web/board/fdtd.js'

const bytes=readFileSync(new URL('../web/wasm-radio.wasm',import.meta.url))
const jet=makeModel('plane')
const degrees=[...Array(360).keys(),-17.25,71.125,450,720]
function cut(faces,elevation){
  const radar=prepareSurface(faces,23,elevation,250)
  return degrees.map(radar.aspect)
}
assert.equal(wasmReady(),false)
const fallback=cut(jet,17.5)
assert.equal(lattice(false,10,true).backend,'js')
assert.equal(waveGrid([],null,8,8),false)
const blocked=await import('../web/wasm.js?blocked')
assert.equal(await blocked.initWasm(new Uint8Array([0,1])),false)
assert.equal(blocked.wasmReady(),false)
const loading=initWasm(bytes)
assert.equal(loading,initWasm(bytes))
assert.equal(await loading,true)
assert.equal(wasmReady(),true)
assert.deepEqual(cut(jet.slice(),17.5),fallback)

// A separate phasor calculation with a direct sin/cos pair per source.
// Contrast is applied after summation. The lookup table only affects display.
const n=32768,tau=2*Math.PI
const sine=Float32Array.from({length:n},(_,i)=>Math.sin(tau*i/n))
let displayError=0,analyticError=0
for (const [cols,rows,count] of [[1,1,1],[32,29,3],[47,26,16],[13,3,0]]) {
  const emitters=Array.from({length:count},(_,i)=>({
    x:(i%4)*.25,y:Math.floor(i/4)*.35,amp:i+1,delay:(i-2)*.125+.5/n
  }))
  const sources=emitters.map(s=>({...s,weight:s.amp/(count*(count+1)/2)}))
  const a=new Float32Array(cols*rows),b=a.slice(),out=[0,0]
  assert.equal(waveGrid(sources,sine,cols,rows,cols,rows,cols/2,rows/2,8,19,1024,a,b),true)
  for(let i=0;i<a.length;i++){
    const x=(i%cols+.5-cols/2)/8,y=(rows/2-Math.floor(i/cols)-.5)/8
    fieldAt(x,y,emitters,out,true)
    const amp=Math.sqrt(out[0]**2+out[1]**2),gain=1024*(1-Math.exp(-19*amp))/(amp||1)
    displayError=Math.max(displayError,Math.abs(a[i]-Math.fround(out[0]*gain)),Math.abs(b[i]-Math.fround(out[1]*gain)))
    let u=0,v=0
    for(const e of sources){
      const r=Math.hypot(x-e.x,y-e.y),phase=tau*Math.round((r+e.delay)*n)/n
      const weight=e.weight/Math.max(.15,r)
      u+=weight*Math.fround(Math.cos(phase))
      v+=weight*Math.fround(Math.sin(phase))
    }
    const magnitude=Math.hypot(u,v),k=-1024*Math.expm1(-19*magnitude)/(magnitude||1)
    analyticError=Math.max(analyticError,Math.abs(a[i]-u*k),Math.abs(b[i]-v*k))
  }
}
assert.ok(displayError<=.0000611 && analyticError<=.0000611)
assert.equal(waveGrid(Array(17),sine,1,1),false)
assert.equal(waveGrid([],sine,1024,1024),false)

const powers=new Float64Array(360)
assert.equal(angularSweep(new Float64Array(4*16385),1,0,powers),false)
let sweepError=0
for(const el of [0,13.75,-41,90]){
  const h=Math.cos(el*Math.PI/180),z=Math.sin(el*Math.PI/180)
  assert.equal(angularSweep(Float64Array.of(0,1,0,.8,1,0,0,.2),h,z,powers),true)
  const power=d=>.15*d**2+.85*d**32
  for(let i=0;i<360;i++){
    const a=i*Math.PI/180
    const wanted=.8*power(h*Math.cos(a))+.2*power(h*Math.sin(a))
    sweepError=Math.max(sweepError,Math.abs(powers[i]-wanted))
  }
}
assert.ok(sweepError<1e-14)

// A linear E field gives a constant magnetic curl in the interior and
// hence zero electric correction there. Exercise both sides of a SIMD pair.
for (const volume of [false,true]){
  const f=lattice(volume,0,true)
  assert.equal(f.backend,'wasm-simd')
  for(let z=0;z<(volume?7:1);z++)for(let y=0;y<7;y++)for(let x=0;x<7;x++){
    const i=at(x,y,z)
    f.ez[i]=4*y
    if(volume){ f.ex[i]=2*z; f.ey[i]=3*x }
  }
  f.step()
  for(const x of [3,4]){
    const i=at(x,3,volume?3:0)
    assert.equal(f.hx[i],Math.fround(-4*S))
    assert.equal(f.hy[i],volume?Math.fround(-2*S):0)
    assert.equal(f.hz[i],volume?Math.fround(-3*S):0)
    assert.equal(f.ez[i],12)
  }
  const metal=Uint8Array.from({length:width*height},(_,i)=>Number((i%width-24)**2+(Math.floor(i/width)-19)**2<64))
  const board={volume,metal,feed:[25,17],er:4.4,layers:3,ground:true,frequency:5.8,pulse:false}
  const ref=boardSolver(board), simd=boardSolver(board,true)
  assert.equal(ref.backend,'js')
  assert.equal(simd.backend,'wasm-simd')
  assert.notEqual(f.ez.buffer,simd.fields.ez.buffer)
  for(let i=0;i<(volume?24:130);i++)assert.equal(simd.advance(),ref.advance())
  for(const field of ['ex','ey','ez','hx','hy','hz']){
    const actual=simd.fields[field],expected=ref.fields[field]
    assert.equal(Buffer.from(actual.buffer,actual.byteOffset,actual.byteLength).equals(Buffer.from(expected.buffer)),true,field)
  }
}
console.log('Wasm SIMD vs display, direct phase and power. Worst absolute errors',displayError,analyticError,sweepError)

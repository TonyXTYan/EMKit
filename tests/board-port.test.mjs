import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {initWasm} from '../labs/radio/web/wasm.js'
import {preset} from '../labs/radio/web/board/board.js'
import {C,cell,dt,feedPoint,height,inset,width} from '../labs/radio/web/board/fdtd.js'
import {createPort,portPoint} from '../labs/radio/web/board/port.js'
import {solve} from '../labs/radio/web/board/port-worker.js'

const close=(v,w,tol=1e-12)=>assert.ok(Math.abs(v-w)<=tol,`${v} vs ${w}`)
const fast=await initWasm(readFileSync(new URL('../labs/radio/web/wasm-radio.wasm',import.meta.url)))
const replay={skip:!fast&&'Wasm SIMD unavailable for the volume replay'}

test('Gap V and I phasors give the expected match, mismatch and series loss',()=>{
  // V = (100 − 50i) I for I = 0.5i A. Add 25 Ω in series.
  const p=portPoint(2,25,50,0,.5,50,25)
  assert.equal(p.valid,true)
  assert.equal(p.r,125)
  assert.equal(p.x,-50)
  const mag=Math.hypot(75,50)/Math.hypot(175,50)
  close(p.s11,20*Math.log10(mag))
  close(p.match,1-mag*mag)
  close(p.vswr,(1+mag)/(1-mag))
  close(p.efficiency,.8)
  close(175*p.gammaRe+50*p.gammaIm,75)
  close(175*p.gammaIm-50*p.gammaRe,-50)
  const matched=portPoint(3,50,-50,1,-1)
  assert.equal(matched.s11,-Infinity)
  assert.equal(matched.vswr,1)
  assert.equal(matched.match,1)
  const reactive=portPoint(3,0,10,1,0)
  assert.equal(reactive.vswr,Infinity)
  assert.equal(reactive.match,0)
  assert.equal(reactive.efficiency,null)
  // Finite-window negative resistance stays unresolved even if the added
  // resistor would make the total appear passive.
  for(const bad of [portPoint(2,-1,0,1,0,50,5),portPoint(2,1,0,0,0)]){
    assert.equal(bad.valid,false)
    for(const key of ['r','x','s11','match','gammaRe','gammaIm','vswr','efficiency'])assert.equal(bad[key],null)
  }
})

test('Port analysis validates the 3D model, reference and observation length',async()=>{
  const b=preset()
  assert.throws(()=>createPort({board:{...b,volume:false}}),/3D/)
  for(const bad of [{z0:0},{loss:-1},{steps:3.5},{steps:8193},{steps:NaN}])
    assert.throws(()=>createPort({board:b,...bad}),RangeError)
  const via=new Uint8Array(width*height)
  via[b.feed[0]+width*b.feed[1]]=1
  const board={...b,vias:via,frequency:2.412}
  const run=createPort({board},fast)
  assert.throws(()=>run.result(),/samples/)
  run.advance()
  const p=run.result()
  assert.equal(p.points.length,112)
  assert.ok(p.points.includes(p.selected))
  assert.deepEqual(p.feed,feedPoint(board).map(v=>v-inset))
  assert.notDeepEqual(p.feed,board.feed)
  assert.match(p.warning,/via/)
  await solve({board},()=>assert.fail('Cancelled run sent a result'),()=>true)
})

test('A broadband pulse reproduces the short current element and its loss budget',replay,async t=>{
  const board={...preset('empty'),layers:1,er:1,ground:false,feed:[28,20],frequency:5.8}
  const before=structuredClone(board),messages=[]
  await solve({board,loss:2,steps:640},m=>messages.push(m))
  assert.deepEqual(board,before)
  assert.deepEqual(messages.flatMap(m=>m.preview?[m.preview.steps]:[]),[288,576])
  const {backend,port}=messages.at(-1)
  assert.equal(backend,'Wasm SIMD')
  assert.equal(port.steps,640)
  close(port.resolution,1/(640*dt*1e9))
  assert.equal(port.points.length,111)
  assert.equal(port.points[0].frequency,.5)
  assert.equal(port.points.at(-1).frequency,6)
  assert.deepEqual(port.selected,port.points.find(p=>p.frequency===board.frequency))
  const p=port.selected
  // Uniform current over one vertical cell in free space. The far field of
  // a Hertzian element gives Rrad=80π²(l/λ)² and D=3/2.
  const expected=80*Math.PI**2*(cell*board.frequency*1e9/C)**2
  close(p.r-port.loss,expected,.04*expected)
  assert.ok(p.x<0)
  close(port.fluxRatio,1,.04)
  close(port.directivity,1.5,.04)
  close(p.efficiency,expected/(expected+port.loss),.015)
  close(port.gain,p.efficiency*port.directivity)
  close(port.realisedGain,port.gain*(1-10**(p.s11/10)))
  for(const q of port.points.filter(q=>q.valid)){
    close(q.gammaRe**2+q.gammaIm**2+q.match,1)
    assert.ok(q.s11<=0&&q.vswr>=1&&q.r>=port.loss)
  }
  t.diagnostic(`Radiation resistance ${p.r-port.loss} Ω vs ${expected} Ω. Flux ratio ${port.fluxRatio}, directivity ${port.directivity}.`)
})

test('A short ringing trace cannot support a gain estimate',replay,()=>{
  const run=createPort({board:preset('loop'),steps:256},true)
  for(let n=0;n<run.steps;n++)run.advance()
  const p=run.result()
  assert.match(p.warning,/imbalance/)
  assert.ok(p.fluxRatio<.25)
  assert.equal(p.selected.efficiency,null)
  for(const key of ['gain','realisedGain','directivity'])assert.equal(p[key],null)
})

// Optional sensitivity study. A long record can still contain stored energy.
if(process.env.EMKIT_PORT_STUDY==='1'&&fast)test('Port sensitivity to the recording time',t=>{
  for(const id of ['array','patch','cubesat','loop'])for(const steps of [1152,2304,4608]){
    const run=createPort({board:preset(id),steps},true)
    for(let n=0;n<steps;n++)run.advance()
    const p=run.result(),{r,x,s11}=p.selected
    t.diagnostic(JSON.stringify({id,steps,r,x,s11,fluxRatio:p.fluxRatio,warning:p.warning}))
  }
})

test('Port power balance and independent impedance magnitude over passive loads', t => {
  let samples = 0, worst = 0, where
  for (const r of [0, .001, 1, 25, 50, 75, 100, 1e3, 1e6])
  for (const x of [-1e6, -1e3, -50, -1, 0, 1, 50, 1e3, 1e6])
  for (const z of [1, 25, 50, 75, 1e3])
  for (const loss of [0, 1, 50, 1000]) {
    // A real 1 A input makes the bare voltage numerically equal to Z_gap.
    const p = portPoint(2, r, x, 1, 0, z, loss)
    assert.ok(p.valid && p.match >= 0 && p.match <= 1)
    const mag = Math.hypot(r + loss - z, x) / Math.hypot(r + loss + z, x)
    const error = Math.max(Math.abs(p.gammaRe**2 + p.gammaIm**2 + p.match - 1),
      Math.abs(p.match - (1 - mag**2)))
    assert.ok(error < 2e-14, JSON.stringify({r, x, z, loss, error}))
    if (error > worst) { worst = error; where = {r, x, z, loss} }
    if (r + loss === z && x === 0) assert.equal(p.match, 1)
    if (r + loss === 0) {
      assert.equal(p.match, 0)
      assert.equal(p.efficiency, null)
    }
    samples++
  }
  t.diagnostic(JSON.stringify({samples, worst, where}))
})

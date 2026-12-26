// Exercise the actual lab code in Node, excluding browser drawing and
// network setup. No timing threshold is imposed on other machines.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {cpus} from 'node:os'
import {createWaves} from '../radio/web/waves.js'
import {antennaPreset} from '../radio/web/scenes.js'
import {makeModel} from '../radio/web/models.js'
import {prepareSurface} from '../radio/web/surface.js'
import {lattice,at} from '../radio/web/board/fdtd.js'
import {initWasm} from '../radio/web/wasm.js'

const jet=makeModel('plane')
const ctx=new Proxy({
  createImageData(w,h){return {width:w,height:h,data:new Uint8ClampedArray(4*w*h)}}
},{get:(t,k)=>t[k]??(()=>{})})
const canvas={style:{},getContext:()=>ctx,addEventListener(){},setAttribute(){},
  getBoundingClientRect:()=>({width:800,height:525})}
globalThis.document={createElement:()=>canvas}

function median(measure) {
  const times=[]
  for(let i=0;i<15;i++){
    const elapsed=measure(i)
    if(i>=4) times.push(elapsed)
  }
  return times.sort((a,b)=>a-b)[5]
}
function tick(volume,fast) {
  const f=lattice(volume,10,fast)
  assert.equal(f.backend,fast?'wasm-simd':'js')
  f.ez[at(44,36,volume?20:0)]=1
  const count=volume?1:40
  return median(()=>{
    const start=performance.now()
    for(let k=0;k<count;k++)f.step()
    return (performance.now()-start)/count
  })
}
function bench(fast) {
  const waves=createWaves(canvas,()=>{})
  const state=antennaPreset('grid')
  const grid=median(i=>{
    state.sources[0].phase=i
    const start=performance.now()
    waves.draw(state)
    return performance.now()-start
  })
  const sweep=median(i=>{
    const {aspect}=prepareSurface(jet,30,10+i*.25,250)
    const start=performance.now()
    for(let a=0;a<360;a++)aspect(a)
    return performance.now()-start
  })
  return {grid,sweep,tick2:tick(false,fast),tick3:tick(true,fast)}
}
console.log(process.version,cpus()[0].model,jet.length,'facets')
const js=bench(false)
assert.equal(await initWasm(readFileSync(new URL('../radio/web/wasm-radio.wasm',import.meta.url))),true)
const simd=bench(true)
for(const k of Object.keys(js)) console.log(k,js[k].toFixed(4),'ms JS',simd[k].toFixed(4),'ms SIMD',(js[k]/simd[k]).toFixed(2)+'×')

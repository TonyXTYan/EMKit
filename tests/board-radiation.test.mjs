import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {initWasm} from '../labs/radio/web/wasm.js'
import {boardSolver,dt,width,height} from '../labs/radio/web/board/fdtd.js'
import {preset} from '../labs/radio/web/board/board.js'
import {createSurface,farPattern} from '../labs/radio/web/board/far.js'

const wasm=readFileSync(new URL('../labs/radio/web/wasm-radio.wasm',import.meta.url))
const fast=await initWasm(wasm)
const gap={...preset('empty'),er:1,layers:1,ground:false,frequency:5.8,feed:[width/2,height/2]}
const nAz=36,nEl=19
const worst=(a,b)=>a.reduce((m,p,i)=>Math.max(m,Math.abs(p-b[i])),0)

// Replay the actual CW excitation. Each box sees the same E and Z₀H arrays,
// after advance, through a Hann window expressed in continuous drive cycles.
function measure(board,windows){
  const solver=boardSolver(board,true)
  assert.equal(solver.backend,'wasm-simd')
  const turns=dt*board.frequency*1e9,omega=2*Math.PI*turns
  const boxes=windows.map(([start,end,margin])=>({start,end,surface:createSurface(margin)}))
  const last=Math.ceil(Math.max(...boxes.map(b=>b.end))/turns)
  while(solver.steps<last){
    solver.advance()
    const cycle=solver.steps*turns
    for(const {start,end,surface} of boxes)if(cycle>start&&cycle<=end){
      const weight=Math.sin(Math.PI*(cycle-start)/(end-start))**2
      surface.add(solver.fields,solver.steps,omega,weight)
    }
  }
  return boxes.map(({surface})=>farPattern(surface,board.frequency,nAz,nEl))
}

test('A vertical one-cell gap radiates a dipole pattern until a copper sheet screens it',
  {skip:!fast&&'Wasm SIMD unavailable for the volume replay'},t=>{
    const [air,outer,inner]=measure(gap,[[6,10,12],[6,10,11],[6,10,13]])
    // A short z dipole has power 1−u_z² and linear directivity 3/2.
    const expected=air.power.map((_,i)=>Math.sin(Math.PI*Math.floor(i/nAz)/(nEl-1))**2)
    const error=worst(air.power,expected)
    const shift=Math.max(worst(air.power,outer.power),worst(air.power,inner.power))
    t.diagnostic(`Air gap, maximum absolute power error ${error}, directivity ${air.directivity}, box sensitivity ${shift}`)
    assert.ok(error<.03 && Math.abs(air.directivity-1.5)<.035)
    assert.ok(air.power[0]<1e-6 && air.power.at(-1)<1e-6)
    assert.ok(shift<.01)

    // Cover the *top* of the gap. Expect more power below it. Compare
    // equal latitude bands in the two hemispheres, omitting the equator.
    const sheet=structuredClone(gap)
    sheet.metal.fill(1)
    const [screened]=measure(sheet,[[6,10,12]])
    let above=0,below=0
    for(let e=1;e<(nEl-1)/2;e++)for(let a=0;a<nAz;a++){
      const area=Math.sin(Math.PI*e/(nEl-1))
      above+=area*screened.power[(nEl-1-e)*nAz+a]
      below+=area*screened.power[e*nAz+a]
    }
    t.diagnostic(`Top copper, below / above power in sampled bands ${below/above}`)
    assert.ok(screened.peakEl<0 && above>0 && below>2*above)
  })

// Longer settling comparisons are diagnostics, not assertions of convergence.
// EMKIT_RADIATION_STUDY=1 node --test tests/board-radiation.test.mjs
// Set the variable to 80 instead to include the longer comparison.
const study=process.env.EMKIT_RADIATION_STUDY
if((study==='1'||study==='80')&&fast){
  test('CW window sensitivity of the board radiation model',t=>{
    const high={...preset('patch'),er:6,layers:4}
    for(const [name,b] of Object.entries({gap,array:preset('array'),patch:preset('patch'),high})){
      const windows=[[6,10,12],[6,10,11],[6,10,13],[12,20,12]]
      const extended=study==='80'&&name!=='gap'
      if(extended)windows.push([24,40,12],[28,60,12],[40,80,12])
      const [a,b11,b13,long,p40,p60,p80]=measure(b,windows)
      const box=Math.max(worst(a.power,b11.power),worst(a.power,b13.power))
      const delta=worst(a.power,long.power)
      t.diagnostic(`${name}, maximum power change for margins 11/13 ${box}, 10 vs 20 cycles ${delta}, directivities ${a.directivity} and ${long.directivity}`)
      assert.ok(Number.isFinite(delta)&&Number.isFinite(box))
      if(extended){
        const changes=[a,long,p40,p60].map(p=>worst(p.power,p80.power))
        t.diagnostic(`${name}, maximum differences at 10/20/40/60 cycles vs 80 cycles ${changes.join(', ')}`)
        assert.ok(changes.every(Number.isFinite))
      }
    }
  })
}

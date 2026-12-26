import {initWasm} from '../wasm.js'
import {validate} from './board.js'
import {boardSolver,dt} from './fdtd.js'
import {createSurface,farPattern} from './far.js'

const inWorker=typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope
const pause=()=>new Promise(resolve=>setTimeout(resolve,0))

// A separate run starts with zero fields. Preserve the interactive solver,
// including any paused wavefront, probe history and WebGPU state.
export async function solve({board,cycles,progressive=false},report,cancelled=()=>false) {
  if(!validate(board).volume||![10,20,40].includes(cycles)) throw new RangeError('Use a 3D board and 10, 20 or 40 cycles.')
  const fast=await initWasm()
  if(cancelled())return
  const solver=boardSolver(board,fast), surface=createSurface()
  const backend=solver.backend==='wasm-simd'?'Wasm SIMD':'JavaScript'
  const rate=dt*board.frequency*1e9, omega=2*Math.PI*rate
  const steps=Math.ceil(cycles/rate), warm=cycles*.6
  // A short independent window provides an early shape during drawing.
  // Never mix its transient fields into the final CW projection.
  const early=progressive ? createSurface() : null
  const duration=board.pulse ? 4.5 : 3
  let next=0
  for(let step=1;step<=steps;step++) {
    solver.advance()
    const t=step*rate
    if(early&&step<=Math.ceil(duration/rate)){
      const w=board.pulse ? 1 : Math.sin(Math.PI*Math.min(1,t/duration))**2
      early.add(solver.fields,step,omega,w)
      if(t>=duration&&!cancelled()){
        const preview=farPattern(early,board.frequency,36,19)
        report({backend,preview,progress:step/steps*.94})
      }
    }
    if(board.pulse||t>=warm) {
      // Keep the whole burst. For CW, suppress switch-on transients and
      // taper the final 40% with a Hann window at the carrier.
      const w=board.pulse ? 1 : Math.sin(Math.PI*Math.min(1,(t-warm)/(cycles-warm)))**2
      surface.add(solver.fields,step,omega,w)
    }
    if(performance.now()>=next) {
      report({backend,progress:step/steps*.94,stage:t>=warm||board.pulse?'Sampling E and H':'Settling the field'})
      if(!inWorker)await pause()
      if(cancelled())return
      next=performance.now()+(inWorker?60:18)
    }
  }
  report({backend,progress:.95,stage:'Projecting onto the sphere'})
  if(!inWorker)await pause()
  if(cancelled())return
  const pattern=farPattern(surface,board.frequency)
  report({backend,pattern})
}

if(inWorker)self.onmessage=e=>solve(e.data,result=>self.postMessage(result))
  .catch(error=>self.postMessage({error:error.message}))

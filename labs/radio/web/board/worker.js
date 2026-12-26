import {boardSolver} from './fdtd.js'
import {validate} from './board.js'
import {initWasm} from '../wasm.js'

const wasm=initWasm()
let cpu,gpu,disabled=false,active=-1
export async function update({id,board,probe,level,count,sampling:currentSample}) {
  if(board){
    gpu?.destroy()
    gpu=null
    active=id
    cpu=boardSolver(validate(board),await wasm)
    if(board.volume&&self.navigator.gpu&&!disabled){
      try {
        const {createBoardGPU}=await import('./gpu.js')
        gpu=await createBoardGPU(board,cpu)
      } catch { disabled=true }
    }
  }
  if(id!==active)return
  let output,reset=false
  if(gpu){
    try{output=await gpu.batch(count,probe,level)}
    catch {
      // A lost device cannot return its current lattice. Restart from an
      // untouched initial state and tell the graph to drop its old history.
      gpu.destroy()
      gpu=null
      reset=disabled=true
    }
  }
  if(!gpu){
    const signals=new Float32Array(count*2)
    for(let k=0;k<count;k++){
      signals[2*k]=cpu.advance()
      signals[2*k+1]=cpu.read(probe,level)
    }
    output={signals,...cpu.planes(probe,level)}
  }
  const {signals,xy,xz}=output
  return {id,sampling:currentSample,reset,steps:(gpu||cpu).steps,backend:gpu?'WebGPU':cpu.backend==='wasm-simd'?'Wasm SIMD':'JavaScript',
    signals,xy,xz}
}

// The page submits at most one outstanding batch. No frames queue up on
// a slow device, or after a drag replaces the current board.
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
  self.onmessage=e=>update(e.data).then(result=>{
    const {signals,xy,xz}=result
    self.postMessage(result,[signals.buffer,xy.buffer,xz.buffer])
  }).catch(error=>self.postMessage({id:e.data.id,error:error.message}))
}

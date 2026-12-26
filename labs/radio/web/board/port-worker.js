import {initWasm} from '../wasm.js'
import {createPort} from './port.js'

const worker=typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope
const pause=()=>new Promise(resolve=>setTimeout(resolve,0))

export async function solve(options,report,cancelled=()=>false){
  const fast=await initWasm()
  if(cancelled())return
  const run=createPort(options,fast)
  const backend=run.backend==='wasm-simd'?'Wasm SIMD':'JavaScript'
  let next=0
  for(let n=1;n<=run.steps;n++){
    run.advance()
    const preview=(n===288||n===576)&&n<run.steps
    if(preview||performance.now()>=next){
      const message={backend,progress:.94*n/run.steps,stage:'Measuring the gap response'}
      if(preview)message.preview=run.result()
      report(message)
      if(!worker)await pause()
      if(cancelled())return
      next=performance.now()+(worker?60:18)
    }
  }
  report({backend,progress:.95,stage:'Checking radiated power'})
  if(!worker)await pause()
  if(cancelled())return
  report({backend,port:run.result()})
}

if(worker)self.onmessage=e=>solve(e.data,result=>self.postMessage(result))
  .catch(error=>self.postMessage({error:error.message}))

// Sample the newest geometry without starving a slow solve during a long
// stroke. Releasing the pointer discards any superseded run immediately.
export function analysisJob(url,receive){
  let current,queued,cache
  function stop(){
    current?.worker?.terminate()
    current=queued=null
  }
  function submit(params,key,drawing=false){
    if(current?.key===key){
      queued=null
      return
    }
    if(drawing&&current&&!current.sampled){
      queued={params,key}
      return
    }
    stop()
    const task=current={key}
    if(cache?.key===key){
      task.sampled=true
      receive({...cache.result,final:true})
      return
    }
    receive({reset:true,drawing})
    function report(result){
      if(current!==task)return
      const final=!!(result.port||result.pattern)
      if(result.preview||final||result.error)task.sampled=true
      if(final||result.error){
        task.worker?.terminate()
        if(final)cache={key,result}
      }
      receive({...result,final})
      if(queued&&task.sampled)submit(queued.params,queued.key,true)
    }
    function local(){
      if(current!==task)return
      task.worker?.terminate()
      // The local solver yields to the event loop during long runs.
      import(url.href).then(m=>m.solve(params,report,()=>current!==task))
        .catch(error=>report({error:error.message}))
    }
    try{
      task.worker=new Worker(url,{type:'module'})
      task.worker.onmessage=e=>report(e.data)
      task.worker.onerror=e=>{e.preventDefault();local()}
      task.worker.postMessage(params)
    }catch{local()}
  }
  return {submit,stop}
}

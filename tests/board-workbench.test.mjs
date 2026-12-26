import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {analysisJob} from '../labs/radio/web/board/analysis.js'
import {sweepCSV} from '../labs/radio/web/board/sweep.js'
import {preset} from '../labs/radio/web/board/board.js'
import {initWasm} from '../labs/radio/web/wasm.js'
import {solve as project} from '../labs/radio/web/board/far-worker.js'
import {solve as sweep} from '../labs/radio/web/board/port-worker.js'

test('Workbench · sample a long stroke, drop intermediate edits and ignore superseded results',t=>{
  const workers=[],updates=[]
  const original=globalThis.Worker
  t.after(()=>{if(original)globalThis.Worker=original;else delete globalThis.Worker})
  globalThis.Worker=class{
    constructor(){workers.push(this)}
    postMessage(params){this.params=params}
    terminate(){this.stopped=true}
    send(data){this.onmessage({data})}
  }
  const job=analysisJob('test',result=>updates.push(result))
  job.submit('a','a')
  job.submit('b','b',true)
  job.submit('c','c',true)
  assert.equal(workers.length,1)
  workers[0].send({preview:{name:'a'}})
  assert.ok(workers[0].stopped)
  assert.equal(workers[1].params,'c')
  job.submit('d','d')
  assert.ok(workers[1].stopped)
  const n=updates.length
  workers[1].send({port:{name:'c'}})
  assert.equal(updates.length,n)
  workers[2].send({port:{name:'d'}})
  assert.ok(updates.at(-1).final)
  job.stop()
  job.submit('d','d')
  assert.equal(workers.length,3)
  assert.equal(updates.at(-1).port.name,'d')
  job.stop()
})

const wasm=await initWasm(readFileSync(new URL('../labs/radio/web/wasm-radio.wasm',import.meta.url)))
test('Workbench · a transient preview leaves the final 3D field unchanged',{skip:!wasm},async()=>{
  const board=preset('patch')
  const run=async progressive=>{
    const results=[]
    await project({board,cycles:10,progressive},r=>{if(r.preview||r.pattern)results.push(r)})
    return results
  }
  const [early,final]=await run(true)
  const [reference]=await run(false)
  assert.equal(early.preview.power.length,36*19)
  assert.equal(final.pattern.power.length,72*37)
  assert.deepEqual(final.pattern,reference.pattern)
})

test('Workbench · automatic sweep progresses, produces a CSV and rejects the infinite line model',{skip:!wasm},async()=>{
  const board=preset('patch'),steps=1152,counts=[]
  let port
  await sweep({board,steps,loss:2},message=>{
    if(message.preview)counts.push(message.preview.steps)
    if(message.port)port=message.port
  })
  assert.deepEqual(counts,[288,576])
  assert.equal(port.steps,steps)
  assert.ok(port.selected.valid)
  const rows=sweepCSV(port).trim().split('\n').map(line=>line.split(','))
  assert.equal(rows.length,112)
  assert.equal(+rows[1][0],.5)
  assert.equal(+rows.at(-1)[0],6)
  assert.ok(rows.every(row=>row.length===13))
  const selected=rows.find(row=>+row[0]===board.frequency)
  assert.equal(+selected[4],port.selected.r)
  assert.equal(+selected[6],port.selected.s11)
  assert.ok(port.realisedGain>0)
  assert.equal(+selected[12],10*Math.log10(port.realisedGain))
  board.volume=false
  await assert.rejects(sweep({board},()=>{}),/3D/)
  await assert.rejects(project({board,cycles:10},()=>{}),/3D/)
})

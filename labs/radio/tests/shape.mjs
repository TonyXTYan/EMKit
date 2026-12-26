import assert from 'node:assert/strict'
import {shapeNames,makeShape,createShape} from '../web/shape.js'
import {themes} from '../web/kit/style.js'
import {prepareResponse} from '../web/response.js'

for(const name of ['car','boat','plane','circle','rectangle','plate','empty']) {
  assert.ok(Object.hasOwn(shapeNames,name))
  const s=makeShape(name)
  const independent=makeShape(name)
  assert.ok(s.points.length<=96)
  assert.ok(s.points.every(p=>p.length===2 && p.every(x=>Number.isFinite(x)&&Math.abs(x)<=22)))
  assert.equal(s.closed,name!=='plate')
  if(name==='empty')assert.equal(s.tool,'draw')
  else {
    assert.ok(prepareResponse(s,250).power>0)
    assert.notStrictEqual(independent.points[0],s.points[0])
  }
}
assert.equal(prepareResponse(makeShape('plate'),300).power,1)
assert.ok(Math.abs(prepareResponse(makeShape('circle'),200).power-.5)<1e-12)
assert.throws(()=>makeShape('missing'))

// Feed pointer coordinates to the real controller and verify the undo
// boundaries, metric conversions and live edits without a browser dependency.
const noop=()=>{}
const context=new Proxy({}, {get:(o,k)=>o[k]??noop})
const listeners={}
const canvas={
  style:{}, getBoundingClientRect:()=>({width:800,height:458,left:0,top:0}),
  getContext:()=>context,addEventListener:(name,fn)=>listeners[name]=fn,
  setPointerCapture:noop,setAttribute:noop,getAttribute:noop
}
const events=(type,x,y)=>listeners[type]({button:0,pointerId:123,clientX:x,clientY:y,type})
const down=(x,y)=>events('pointerdown',x,y)
const move=(x,y)=>events('pointermove',x,y)
const up=(x,y)=>events('pointerup',x,y)
const tap=(x,y)=>{down(x,y);up(x,y)}
let state=makeShape('plate')
const changes=[],snapshots=[]
const board=createShape(canvas,()=>{
  changes.push(structuredClone(state))
  board.draw(state,themes.dark)
},()=>snapshots.push(structuredClone(state)))
board.draw(state,themes.light)
// A 10 m plate is centred at (400,229). Radar starts due north.
down(400,29);move(600,229);move(400,429);up(400,429)
assert.equal(snapshots.length,1)
assert.equal(changes[0].angle,90)
assert.equal(state.angle,180)
down(400,229);move(400,197.75);up(400,197.75)
assert.equal(snapshots.length,2)
assert.deepEqual(state.points,[[-5,0],[0,1],[5,0]])
assert.equal(state.selected,1)
listeners.keydown({key:'ArrowUp',preventDefault:noop,stopPropagation:noop})
assert.deepEqual(state.points[1],[0,1.01])
assert.equal(snapshots.length,3)
state.tool='erase'
tap(400,197.75)
assert.deepEqual(state.points,[[-5,0],[5,0]])
assert.equal(snapshots.length,4)
state=makeShape('empty')
board.draw(state,themes.dark)
tap(350,229);tap(400,179);tap(450,229)
assert.deepEqual(state.points,[[-2,0],[0,2],[2,0]])
state.tool='edit'
state.closed=false
tap(400,229)
assert.equal(state.points.length,3)
state.closed=true
tap(400,229)
assert.equal(state.points.length,4)
assert.equal(state.selected,3)
state.tool='draw'
const before=snapshots.length
down(240,229)
for(let i=1;i<140;i++) move(240+2.2*i,229+100*(i%2?1:-1))
assert.ok(state.points.length<=96)
assert.ok(changes.length>130)
up(548,229)
assert.equal(snapshots.length,before+1)
assert.ok(state.points.length<=96 && state.points.length>70)
down(240,229)
for(let i=1;i<90;i++)move(240+3*i,229)
up(510,229)
assert.deepEqual(state.points,[[-6.4,0],[4.4,0]])
board.zoom(.16)
board.reset()
console.log('Shape drawing checks passed.')

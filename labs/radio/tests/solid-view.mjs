import assert from 'node:assert/strict'
import {createSolidView} from '../web/solid-view.js'
import {themes} from '../web/kit/style.js'

const events={},history=[],sizes=[]
let sensor,frame,frames=0
const gradient=()=>({addColorStop(){}})
const ctx=new Proxy({
  createImageData(width,height){
    sizes.push(width*height)
    return {width,height,data:new Uint8ClampedArray(width*height*4)}
  },
  putImageData({data}){
    frame=data.slice()
    ++frames
  },
  createRadialGradient:gradient,
  createLinearGradient:gradient,
  arc(x,y,r){
    assert.ok(Number.isFinite(x+y+r)&&r>=0)
    if(r===13)sensor=[x,y]
  }
},{get:(target,key)=>target[key]??(()=>{})})
const canvas={
  getContext:()=>ctx,
  getBoundingClientRect:()=>({width:350,height:285,left:19,top:48}),
  style:{},
  setPointerCapture(){},
  addEventListener(name,f){events[name]=f}
}
globalThis.document={createElement:()=>({getContext:()=>ctx})}

// Reverse the second face and reuse vertices to test the private drawing copy.
const a=[-1,-1,0],b=[1,-1,0],c=[1,1,0],d=[-1,1,0]
const mesh=[{a,b,c,mat:'body'},{a,b:d,c,mat:'body'}]
const original=structuredClone(mesh)
const state={heat:true,angle:194,elevation:12}
const response={weights:[1,0]}
const draw=()=>view.draw(state,mesh,response,themes.dark)
const view=createSolidView(canvas,draw,()=>history.push({...state}))
draw()
assert.ok(frame.some(x=>x===255))
const heated=frame
const initialPoint=sensor
const previous=frames
view.draw(state,mesh,response,themes.dark,.33)
assert.equal(frames,previous) // no new shading pass for moving wavefronts
state.heat=false
draw()
assert.notDeepEqual(heated,frame)
state.heat=true
draw()
assert.deepEqual(heated,frame)
function pointer(kind,x,y,id=1){
  events['pointer'+kind]({pointerId:id,clientX:x+19,clientY:y+48,button:0})
}
pointer('down',175,140)
pointer('move',203,168)
assert.notDeepEqual(sensor,initialPoint)
assert.ok(sizes.at(-1)<sizes[0])
pointer('up',203,168)
assert.equal(sizes.at(-1),sizes[0])
assert.equal(state.angle,194)
assert.equal(history.length,0)
view.reset()
assert.deepEqual(sensor,initialPoint)
const [x,y]=sensor
pointer('down',x,y)
pointer('move',x+50,y-10,2) // ignore another pointer
assert.equal(history.length,0)
pointer('move',x+50,y-10)
pointer('move',x+70,y-20)
pointer('cancel',x+70,y-20)
assert.deepEqual(history,[{heat:true,angle:194,elevation:12}])
assert.notEqual(state.angle,194)
assert.notEqual(state.elevation,12)
assert.ok(Number.isInteger(state.angle)&&Number.isInteger(state.elevation))
assert.ok(Math.hypot(sensor[0]-x-70,sensor[1]-y+20)<4)
for(const pose of ['top','side','iso']){
  view.setPose(pose)
  view.zoom(1.5)
  view.draw(state,mesh,response,themes.light)
  assert.ok(sensor[0]>=0&&sensor[1]>=0&&sensor[0]<=350&&sensor[1]<=285)
}
assert.deepEqual(mesh,original)
assert.equal(history.length,1)
// With the camera above the two coincident footprints, only the higher
// triangle should reach the centre pixel, regardless of insertion order.
view.setPose('top')
const facet=z=>({a:[-1,-1,z],b:[1,-1,z],c:[0,1,z],mat:'body'})
const overlapping=[facet(.2),facet(-.2)]
const centre=4*(285*700+350)
view.draw(state,overlapping,{weights:[1,0]})
const colour=frame.slice(centre,centre+4)
assert.ok(colour[0]>colour[2]&&colour[3]===255)
view.draw(state,[...overlapping].reverse(),{weights:[0,1]})
assert.deepEqual(frame.slice(centre,centre+4),colour)
view.draw(state,[],{weights:[]})
assert.ok(!frame.some(Boolean))
delete globalThis.document
console.log('Solid rendering, camera controls and radar drag passed')

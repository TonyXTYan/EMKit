import assert from 'node:assert/strict'
import {angularChart} from '../web/angular.js'
import {makeShape} from '../web/shape.js'
import {prepareResponse} from '../web/response.js'
import {makeSolid,meshFor,extent} from '../web/solids.js'
import {prepareSurface} from '../web/surface.js'
import {themes} from '../web/kit/style.js'

// The first frame can precede layout. Switching tabs, fonts, or themes while
// paused must not require a later animation tick to populate the chart.
function element(localName){
  const attrs=new Map()
  return {
    localName,
    getAttribute:k=>attrs.get(k)??null,
    setAttribute:(k,v)=>attrs.set(k,String(v)),
    getBoundingClientRect:()=>({height:0,width:0})
  }
}
const children=[]
const svg=Object.assign(element('svg'),{
  ownerDocument:{createElementNS:(_,tag)=>element(tag)},
  append:n=>children.push(n)
})
const chart=angularChart(svg)
assert.ok(svg.getAttribute('viewBox'))
const path=children.find(n=>n.getAttribute('fill-opacity'))
const dot=children.filter(n=>n.localName==='circle').at(-1)
const label=children.find(n=>n.textContent==='Draw a shape')
const curve=()=>{
  const d=path.getAttribute('d')
  assert.doesNotMatch(d,/NaN|Infinity/)
  assert.equal(d.split('L').length,360)
  assert.equal(path.getAttribute('visibility'),'visible')
  return d
}
const s=makeSolid('plane'),mesh=meshFor(s)
s.radius=extent(mesh)
function solid(){
  chart.render(s,prepareSurface(mesh,s.angle,s.elevation,s.bandwidth),themes.dark)
  return curve()
}
const plane=solid()
assert.ok(svg.getAttribute('aria-valuetext').includes('of peak power'))
const x=dot.getAttribute('cx')
s.angle=0
assert.equal(solid(),plane)
assert.notEqual(dot.getAttribute('cx'),x)
s.elevation=90
assert.notEqual(solid(),plane)
const sketch=makeShape('plate')
function draw(angle){
  sketch.angle=angle
  chart.render(sketch,prepareResponse(sketch,600),themes.light)
  return curve()
}
const broadside=draw(0)
assert.equal(path.getAttribute('stroke'),themes.light.apart[0])
assert.ok(+dot.getAttribute('cy')<0)
assert.equal(draw(90),broadside)
assert.equal(+dot.getAttribute('cx'),0)
assert.equal(+dot.getAttribute('cy'),0)
const empty=makeShape('empty')
chart.render(empty,prepareResponse(empty,600),themes.light)
assert.equal(label.getAttribute('visibility'),'visible')
assert.equal(path.getAttribute('visibility'),'hidden')
assert.equal(solid().length>0,true)
assert.equal(label.getAttribute('visibility'),'hidden')
console.log('Angular response draws before layout, including edge-on, empty and restored scenes')

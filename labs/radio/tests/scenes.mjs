import assert from 'node:assert/strict'
import * as A from '../web/antenna.js'
import * as R from '../web/radar.js'
import {makeShape,shapeNames} from '../web/shape.js'
import {antennaPreset,radarPreset,aim,excite,duplicate,remove,snapshot,restore,examples,convert} from '../web/scenes.js'

const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
for(const key of Object.keys(examples[0])){
  const a=antennaPreset(key)
  const r=radarPreset('crossing')
  r.gain=theta=>A.power(a,theta)
  R.advance(r,42)
  const saved=snapshot(a,r,'scope',[.25,4])
  const data=restore(JSON.parse(JSON.stringify(saved)))
  assert.equal(data.mode,'scope')
  assert.equal('gain' in saved.radar,false)
  assert.deepEqual(data.rates,[.25,4])
  assert.deepEqual(data.antenna.sources,a.sources)
  near(data.radar.targets[0].range,r.targets[0].range)
  near(data.radar.targets[1].speed,r.targets[1].speed)
  if(a.sources.length){
    for(const angle of [0,90,-160,125.6,359]){
      aim(a,angle)
      near(A.power(a,angle),1,2e-8)
    }
    excite(a,'alternate')
    assert.ok(a.sources.every((s,i)=>s.phase===(i%2?-180:0)))
    const count=a.sources.length
    duplicate(a)
    assert.equal(a.sources.length,Math.min(count+1,16))
    remove(a)
    assert.ok(a.sources.length<=count)
  }
}

for(const key of Object.keys(examples[1])){
  const r=radarPreset(key)
  const a=antennaPreset('ring')
  R.advance(r,8)
  const decoded=restore(JSON.parse(JSON.stringify(snapshot(a,r,'doppler',[1,1]))))
  assert.equal(decoded.radar.targets.length,r.targets.length)
  near(R.echo(decoded.radar,400),R.echo(r,400))
  if(key==='crossing'){
    duplicate(r)
    near(r.targets.at(-1).range,r.targets[0].range)
    near(r.targets.at(-1).speed,r.targets[0].speed)
    assert.notDeepEqual(r.targets.at(-1).path,r.targets[0].path)
  }
}
const a=antennaPreset('array')
a.steering=30
assert.ok(convert(a))
near(A.power(a,30),1)
const legacy=restore({mode:'scope',antenna:A.defaults,radar:R.defaults})
assert.equal(legacy.antenna.type,'array')
assert.equal(legacy.radar.targets.length,3)
assert.equal(legacy.radar.outline,undefined)
assert.equal(legacy.radar.targets[0].shape,undefined)
assert.deepEqual(examples[2],shapeNames)
assert.deepEqual(restore({mode:'shape',radar:{}}).radar.outline,{...makeShape(),bandwidth:600})
for(const key of Object.keys(shapeNames)){
  const r=radarPreset('crossing')
  r.outline={...makeShape(key),bandwidth:600}
  const {points,angle,closed}=r.outline
  r.targets[0].shape={points,angle,closed}
  const saved=snapshot(a,r,'shape',[1,.5])
  assert.equal(saved.version,2)
  const copy=restore(JSON.parse(JSON.stringify(saved)))
  assert.equal(copy.mode,'shape')
  assert.deepEqual(copy.radar.outline,r.outline)
  assert.deepEqual(copy.radar.targets[0].shape,r.targets[0].shape)
  assert.equal(copy.radar.targets[1].shape,undefined)
  near(R.echo(copy.radar,copy.radar.targets[0].range),R.echo(r,r.targets[0].range))
  if(points.length){
    copy.radar.outline.points[0][0]+=1
    assert.deepEqual(copy.radar.targets[0].shape.points,points)
  }
}
const shape={points:Array.from({length:96},(_,i)=>[i%2?22:-22,i/5]),angle:360,closed:false}
for(const bandwidth of [1,2000]){
  const outline={...shape,tool:'erase',selected:95,bandwidth}
  const radar=restore({mode:'doppler',radar:{outline,targets:[{shape:outline}]}}).radar
  assert.deepEqual(radar.outline,outline)
  assert.deepEqual(radar.targets[0].shape,shape)
  assert.notStrictEqual(radar.targets[0].shape.points[0],radar.outline.points[0])
  assert.notStrictEqual(radar.outline.points[0],shape.points[0])
}
for(const invalid of [
  {points:[...shape.points,[0,0]]},{points:[[0,22.01]]},{points:[[-22.01,0]]},
  {points:[null]},{points:[[1,2,3]]},{points:[['1',0]]},{points:[[Infinity,1]]},
  {angle:NaN},{angle:-1},{angle:361},{closed:'true'}
]){
  const outline={...shape,...invalid}
  assert.throws(()=>restore({radar:{outline}}))
  assert.throws(()=>restore({radar:{targets:[{shape:outline}]}}))
}
for(const bandwidth of [0,2001,'600',Infinity]){
  assert.throws(()=>restore({radar:{outline:{...shape,bandwidth}}}))
}
assert.throws(()=>restore({radar:{targets:new Array(13).fill({})}}))
assert.throws(()=>restore({radar:{targets:[{motion:'path',path:[[0,0],[42,4000]]}]}}))
assert.throws(()=>restore({antenna:{type:'custom',sources:[null]}}))
console.log('Layouts, target steering, scene round trips and import bounds passed')

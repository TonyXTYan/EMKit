import assert from 'node:assert/strict'
import {demo,settingsFor,settle,sceneFor,parse} from '../web/settings.js'
import {settingsDelta,settingsURL,readSettings} from '../web/ui/share-settings.mjs'
import {antennaPreset,radarPreset,snapshot,examples,duplicate} from '../web/scenes.js'
import {makeShape} from '../web/shape.js'
import {makeSolid} from '../web/solids.js'
import {advance} from '../web/radar.js'

const href='https://example.com/emkit/?keep=ok&embed=1&p.stale=1#radar'
const base=settingsFor().params
const format=params=>Object.entries(params).map(([k,v])=>k+'='+String(v)).join(', ')
const url=params=>settingsURL(href,settingsDelta(demo,params,settle))
const apply=(text,params=base)=>sceneFor(settle(demo,parse(text),params))
function roundTrip(mode,a=antennaPreset(),r=radarPreset()){
  const scene=snapshot(a,r,mode,[.25,4])
  const {params}=settingsFor(scene)
  const link=url(params)
  assert.equal(new URL(link).hash,'')
  assert.equal(new URL(link).searchParams.get('keep'),'ok')
  assert.deepEqual(readSettings(link,demo,settle),params)
  assert.deepEqual(settle(demo,parse(format(params))),params)
  const restored=sceneFor(params)
  assert.deepEqual(settingsFor(restored).params,params)
  assert.equal(restored.mode,mode)
  assert.deepEqual(restored.rates,[1,1])
  return restored
}

assert.equal(url(base),'https://example.com/emkit/?keep=ok&state=1')
assert.equal(readSettings(href,demo,settle),null)
assert.deepEqual(settingsFor().demo,demo)
assert.deepEqual(settingsDelta(demo,{...base,mode:'solid',solidAngle:359.99999},settle),
  {mode:'solid',solidAngle:359.99999})
assert.deepEqual(sceneFor(base).antenna,antennaPreset())
for(const mode of ['waves','3d','polar','scope','doppler','shape','solid'])roundTrip(mode)
for(const key of [...Object.keys(examples[0]),'array','short','dipole']){
  const a=antennaPreset(key)
  if(key==='array')Object.assign(a,{backed:true,steering:-90,frequency:15,spacing:.1,elements:16})
  const restored=roundTrip('polar',a)
  assert.deepEqual(restored.antenna.sources,a.sources)
  assert.equal(restored.antenna.type,key==='array'||key==='short'||key==='dipole'?key:'custom')
}
for(const key of Object.keys(examples[1])){
  const r=radarPreset(key)
  advance(r,44321.816113)
  if(key==='crossing')duplicate(r)
  const restored=roundTrip('doppler',antennaPreset('empty'),r)
  r.targets.forEach((t,i)=>{
    const copy=restored.radar.targets[i]
    if(t.motion==='path'){
      assert.deepEqual(copy.path,t.path)
      assert.equal(copy.offset,0)
    }else{
      assert.equal(copy.bearing,t.bearing)
      assert.equal(copy.range,t.range)
    }
  })
}
for(const key of Object.keys(examples[2])){
  const r=radarPreset('orbits')
  r.outline={...makeShape(key),angle:356.0056,bandwidth:1777}
  assert.equal(settingsFor(snapshot(antennaPreset(),r,'shape',[1,1])).params.outline,key)
  assert.deepEqual(roundTrip('shape',antennaPreset(),r).radar.outline,r.outline)
}
for(const key of Object.keys(examples[3])){
  const r=radarPreset()
  r.solid={...makeSolid(key),angle:359.99999999999994,elevation:-65.25,heat:false}
  assert.deepEqual(roundTrip('solid',antennaPreset(),r).radar.solid,{...r.solid,heat:true})
}
const wrap=radarPreset()
wrap.outline={...makeShape('plate'),angle:-.25,bandwidth:600}
wrap.solid={...makeSolid('sketch'),angle:360.125,sketch:{...makeShape(),angle:395}}
wrap.targets[2].bearing=-721.25
const wrapped=roundTrip('solid',antennaPreset(),wrap).radar
assert.equal(wrapped.outline.angle,359.75)
assert.equal(wrapped.solid.angle,.125)
assert.equal(wrapped.solid.sketch.angle,35)
assert.equal(wrapped.targets[2].bearing,358.75)

// Independent drafts, assigned geometry and a very long-running path. The
// settings include neither playback, editor state nor discarded display flags.
const a=antennaPreset('grid'),r=radarPreset('crossing')
a.selected=15;a.tool='erase';a.snap=true
Object.assign(r,{frequency:7.25,bandwidth:80,dwell:155,linked:true,selected:2})
const shape={closed:false,angle:360,points:[[-22,0],[1.14321,-3],[22,22]]}
r.outline={...shape,points:[[0,0],[1,0],[1,1]],tool:'draw',selected:2,bandwidth:155.5}
r.solid={...makeSolid('sketch'),angle:1.03e-11,heat:false,height:.2,taper:150,sketch:shape}
r.targets[0].shape=shape
r.targets[1].solid=r.solid
r.targets[2].solid={...makeSolid('plane'),elevation:-90}
r.targets[0].offset=1e22
const saved=settingsFor(snapshot(a,r,'solid',[4,4])).params
assert.doesNotMatch(format(saved),/offset|elapsed|selected|tool|rates|heat|snap|glints|diagnostics|appearance/i)
const restored=roundTrip('solid',a,r).radar
assert.deepEqual(restored.targets[0].shape,shape)
assert.deepEqual(restored.targets[1].solid,{...r.solid,heat:true})
assert.deepEqual(restored.targets[2].solid,r.targets[2].solid)
assert.deepEqual(restored.solid.sketch,shape)
assert.notEqual(restored.solid.sketch.points,restored.targets[1].solid.sketch.points)
assert.deepEqual(restored.outline.points,r.outline.points)
assert.equal(restored.linked,true)
assert.equal(restored.targets[0].offset,0)
const updated=apply('mode=scope, radarFrequency=8.45\n linked=false',saved)
assert.deepEqual(updated.radar.targets,restored.targets)
assert.equal(updated.radar.frequency,8.45)
assert.equal(updated.radar.linked,false)

assert.deepEqual(apply('mode=shape, outline=plate, outlineAngle=45').radar.outline,
  {...makeShape('plate'),angle:45,bandwidth:600})
assert.deepEqual(apply('mode=solid, solid=sketch, sketch=boat').radar.solid.sketch,
  (({points,angle,closed})=>({points,angle,closed}))(makeShape('boat')))
assert.equal(apply('mode=solid, solid=car, solidAngle=30, elevation=-.5').radar.solid.elevation,-.5)
assert.deepEqual(apply('sources='+JSON.stringify(a.sources,null,2)+'\nfrequency=1.4').antenna.sources,a.sources)
assert.deepEqual(apply('targets=[],sources=[]').radar.targets,[])
assert.deepEqual(apply('targets=[],sources=[]').antenna.sources,[])
for(const bad of [
  '', 'frequency', 'mode=x','x=1','__proto__=1','constructor=x','sources=','mode=waves,mode=scope',
  'backed=false,linked=1','elements=3.4','frequency=NaN','frequency=0x3','frequency=1e400',
  'radarFrequency=.2','backed=true','solid=__proto__','antenna=toString','outline=bad',
  'solidAngle=361','outlineAngle=-1','height=0','outlineBandwidth=2001','dwell=1000',
  'targets=[','sources=]', 'sources=[{"x":1,"y":0,"amp":1,"phase":"2"}]',
  'sources=[{"x":6,"y":0,"amp":1,"phase":2}]','sources='+JSON.stringify([...a.sources,a.sources[0]]),
  'targets=[{"motion":"unknown"}]','targets=[{"motion":"path","drift":0,"strength":0,"path":[[0,0],[0,0]]}]',
  'targets=[{"motion":"radial","range":100,"bearing":0,"speed":1,"strength":0,"solid":null}]',
  'targets=[{"motion":"orbit","range":600,"bearing":35,"drift":5,"strength":0,"snap":false}]',
  'outline={"points":[[0,23]],"closed":false}','outline={"points":[],"closed":1}',
  'solid=sketch,sketch=empty','solid=sketch,sketch={"points":[[1,1],[1,1]],"angle":0,"closed":false}'
])assert.throws(()=>apply(bad),undefined,bad)
for(const bad of ['p.mode=scope&p.mode=shape','p.mode=bad','p.bandwidth=0','p._=1','p.sources=null','p.linked=1']){
  assert.throws(()=>readSettings(url(base)+'&'+bad,demo,settle))
}
console.log('V23 settings, text and link round trips passed.')

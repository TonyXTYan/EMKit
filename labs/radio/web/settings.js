// One schema across the four labs. The V23 link exporter strips the URL hash,
// so mode also identifies the lab. Values must compare exactly after a round trip.
import {stages} from './labs.js'
import {antennaPreset,radarPreset,restore} from './scenes.js'
import {makeShape,shapeNames} from './shape.js'
import {makeSolid,solidNames} from './solids.js'

const defaultAntenna=antennaPreset()
const defaultOutline={...makeShape(),bandwidth:600}
const defaultSolid=makeSolid()
const modes=Object.keys(stages)
const antennas=['custom','array','dipole','short']
const solids=[...Object.keys(solidNames),'sketch']
// Only wrap a live angle that actually crossed the boundary. Adding 360
// unconditionally can alter the low bits of a valid fractional angle.
function bearingForLink(angle){
  if(angle>=0&&angle<=360)return angle
  const rem=angle%360
  return rem<0?rem+360:rem
}
const geometry=({points,closed})=>({points,closed})
const shape=s=>({...geometry(s),angle:bearingForLink(s.angle)})
const outlines=new Map(Object.keys(shapeNames).map(k=>[JSON.stringify(geometry(makeShape(k))),k]))
function outlineText(o){
  const text=JSON.stringify(geometry(o))
  return outlines.get(text)??text
}
function sketchText(o){
  const name=outlines.get(JSON.stringify(geometry(o)))
  const draft=shape(o)
  return name&&makeShape(name).angle===draft.angle?name:JSON.stringify(draft)
}
function solidData(s){
  const {name,elevation,bandwidth,height,taper}=s
  const data={name,angle:bearingForLink(s.angle),elevation,bandwidth,height,taper}
  if(name==='sketch')data.sketch=shape(s.sketch)
  return data
}
function targetData(t){
  // For paths, position and velocity are derived from the vertices. A shared
  // run starts at vertex one irrespective of the live playback offset.
  const {motion,range,speed,drift,strength}=t
  const bearing=motion==='path'?undefined:bearingForLink(t.bearing)
  const data=motion==='path'?{motion,path:t.path,drift,strength}:
    motion==='orbit'?{motion,range,bearing,drift,strength}:{motion,range,bearing,speed,strength}
  if(t.solid)data.solid=solidData(t.solid)
  else if(t.shape)data.shape=shape(t.shape)
  return data
}
function pack({antenna:a,radar:r,mode}){
  const o=r.outline??defaultOutline,s=r.solid??defaultSolid
  return {
    mode,antenna:a.type,frequency:a.frequency,elements:a.elements,spacing:a.spacing,
    steering:a.steering,backed:a.backed,
    sources:JSON.stringify(a.sources.map(({x,y,amp,phase})=>({x,y,amp,phase}))),
    radarFrequency:r.frequency,bandwidth:r.bandwidth,dwell:r.dwell,linked:r.linked,
    targets:JSON.stringify(r.targets.map(targetData)),
    outline:outlineText(o),outlineAngle:bearingForLink(o.angle),outlineBandwidth:o.bandwidth,
    solid:s.name,solidAngle:bearingForLink(s.angle),elevation:s.elevation,solidBandwidth:s.bandwidth,
    height:s.height,taper:s.taper,sketch:s.name==='sketch'?sketchText(s.sketch):'car'
  }
}
const defaults=pack({antenna:defaultAntenna,radar:radarPreset(),mode:'waves'})
export const demo={params:Object.fromEntries(Object.entries(defaults).map(([key,value])=>[key,{value}]))}
export function settingsFor(scene){
  return {demo,params:scene?pack(scene):{...defaults}}
}

// Scene-file import is forgiving of absent and invalid numbers for backwards
// compatibility. Shared settings are stricter so a mistyped dial cannot reset.
function check(ok,key){
  if(!ok)throw Error('Invalid setting: '+key)
}
function number(key,value,min,max){
  check(Number.isFinite(value)&&value>=min&&value<=max,key)
  return value
}
const limits={
  frequency:[.3,15],elements:[2,16],spacing:[.1,1.5],steering:[-90,90],
  radarFrequency:[.3,15],bandwidth:[1,100],dwell:[10,200],
  outlineAngle:[0,360],outlineBandwidth:[1,2000],solidAngle:[0,360],
  elevation:[-90,90],solidBandwidth:[1,2000],height:[.2,20],taper:[10,150]
}
const choices={mode:modes,antenna:antennas,solid:solids}
function json(key,v){
  check(typeof v==='string',key)
  try{return JSON.parse(v)}catch{throw Error('Invalid JSON for '+key)}
}
function fields(key,o,names){
  check(o&&typeof o==='object'&&!Array.isArray(o)&&
    names.every(k=>Object.hasOwn(o,k))&&Object.keys(o).length===names.length,key)
}
function source(s){
  fields('source',s,['x','y','amp','phase'])
  const {x,y,amp,phase}=s
  number('source x',x,-4,4)
  number('source y',y,-4,4)
  number('amplitude',amp,0,1)
  number('phase',phase,-180,180)
  return {x,y,amp,phase}
}
function readGeometry(o,withAngle){
  fields('outline',o,withAngle?['points','closed','angle']:['points','closed'])
  check(Array.isArray(o.points)&&o.points.length<=96&&typeof o.closed==='boolean','outline')
  for(const p of o.points)check(Array.isArray(p)&&p.length===2&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<=22),'outline vertex')
  if(withAngle)number('outline angle',o.angle,0,360)
  return withAngle?shape(o):geometry(o)
}
function sketch(o){
  const draft=readGeometry(o,true)
  check(draft.points.some(([x,y],i,p)=>Math.hypot(x-p[0][0],y-p[0][1])>1e-8),'empty extrusion')
  return draft
}
function target(t){
  check(['radial','path','orbit'].includes(t?.motion),'target motion')
  const keys=['motion','strength',t.motion==='radial'?'speed':'drift']
  if(t.motion==='path')keys.push('path')
  else keys.push('range','bearing')
  if(Object.hasOwn(t,'solid'))keys.push('solid')
  else if(Object.hasOwn(t,'shape'))keys.push('shape')
  fields('target',t,keys)
  number('target strength',t.strength,-20,0)
  number('target speed',t.motion==='radial'?t.speed:t.drift,-40,40)
  if(t.motion==='path'){
    check(Array.isArray(t.path)&&t.path.length>=2&&t.path.length<=64,'target path')
    for(const p of t.path)check(Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.hypot(...p)<=1001,'path vertex')
    check(t.path.some(([x,y],i,p)=>Math.hypot(x-p[0][0],y-p[0][1])>=.01),'empty path')
  }else{
    number('target range',t.range,0,1000)
    number('target bearing',t.bearing,0,360)
  }
  if(keys.includes('shape'))readGeometry(t.shape,true)
  if(keys.includes('solid')){
    const s=t.solid
    check(solids.includes(s?.name),'target solid')
    const fields3D=['name','angle','elevation','bandwidth','height','taper']
    if(s.name==='sketch'){
      fields3D.push('sketch')
      sketch(s.sketch)
    }
    fields('target solid',s,fields3D)
    number('solid angle',s.angle,...limits.solidAngle)
    number('solid bandwidth',s.bandwidth,...limits.solidBandwidth)
    for(const k of ['elevation','height','taper'])number(k,s[k],...limits[k])
  }
  return targetData(t)
}
function parameter(key,value){
  const v=typeof value==='string'?value.trim():value
  if(Object.hasOwn(choices,key)){
    check(choices[key].includes(v),key)
    return v
  }
  if(Object.hasOwn(limits,key)){
    if(typeof v==='string')check(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(v),key)
    const n=number(key,typeof v==='string'?Number(v):v,...limits[key])
    if(key==='elements')check(Number.isInteger(n),key)
    return n||0
  }
  if(key==='linked'||key==='backed'){
    check([true,false,'true','false'].includes(v),key)
    return v===true||v==='true'
  }
  if(key==='outline'||key==='sketch'){
    const preset=typeof v==='string'&&Object.hasOwn(shapeNames,v)
    if(key==='outline')return preset?v:outlineText(readGeometry(json(key,v),false))
    const draft=sketch(preset?shape(makeShape(v)):json(key,v))
    return sketchText(draft)
  }
  const items=json(key,v)
  check(Array.isArray(items)&&items.length<=(key==='sources'?16:12),key)
  return JSON.stringify(items.map(key==='sources'?source:target))
}
export function settle(schema,delta,base=defaults){
  const params={...defaults,...base,...delta}
  for(const k of Object.keys(params)){
    if(!Object.hasOwn(schema.params,k)||!Object.hasOwn(defaults,k))throw Error('Unknown setting: '+k)
    params[k]=parameter(k,params[k])
  }
  return params
}
export function sceneFor(params){
  const p=settle(demo,params)
  check(!p.backed||p.antenna==='array','backed requires a linear array')
  const outline=Object.hasOwn(shapeNames,p.outline)?geometry(makeShape(p.outline)):JSON.parse(p.outline)
  Object.assign(outline,{angle:p.outlineAngle,bandwidth:p.outlineBandwidth})
  const solid={name:p.solid,angle:p.solidAngle,elevation:p.elevation,bandwidth:p.solidBandwidth,height:p.height,taper:p.taper}
  if(solid.name==='sketch')solid.sketch=Object.hasOwn(shapeNames,p.sketch)?shape(makeShape(p.sketch)):JSON.parse(p.sketch)
  else check(p.sketch===defaults.sketch,'sketch requires solid=sketch')
  return restore({
    version:2,mode:p.mode,
    antenna:{type:p.antenna,frequency:p.frequency,elements:p.elements,spacing:p.spacing,steering:p.steering,
      backed:p.backed,sources:JSON.parse(p.sources),selected:p.sources===defaults.sources?defaultAntenna.selected:0},
    radar:{frequency:p.radarFrequency,bandwidth:p.bandwidth,dwell:p.dwell,linked:p.linked,
      targets:JSON.parse(p.targets),outline,solid}
  })
}

// lab-export joins assignments with commas. Only split at the top level so
// compact and hand-formatted JSON geometry can be pasted straight back in.
export function parse(text){
  const delta={}
  let start=0,depth=0,quoted=false
  function read(end){
    const item=text.slice(start,end).trim()
    start=end+1
    if(!item)return
    const split=item.indexOf('=')
    if(split<1)throw Error('Use name=value for each setting.')
    const key=item.slice(0,split).trim(),value=item.slice(split+1).trim()
    if(!Object.hasOwn(defaults,key)||Object.hasOwn(delta,key))throw Error('Unknown or duplicate setting: '+key)
    check(value,key)
    delta[key]=value
  }
  for(let i=0;i<text.length;i++){
    const c=text[i]
    if(quoted&&c==='\\'){i++;continue}
    if(c==='"')quoted=!quoted
    if(quoted)continue
    if(c==='{'||c==='[')depth++
    if(c==='}'||c===']')depth--
    if(depth<0)throw Error('Unmatched bracket in settings.')
    if(!depth&&',\r\n'.includes(c))read(i)
  }
  if(quoted||depth)throw Error('Incomplete JSON in settings.')
  read(text.length)
  if(!Object.keys(delta).length)throw Error('Enter at least one setting.')
  return delta
}

import * as A from './antenna.js'
import * as R from './radar.js'
import {makeSolid,solidNames} from './solids.js'
import {makeShape,shapeNames} from './shape.js'

export const letters='ABCDEFGHIJKL'
export const entries=(scene)=>scene.sources??scene.targets
export const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x))
export const round=x=>Math.round(100*x)/100||0
export const phase=x=>round(((x+180)%360+360)%360-180)
const radians=Math.PI/180
export const makeSource=(x=0,y=0,p=0,amp=1)=>({x:round(x),y:round(y),amp,phase:phase(p)})
export const makeTarget=(range=450,bearing=0,speed=0,strength=0)=>({
  range,bearing,speed,strength,motion:'radial',drift:20
})
const makeOrbit=(r,b,drift,strength=0)=>({...makeTarget(r,b,0,strength),motion:'orbit',drift})
const makePath=(path,drift=22,strength=0)=>{
  const t={...makeTarget(0,0,0,strength),motion:'path',path,drift,offset:0}
  R.syncTarget(t)
  return t
}
export function aim(scene,degrees){
  const a=degrees*radians
  for(const s of scene.sources)s.phase=phase(-360*(s.x*Math.sin(a)+s.y*Math.cos(a)))
}
export function excite(scene,kind){
  const n=scene.sources.length
  scene.sources.forEach((s,i)=>{
    if(kind==='uniform')s.amp=1
    else if(kind==='taper')s.amp=round(.54-.46*Math.cos(2*Math.PI*(i+.5)/n))
    else s.phase=phase(kind==='step'?i*360/n:kind==='alternate'?i*180:kind==='random'?Math.random()*360:0)
  })
}
function line(n,d,a){
  return Array.from({length:n},(_,i)=>{
    const x=(i-(n-1)/2)*d
    return makeSource(x,0,-360*x*Math.sin(a*radians))
  })
}
const ring=(n,r,twist)=>Array.from({length:n},(_,i)=>{
  const theta=2*Math.PI*i/n
  return makeSource(r*Math.sin(theta),r*Math.cos(theta),twist?i*360/n:0)
})
export const examples=[
  {arc:'Curved array',ring:'Ring',spiral:'Phase vortex',line:'Straight line',grid:'Square grid',pair:'Opposite pair',random:'Random array',empty:'Blank canvas'},
  {start:'Three targets',crossing:'Crossing paths',orbits:'Orbiting group',pair:'Same range',close:'Close echoes',random:'Random scene',empty:'Blank scope'},
  shapeNames,solidNames
]
export function antennaPreset(name='arc'){
  const a={...A.defaults,type:'custom',selected:0,snap:false,tool:'move',sources:[]}
  switch(name){
    case 'arc':
      a.sources=Array.from({length:7},(_,i)=>makeSource((i-3)*.85,(i-3)**2*.12-.65))
      aim(a,25)
      a.selected=3
      break
    case 'ring':a.sources=ring(10,1.25,false);break
    case 'spiral':a.sources=ring(12,1.5,true);break
    case 'line':a.sources=line(8,.55,0);break
    case 'grid':
      a.sources=Array.from({length:16},(_,i)=>makeSource((i%4-1.5)*.75,(Math.floor(i/4)-1.5)*.75))
      aim(a,-40)
      break
    case 'pair':a.sources=[makeSource(-.75,0),makeSource(.75,0,180)];break
    case 'random':
      a.sources=Array.from({length:4+Math.floor(Math.random()*9)},()=>makeSource(6*Math.random()-3,6*Math.random()-3,Math.random()*360,round(.3+.7*Math.random())))
      break
    case 'empty':a.tool='add';break
    case 'array':case 'short':case 'dipole':a.type=name;break
    default:throw Error('Unknown antenna example')
  }
  return a
}
export function convert(a){
  const sources=a.type==='array'?line(a.elements,a.spacing,a.steering):[makeSource()]
  if(sources.some(s=>Math.abs(s.x)>4))return false
  Object.assign(a,{type:'custom',sources,selected:0,tool:'move',backed:false})
  return true
}
export function radarPreset(name='start'){
  const r={...R.defaults,linked:false,tool:'move',selected:0,targets:R.defaults.targets.map(t=>({...makeTarget(),...t}))}
  const [a,b]=r.targets
  switch(name){
    case 'start':
      a.bearing=25
      r.targets[2]=makeOrbit(800,304,34,-5)
      break
    case 'pair':b.range=a.range;break
    case 'close':b.range=a.range+15;r.bandwidth=3;break
    case 'orbits':r.targets=Array.from({length:6},(_,i)=>makeOrbit(180+132*i,(60*i+22)%360,(i%2?-1:1)*(13+4*i),-2*i));break
    case 'crossing':
      r.targets=[
        makePath([[-790,320],[-430,130],[0,310],[520,440],[810,510]],33),
        makePath([[445,-720],[60,-250],[0,310],[-160,510],[-450,780]],39,-3),
        makeOrbit(690,253,38,-9)
      ];break
    case 'random':
      r.targets=Array.from({length:3+Math.floor(Math.random()*8)},(_,i)=>{
        const range=Math.round(130+810*Math.random()),angle=Math.floor(Math.random()*360),v=Math.round(Math.random()*80)-40
        return (i%3===1?makeOrbit:makeTarget)(range,angle,v,-Math.round(Math.random()*14))
      })
      break
    case 'empty':r.targets=[];r.tool='add';break
    default:throw Error('Unknown radar example')
  }
  return r
}
export function duplicate(state){
  const list=entries(state),src=list[state.selected]
  if(!src||list.length>=(state.sources?16:12))return
  const copy=structuredClone(src)
  if(state.sources){
    copy.x=round(src.x+(src.x>3.45?-.5:.5))
    copy.y=round(src.y+(src.y>3.45?-.5:.5))
  }else{
    copy.bearing=(src.bearing+25)%360
    if(src.motion==='path'){
      const cos=Math.cos(25*radians),sin=Math.sin(25*radians)
      copy.path=src.path.map(([x,y])=>[x*cos+y*sin,y*cos-x*sin])
      R.syncTarget(copy)
    }
  }
  list.push(copy)
  state.selected=list.length-1
  state.tool='move'
}
export function remove(state){
  const list=entries(state)
  list.splice(state.selected,1)
  state.selected=clamp(state.selected,0,Math.max(list.length-1,0))
  state.tool=list.length?'move':'add'
}

// State is data only. The gain function is derived from the antenna at render time.
export function snapshot(a,r,mode,rates){
  const {gain,...radar}=r
  return structuredClone({version:2,antenna:a,radar,mode,rates})
}
export function replace(obj,next){
  for(const key of Object.keys(obj))delete obj[key]
  Object.assign(obj,structuredClone(next))
}
export const speeds=[.25,.5,1,2,4]
export function restore(data){
  if(!data||typeof data!=='object'||(!data.antenna&&!data.radar))throw Error('Missing scene')
  if(data.version!=null&&data.version!==2)throw Error('Unsupported scene version')
  const antenna=antennaPreset(data.antenna?.type==='custom'?'empty':'array'), radar=radarPreset('start')
  // The original single-array version had radial targets only.
  if(!data.version)radar.targets=R.defaults.targets.map(t=>({...makeTarget(),...t}))
  validateSetup(data,antenna,radar)
  const rates=[0,1].map(i=>speeds.includes(data.rates?.[i])?data.rates[i]:1)
  const mode=['3d','waves','polar','scope','doppler','shape','solid'].includes(data.mode)?data.mode:'waves'
  if(mode==='solid'&&!radar.solid)radar.solid=makeSolid()
  if(mode==='shape'&&!radar.outline)radar.outline={...makeShape(),bandwidth:600}
  return {antenna,radar,rates,mode}
}
function arrayOf(items,max,key){
  if(!Array.isArray(items)||items.length>max||items.some(o=>!o||typeof o!=='object'||Array.isArray(o)))throw Error('Invalid '+key)
}
// Target copies contain just the geometry. Keep the editor's working
// outline independent so later changes cannot alter an attached shape.
function readShape(src,editor=false){
  if(!src||!Array.isArray(src.points)||src.points.length>96||
    typeof src.closed!=='boolean'||!Number.isFinite(src.angle)||src.angle<0||src.angle>360)
    throw Error('Invalid target outline')
  const points=Array.from(src.points,p=>{
    if(!Array.isArray(p)||p.length!==2||!Number.isFinite(p[0])||!Number.isFinite(p[1])||
      Math.abs(p[0])>22||Math.abs(p[1])>22)throw Error('Invalid outline vertex')
    return [p[0],p[1]]
  })
  const out={points,angle:src.angle,closed:src.closed}
  if(editor){
    const bandwidth=src.bandwidth??600
    if(!Number.isFinite(bandwidth)||bandwidth<1||bandwidth>2000)throw Error('Invalid outline bandwidth')
    out.bandwidth=bandwidth
    out.tool=['draw','edit','erase'].includes(src.tool)?src.tool:points.length?'edit':'draw'
    out.selected=Number.isInteger(src.selected)?clamp(src.selected,0,Math.max(points.length-1,0)):0
  }
  return out
}
function readSolid(src){
  if(!src||typeof src.name!=='string'||(!Object.hasOwn(solidNames,src.name)&&src.name!=='sketch'))throw Error('Invalid solid')
  const out=makeSolid(src.name)
  for(const [k,min,max] of [['angle',0,360],['elevation',-90,90],['bandwidth',1,2000],['height',.2,20],['taper',10,150]]){
    const v=src[k]??out[k]
    if(!Number.isFinite(v)||v<min||v>max)throw Error('Invalid '+k)
    out[k]=v
  }
  out.heat=src.heat!==false
  if(out.name==='sketch'){
    const draft=readShape(src.sketch)
    if(!draft.points.some(([x,y])=>Math.hypot(x-draft.points[0][0],y-draft.points[0][1])>1e-8))throw Error('Empty extrusion')
    out.sketch=draft
  }
  return out
}
export function validateSetup(data,a,r){
  const {antenna:s,radar:t}=data
  function set(obj,src,keys){
    for(const [key,lo,hi,integer] of keys){
      const v=src[key]
      if(Number.isFinite(v)&&v>=lo&&v<=hi&&(!integer||Number.isInteger(v)))obj[key]=v
    }
  }
  function selection(obj,src,count){
    obj.selected=Number.isInteger(src.selected)?clamp(src.selected,0,Math.max(count-1,0)):0
    obj.tool=count?'move':'add'
  }
  if(s){
    if(['custom','array','dipole','short'].includes(s.type))a.type=s.type
    set(a,s,[['frequency',.3,15],['elements',2,16,true],['spacing',.1,1.5],['steering',-90,90]])
    a.backed=s.backed===true&&a.type==='array'
    a.snap=s.snap===true
    if(s.sources!=null){
      arrayOf(s.sources,16,'sources')
      a.sources=s.sources.map(src=>{
        const out=makeSource()
        set(out,src,[['x',-4,4],['y',-4,4],['amp',0,1],['phase',-180,180]])
        return out
      })
      selection(a,s,a.sources.length)
    }
  }
  if(t){
    set(r,t,[['frequency',.3,15],['bandwidth',1,100],['dwell',10,200]])
    r.linked=t.linked===true
    if(t.solid!=null)r.solid=readSolid(t.solid)
    if(t.outline!=null)r.outline=readShape(t.outline,true)
    if(t.targets!=null){
      arrayOf(t.targets,12,'targets')
      const previous=r.targets
      r.targets=t.targets.map((src,i)=>{
        const out=previous[i]??makeTarget()
        Object.assign(out,{motion:'radial',strength:0,drift:20})
        delete out.path;delete out.offset;delete out.shape;delete out.solid
        if(src.solid!=null)out.solid=readSolid(src.solid)
        else if(src.shape!=null)out.shape=readShape(src.shape)
        set(out,src,[['range',0,1000],['bearing',0,360],['speed',-40,40],['strength',-20,0],['drift',-40,40]])
        if(src.motion==='orbit')out.motion='orbit'
        if(src.motion==='path'){
          if(!Array.isArray(src.path)||src.path.length<2||src.path.length>64)throw Error('Invalid path')
          out.path=src.path.map(p=>{
            if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||Math.hypot(...p)>1001)throw Error('Invalid point')
            return [...p]
          })
          if(out.path.every(([x,y])=>Math.hypot(x-out.path[0][0],y-out.path[0][1])<.01))throw Error('Empty path')
          out.motion='path'
          out.offset=Number.isFinite(src.offset)?clamp(src.offset,0,260000):0
        }
        R.syncTarget(out)
        return out
      })
      selection(r,t,r.targets.length)
    }
  }
}

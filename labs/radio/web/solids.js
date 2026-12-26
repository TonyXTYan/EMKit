import {makeModel} from './models.js'

export const solidNames={plane:'Airliner',car:'Sports car',boat:'Yacht',sphere:'Sphere',box:'Box',cone:'Cone'}
export const makeSolid=(name='plane')=>({name,angle:194,elevation:12,bandwidth:250,heat:true,height:3,taper:85})
const vehicleCache=new Map()
const shapeCache=new WeakMap()
const circle=n=>Array.from({length:n},(_,i)=>2*Math.PI*i/n)
const eps=1e-9
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
const sign=x=>Math.abs(x)<eps?0:Math.sign(x)
const overlap=(a,b,p,q)=>Math.max(a,b)>=Math.min(p,q)&&Math.max(p,q)>=Math.min(a,b)
function intersects(a,b,c,d){
  return overlap(a[0],b[0],c[0],d[0])&&overlap(a[1],b[1],c[1],d[1])&&
    sign(cross(a,b,c))*sign(cross(a,b,d))<=0&&sign(cross(c,d,a))*sign(cross(c,d,b))<=0
}
// Detect crossings first. A self-intersection has no unique interior in this
// editor, so show the individual walls there and omit the lid and base.
function caps(points){
  const n=points.length
  if(n<3)return []
  let area=0
  for(let i=0;i<n;i++){
    const a=points[i],b=points[(i+1)%n]
    area+=a[0]*b[1]-a[1]*b[0]
    for(let j=i+2;j<n;j++){
      if(!i&&j===n-1)continue
      if(intersects(a,b,points[j],points[(j+1)%n]))return []
    }
  }
  if(!sign(area))return []
  const ids=Array.from(points.keys()),out=[]
  if(area<0)ids.reverse()
  while(ids.length>=3){
    let changed=false
    for(let i=0;i<ids.length;i++){
      const a=ids.at(i-1),b=ids[i],c=ids[(i+1)%ids.length]
      const turn=sign(cross(points[a],points[b],points[c]))
      if(turn<0)continue
      if(turn===1){
        const occupied=ids.some(k=>k!==a&&k!==b&&k!==c&&
            cross(points[a],points[b],points[k])>=-eps&&
            cross(points[b],points[c],points[k])>=-eps&&
            cross(points[c],points[a],points[k])>=-eps)
        if(occupied)continue
        out.push([a,b,c])
      }
      ids.splice(i,1);changed=true;break
    }
    if(!changed)return []
  }
  return out
}

export function extrude(sketch,h,scale){
  const points=sketch.points.filter(([x,y],i,pts)=>!i||Math.hypot(x-pts[i-1][0],y-pts[i-1][1])>eps)
  if(points.length>2&&sketch.closed&&Math.hypot(points[0][0]-points.at(-1)[0],points[0][1]-points.at(-1)[1])<eps)points.pop()
  const n=points.length
  if(n<2)return []
  const closed=sketch.closed&&n>2
  const top=closed?caps(points):[]
  const min=axis=>Math.min(...points.map(p=>p[axis])),max=axis=>Math.max(...points.map(p=>p[axis]))
  const cx=(min(0)+max(0))/2,cy=(min(1)+max(1))/2
  const lo=points.map(([x,y])=>[x,y,-h/2])
  const hi=points.map(([x,y])=>[cx+scale*(x-cx),cy+scale*(y-cy),h/2])
  const mesh=[]
  const rev=points.reduce((s,p,i)=>s+cross([0,0],p,points[(i+1)%n]),0)<0
  for(let i=0;i<(closed?n:n-1);i++){
    const next=(i+1)%n,a=rev?next:i,b=rev?i:next
    mesh.push({a:lo[a],b:lo[b],c:hi[b],mat:'body'},{a:lo[a],b:hi[b],c:hi[a],mat:'body'})
  }
  for(const [a,b,c] of top){
    mesh.push({a:hi[a],b:hi[b],c:hi[c],mat:'accent'},{a:lo[c],b:lo[b],c:lo[a],mat:'trim'})
  }
  mesh.capped=!!top.length
  return mesh
}
function primitive(name){
  if(name==='box')return extrude({points:[[-5,-3],[5,-3],[5,3],[-5,3]],closed:true},5,1)
  const mesh=[]
  if(name==='sphere'){
    const grid=Array.from({length:31},(_,i)=>{
      const a=Math.PI*(i/30-.5)
      return circle(64).map(b=>[5*Math.cos(a)*Math.cos(b),5*Math.cos(a)*Math.sin(b),5*Math.sin(a)])
    })
    for(let i=0;i<30;i++)for(let j=0;j<64;j++){
      const k=(j+1)%64,a=grid[i][j],b=grid[i][k],c=grid[i+1][k],d=grid[i+1][j]
      if(i>0)mesh.push({a,b,c,mat:'body'})
      if(i<29)mesh.push({a,b:c,c:d,mat:'body'})
    }
  }else if(name==='cone'){
    const rim=circle(80).map(t=>[5*Math.cos(t),5*Math.sin(t),-4])
    const tip=[0,0,4],base=[0,0,-4]
    rim.forEach((a,i)=>{
      const b=rim[(i+1)%rim.length]
      mesh.push({a,b,c:tip,mat:'body'},{a:b,b:a,c:base,mat:'accent'})
    })
  }else throw new Error('Unknown solid')
  return mesh
}
export function meshFor(s){
  if(s.name==='sketch'){
    const key=JSON.stringify([s.sketch,s.height,s.taper])
    const cached=shapeCache.get(s)
    if(cached?.key===key)return cached.mesh
    const mesh=extrude(s.sketch,s.height,s.taper/100)
    shapeCache.set(s,{key,mesh})
    return mesh
  }
  if(!vehicleCache.has(s.name)){
    const mesh=['plane','car','boat'].includes(s.name)?makeModel(s.name):primitive(s.name)
    vehicleCache.set(s.name,mesh)
  }
  return vehicleCache.get(s.name)
}
const radii=new WeakMap()
export function extent(mesh){
  if(!radii.has(mesh)){
    let size=.1
    for(const {a,b,c} of mesh)size=Math.max(size,Math.hypot(...a),Math.hypot(...b),Math.hypot(...c))
    radii.set(mesh,size)
  }
  return radii.get(mesh)
}

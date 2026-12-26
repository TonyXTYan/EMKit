import {themes, SANS, PAGE_FONTS} from './kit/style.js'

// Bearings run clockwise from +y. The camera and sensor have separate poses.
const rad=Math.PI/180, tau=2*Math.PI
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const wrap=v=>((v%360)+360)%360
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const scale=(a,s)=>[a[0]*s,a[1]*s,a[2]*s]
const unit=a=>scale(a,1/(Math.hypot(...a)||1))
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
function direction(angle,elevation) {
  const c=Math.cos(rad*elevation)
  return [c*Math.sin(rad*angle),c*Math.cos(rad*angle),Math.sin(rad*elevation)]
}
function basis(angle,elevation){
  const front=direction(angle,elevation), right=[-Math.cos(angle*rad),Math.sin(angle*rad),0]
  return {front,right,up:cross(front,right)}
}
const poses={iso:[141,22],top:[180,90],side:[180,0]}
const cameraDistance=5.2, orbit=1.19
const sun=basis(206,55), shadowSize=512

// Illustrative materials only. The signal is always read from the facet
// weights, never derived from the surface colour, lighting or camera.
const materials={
  body:[222,231,240,42], trim:[39,53,71,37], glass:[12,38,63,91],
  accent:[10,93,133,55], engine:[125,142,160,85], gold:[245,121,27,53]
}

// The private drawing copy uses the bounding radius as its unit. Preserve
// facet order and never write to the positions consumed by the radar model.
function geometry(triangles){
  let radius=0, bottom=0
  const vertices=[], faces=[], colours=[], adjacent=new Map()
  for(const {a,b,c,mat} of triangles){
    const n=unit(cross(sub(b,a),sub(c,a)))
    faces.push(n)
    colours.push(materials[mat]||materials.body)
    for(const p of [a,b,c]){
      radius=Math.max(radius,Math.hypot(...p))
      bottom=Math.min(bottom,p[2])
      vertices.push(p)
    }
  }
  radius=radius||1
  const points=vertices.map((p,i)=>{
    const q=scale(p,1/radius)
    const key=q.map(x=>Math.round(1e6*x)).join(',')
    let group=adjacent.get(key)
    if(!group)adjacent.set(key,group=[])
    group.push(faces[Math.floor(i/3)])
    return {q,group}
  })
  // Smooth rounded surfaces, keeping hard creases. Face winding may vary
  // across neighbouring facets or across two sides of an open sheet.
  const normals=points.map(({group},i)=>{
    const n=faces[Math.floor(i/3)], sum=[0,0,0]
    for(const q of group){
      const c=dot(n,q)
      if(Math.abs(c)<.85)continue
      for(let j=0;j<3;j++)sum[j]+=c<0?-q[j]:q[j]
    }
    return unit(sum)
  })
  const positions=points.map(p=>p.q)
  const projected=new Float32Array(6*positions.length)
  const shadow=new Float32Array(shadowSize**2)
  for(let i=0;i<positions.length;i++){
    const p=positions[i], k=i*6
    projected[k]=(1+dot(p,sun.right))*shadowSize/2
    projected[k+1]=(1-dot(p,sun.up))*shadowSize/2
    projected[k+2]=dot(p,sun.front)
  }
  raster(projected,shadowSize,shadowSize,shadow)
  return {radius,bottom:bottom/radius,positions,normals,faces,colours,projected,shadow}
}

// Orthographic depth for shadow mapping, reciprocal depth for perspective.
// Pixel centres are at half-integers. The same coverage rule applies to both.
function raster(v,w,h,z,ids,rgba){
  z.fill(-Infinity)
  if(ids)ids.fill(-1)
  for(let i=0,face=0;i<v.length;i+=18,face++){
    const x=v[i],y=v[i+1],x1=v[i+6],y1=v[i+7],x2=v[i+12],y2=v[i+13]
    const x0=Math.max(0,Math.ceil(Math.min(x,x1,x2)-.5))
    const y0=Math.max(0,Math.ceil(Math.min(y,y1,y2)-.5))
    const endX=Math.min(w-1,Math.floor(Math.max(x,x1,x2)-.5))
    const endY=Math.min(h-1,Math.floor(Math.max(y,y1,y2)-.5))
    if(x0>endX||y0>endY)continue
    const a=x1-x,b=y1-y,c=x2-x,d=y2-y, det=a*d-b*c
    if(Math.abs(det)<1e-8)continue
    const sx=d/det,sy=-c/det,tx=-b/det,ty=a/det
    for(let row=y0;row<=endY;row++){
      let s=(x0+.5-x)*sx+(row+.5-y)*sy, t=(x0+.5-x)*tx+(row+.5-y)*ty
      for(let px=x0,k=row*w+x0;px<=endX;px++,k++,s+=sx,t+=tx){
        if(s<-.00001||t<-.00001||s+t>1.00001)continue
        const u=1-s-t, depth=u*v[i+2]+s*v[i+8]+t*v[i+14]
        if(depth<=z[k])continue
        z[k]=depth
        if(!ids)continue
        ids[k]=face
        const j=k*4
        rgba[j]=u*v[i+3]+s*v[i+9]+t*v[i+15]
        rgba[j+1]=u*v[i+4]+s*v[i+10]+t*v[i+16]
        rgba[j+2]=u*v[i+5]+s*v[i+11]+t*v[i+17]
        rgba[j+3]=255
      }
    }
  }
}

// Evaluate lighting only when the camera moves. The narrow highlight
// across the body represents a long overhead light reflected in the paint.
function project(mesh,cam,w,h,zoom){
  const {positions,normals,faces,colours,projected:v}=mesh
  const {right,up,front}=cam
  let x0=0,x1=0,y0=0,y1=0,side
  for(let i=0,k=0;i<positions.length;i++,k+=6){
    const p=positions[i], n=normals[i],face=Math.floor(i/3)
    const q=cameraDistance/(cameraDistance-dot(p,front))
    const x=dot(p,right)*q, y=-dot(p,up)*q
    v[k]=x;v[k+1]=y;v[k+2]=q
    x0=Math.min(x,x0);x1=Math.max(x,x1)
    y0=Math.min(y,y0);y1=Math.max(y,y1)
    if(i%3===0)side=dot(faces[face],front)*cameraDistance<dot(faces[face],p)?-1:1
    const nz=n[2]*side, key=Math.max(0,dot(n,sun.front)*side)
    const eye=clamp(side*dot(n,front),0,1)
    const reflected=2*nz*eye-front[2]
    const m=colours[face], rim=(1-eye)**4
    const lit=.49+.17*nz+.37*key
    const streak=Math.exp(-75*(reflected-.47)**2)
    const spec=m[3]*(streak*.62+.7*rim+Math.max(0,2*eye*key-dot(front,sun.front))**34)
    const sky=m===materials.glass?Math.max(0,reflected)*54:0
    v[k+3]=lit*m[0]+spec-11*(1-key)+.48*sky
    v[k+4]=lit*m[1]+spec+5*(1-key)+.9*sky
    v[k+5]=lit*m[2]+spec+22*(1-key)+sky
  }
  const compact=w<535, avail=Math.max(80,h-(compact?37:56))
  const s=zoom*Math.min((compact?.84:.73)*w/(x1-x0||1),.79*avail/(y1-y0||1),.443*w,.92*h)
  const cx=w/2-(x0+x1)*s/2, cy=h/2-(compact?0:9)-(y0+y1)*s/2
  return {...cam,cx,cy,s,w,h,compact}
}

function screen(view,p){
  const k=view.s*cameraDistance/(cameraDistance-dot(p,view.front))
  return [view.cx+k*dot(p,view.right),view.cy-k*dot(p,view.up)]
}

// Reconstruct positions from the depth buffer. A small shadow kernel
// softens contacts where the wing meets an engine or the fuselage.
function shade(mesh,v,buf,density,light){
  const {width:w,height:h,depth,ids,image}=buf, rgba=image.data
  const {cx,cy,s}=v, shadow=mesh.shadow
  const transform=axis=>[dot(v.right,axis),dot(v.up,axis),dot(v.front,axis)]
  const U=transform(sun.right),V=transform(sun.up),Z=transform(sun.front)
  const offsets=[-1,1,-w,w]
  let count=0
  for(let k=0;k<ids.length;k++){
    if(ids[k]<0)continue
    buf.visible[count++]=k
    const iz=1/depth[k], x=((k%w+.5)/density-cx)*iz/s
    const y=(cy-(Math.floor(k/w)+.5)/density)*iz/s,z=cameraDistance*(1-iz)
    const u=Math.floor((1+x*U[0]+y*U[1]+z*U[2])*shadowSize/2)
    const b=Math.floor((1-x*V[0]-y*V[1]-z*V[2])*shadowSize/2)
    const k0=u+b*shadowSize, test=x*Z[0]+y*Z[1]+z*Z[2]+.019
    let blocked=0, edge=0
    for(let j=0;j<4;j++){
      if(shadow[k0+(j<2?offsets[j]:j===2?-shadowSize:shadowSize)]>test)blocked++
      const near=depth[k+offsets[j]]
      if(near>depth[k]+.005)edge+=.072
      else if(near===-Infinity&&light)edge+=.14
    }
    const dim=1-edge-blocked*.072
    rgba[k*4]*=dim
    rgba[k*4+1]*=dim
    rgba[k*4+2]*=dim+blocked*.012
  }
  buf.count=count
  buf.base.set(rgba)
}

function render(mesh,view,density,buf,light){
  const w=Math.ceil(view.w*density),h=Math.ceil(view.h*density)
  if(!buf||buf.width!==w||buf.height!==h){
    const canvas=document.createElement('canvas')
    canvas.width=w;canvas.height=h
    const ctx=canvas.getContext('2d')
    buf={canvas,ctx,width:w,height:h,image:ctx.createImageData(w,h),base:new Uint8ClampedArray(4*w*h),
      depth:new Float32Array(w*h),ids:new Int32Array(w*h),visible:new Int32Array(w*h)}
  }
  const pts=mesh.projected
  for(let k=0;k<pts.length;k+=6){
    pts[k]=(view.cx+pts[k]*view.s)*density
    pts[k+1]=(view.cy+pts[k+1]*view.s)*density
  }
  buf.image.data.fill(0)
  raster(pts,w,h,buf.depth,buf.ids,buf.image.data)
  shade(mesh,view,buf,density,light)
  buf.fresh=true
  return buf
}

// Warmth encodes a per-facet return weight. It adds a coat of orange to
// the material, retaining enough local shading to read the original form.
function lightReturns(buf,weights){
  if(!buf.fresh&&weights===buf.previousWeights)return
  const {base,image,visible,ids,count}=buf, rgba=image.data
  if(!weights)rgba.set(base)
  else{
    if(!buf.heat||buf.heat.length!==weights.length)buf.heat=new Float32Array(weights.length)
    const heat=buf.heat
    for(let i=0;i<weights.length;i++)heat[i]=.92*(1-(1-clamp(weights[i],0,1)**1.12)**2.15)
    for(let i=0;i<count;i++){
      const k=visible[i], pixel=k*4, a=heat[ids[k]]||0
      rgba[pixel]=base[pixel]*(1-a)+a*(232+.32*base[pixel])
      rgba[pixel+1]=base[pixel+1]*(1-a)+a*(12+135*a**3+.31*base[pixel+1])
      rgba[pixel+2]=base[pixel+2]*(1-a)+a*17
    }
  }
  buf.fresh=false
  buf.previousWeights=weights
  buf.ctx.putImageData(image,0,0)
}

function distanceStep(target){
  const decade=10**Math.floor(Math.log10(target))
  return [1,2,5,10].find(k=>k*decade>=target)*decade
}

function line(ctx,[x,y],[u,v]){
  ctx.moveTo(x,y)
  ctx.lineTo(u,v)
}
function dotAt(ctx,x,y,r,fill){
  ctx.beginPath()
  ctx.arc(x,y,r,0,tau)
  ctx.fillStyle=fill
  ctx.fill()
}

// The azimuth circle is a direction guide through the origin. Grid and
// ruler share a physical spacing evaluated at the origin's depth.
function backdrop(ctx,v,mesh,t){
  const {w,h,s,cx,cy,compact}=v
  const radius=Math.hypot(w,h)*.53
  const bg=ctx.createRadialGradient(cx,cy,0,cx,cy,radius)
  bg.addColorStop(0,t.light?'#dae7f0':'#122331')
  bg.addColorStop(.68,t.light?'#f0f5fa':'#080e16')
  bg.addColorStop(1,t.paper)
  ctx.fillStyle=bg
  ctx.fillRect(0,0,w,h)
  const floor=mesh.bottom-.06
  const metres=distanceStep((compact?25:39)*mesh.radius/s)
  const pitch=metres/mesh.radius
  const grid=ctx.createRadialGradient(cx,cy,0,cx,cy,radius)
  grid.addColorStop(0,t.veil(.15))
  grid.addColorStop(.79,t.veil(.045))
  grid.addColorStop(1,t.veil(0))
  ctx.save()
  if(Math.abs(v.front[2]-floor/cameraDistance)>.05){
    ctx.strokeStyle=grid
    ctx.lineWidth=.85
    ctx.beginPath()
    for(let j=-Math.floor(2.65/pitch);j<=2.65/pitch;j++){
      const p=j*pitch
      line(ctx,screen(v,[p,-2.65,floor]),screen(v,[p,2.65,floor]))
      line(ctx,screen(v,[-2.65,p,floor]),screen(v,[2.65,p,floor]))
    }
    ctx.stroke()
    if(v.front[2]>0){
      const [x,y]=screen(v,[0,0,floor])
      ctx.save()
      ctx.translate(x,y)
      ctx.scale(.92*s,(.1+v.front[2]*.61)*s)
      const shadow=ctx.createRadialGradient(0,0,0,0,0,1)
      shadow.addColorStop(0,t.light?'rgba(13,41,74,.24)':'rgba(0,0,0,.7)')
      shadow.addColorStop(1,'rgba(8,21,34,0)')
      ctx.fillStyle=shadow
      ctx.fillRect(-1,-1,2,2)
      ctx.restore()
    }
  }
  ctx.strokeStyle=t.veil(.29)
  ctx.lineWidth=.9
  ctx.beginPath()
  for(let a=0;a<=360;a+=2)ctx.lineTo(...screen(v,scale(direction(a,0),orbit)))
  ctx.stroke()
  ctx.beginPath()
  for(let a=0;a<360;a+=5){
    const p=direction(a,0)
    line(ctx,screen(v,scale(p,orbit)),screen(v,scale(p,orbit+(a%30?4:9)/s)))
  }
  ctx.stroke()
  if(Math.abs(v.front[2])>.09){
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.fillStyle=t.soft
    ctx.font='10px '+PAGE_FONTS.mono
    for(let a=0;a<360;a+=90){
      const [x,y]=screen(v,scale(direction(a,0),orbit+26/s))
      if(x<20||x>w-20||y<40||y>h-(compact?15:51))continue
      ctx.fillText(a+'°',x,y)
    }
  }
  ctx.restore()
  return metres
}

function sensorPoint(v,a,e){
  const [x,y]=screen(v,scale(direction(a,e),orbit))
  const dx=x-v.cx,dy=y-v.cy
  // Pin a clipped direction to the edge so it can still be picked.
  const marginBottom=v.compact?23:23+clamp(Math.max(295-x,225-v.w+x),0,44)
  const edge=clamp(Math.min((dx>0?v.w-23-v.cx:v.cx-23)/(Math.abs(dx)||1),
    (dy>0?v.h-marginBottom-v.cy:v.cy-47)/(Math.abs(dy)||1)),0,1)
  return [clamp(v.cx+dx*edge,23,v.w-23),clamp(v.cy+dy*edge,47,v.h-marginBottom)]
}

function beam(ctx,v,state,t,time,x,y){
  const {cx,cy}=v
  const dx=cx-x,dy=cy-y,len=Math.hypot(dx,dy)
  const colour=t.light?'#bd5305':'#ff9c4f'
  ctx.save()
  ctx.strokeStyle=colour
  ctx.lineWidth=1.2
  ctx.globalAlpha=.68
  ctx.setLineDash([3,4])
  ctx.beginPath()
  const n=Math.ceil(Math.abs(state.elevation)/2)
  for(let i=0;i<=n;i++){
    ctx.lineTo(...screen(v,scale(direction(state.angle,state.elevation*i/(n||1)),orbit)))
  }
  ctx.lineTo(x,y)
  ctx.stroke()
  const [u,b]=screen(v,scale(direction(state.angle,0),orbit))
  dotAt(ctx,u,b,3,colour)
  ctx.setLineDash([])
  ctx.translate(x,y)
  ctx.rotate(Math.atan2(dy,dx))
  const funnel=ctx.createLinearGradient(0,0,len,0)
  funnel.addColorStop(0,t.light?'rgba(247,122,35,.38)':'rgba(255,152,68,.41)')
  funnel.addColorStop(1,'rgba(236,93,6,0)')
  const spread=Math.min(len*.32,73)
  ctx.beginPath()
  ctx.moveTo(0,0);ctx.lineTo(len,-spread);ctx.lineTo(len,spread);ctx.closePath()
  ctx.fillStyle=funnel
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(0,0)
  ctx.lineTo(len,0)
  ctx.lineWidth=.9
  ctx.stroke()
  ctx.lineWidth=1.6
  const width=Math.atan2(spread,len)
  for(let i=0;i<6;i++){
    const phase=(i+(time*1.6)%1)/6
    const r=18+(len-18)*phase
    ctx.globalAlpha=.94*(1-phase)
    ctx.beginPath()
    ctx.arc(0,0,r,-width,width)
    ctx.stroke()
  }
  ctx.restore()
}

function sensor(ctx,x,y,t,active){
  ctx.save()
  const orange=t.light?'#ee730a':'#ff983e'
  ctx.shadowBlur=active?26:17
  ctx.shadowColor=orange
  dotAt(ctx,x,y,13,orange)
  ctx.shadowBlur=0
  ctx.strokeStyle=t.light?'#923e03':'#ffd1a4'
  ctx.lineWidth=1
  ctx.stroke()
  ctx.translate(x,y)
  ctx.strokeStyle='#331d0d'
  ctx.lineWidth=1.5
  ctx.lineCap='round'
  dotAt(ctx,0,-3,1.9,ctx.strokeStyle)
  ctx.beginPath()
  line(ctx,[0,0],[-3,7]);line(ctx,[0,0],[3,7]);line(ctx,[-2,5],[2,5])
  for(const sign of [1,-1]){
    for(const r of [4.3,7.4]){
      const a=sign>0?0:Math.PI
      ctx.moveTo(r*Math.cos(a-.7),-3+r*Math.sin(a-.7))
      ctx.arc(0,-3,r,a-.7,a+.7)
    }
  }
  ctx.stroke()
  ctx.restore()
}

function labels(ctx,v,mesh,state,t,metres){
  ctx.save()
  const width=metres*v.s/mesh.radius
  const left=v.compact?14:20
  ctx.font='11px '+PAGE_FONTS.mono
  ctx.strokeStyle=t.text
  ctx.fillStyle=t.text
  ctx.lineWidth=1.1
  ctx.beginPath()
  line(ctx,[left,28],[left+width,28])
  for(let i=0;i<=4;i++){
    const x=left+width*i/4
    line(ctx,[x,28],[x,i%4?25:22])
  }
  ctx.stroke()
  ctx.fillText(+metres.toPrecision(3)+' m',left,17)
  const x=left+width+37,y=33
  ctx.textBaseline='middle'
  ctx.textAlign='center'
  ctx.font='600 10px '+SANS
  for(let i=0;i<3;i++){
    const dx=v.right[i],dy=-v.up[i]
    if(Math.hypot(dx,dy)<.15)continue
    ctx.strokeStyle=t.apart[i]
    ctx.fillStyle=t.apart[i]
    ctx.lineWidth=1.65
    ctx.beginPath()
    line(ctx,[x,y],[x+dx*17,y+dy*17])
    ctx.stroke()
    ctx.fillText('xyz'[i],x+dx*24,y+dy*24)
  }
  dotAt(ctx,x,y,2,t.ink)
  ctx.font='11px '+PAGE_FONTS.mono
  ctx.textAlign='right'
  ctx.fillStyle=t.apart[1]
  ctx.fillText('AZ '+Math.round(state.angle)+'°   EL '+(state.elevation>0?'+':'')+Math.round(state.elevation)+'°',v.w-left,21)
  ctx.restore()
}

// A projected spherical point has two possible ranges. Refine nearby
// bearings on both hemispheres and favour continuity across a drag.
function pick(v,state,x,y){
  let best=Infinity,az=state.angle,el=state.elevation
  const previous=direction(az,el)
  function tryPoint(a,e){
    const [u,b]=sensorPoint(v,a,e)
    const cost=(x-u)**2+(y-b)**2+150*(1-dot(previous,direction(a,e)))
    if(cost<best){best=cost;az=wrap(a);el=e}
  }
  tryPoint(Math.round(az),el)
  for(let e=-90;e<=90;e+=10)for(let a=0;a<360;a+=10)tryPoint(a,e)
  const start=Math.round(az),mid=Math.round(el)
  for(let e=Math.max(-90,mid-10);e<=Math.min(90,mid+10);e++)
    for(let a=start-10;a<=start+10;a++)tryPoint(a,e)
  return [az,el]
}

export function createSolidView(canvas,onChange,onBeforeEdit){
  const ctx=canvas.getContext('2d'),back=document.createElement('canvas')
  let pose=poses.iso,zoomLevel=1,view,state,source,mesh,buf,cache,point,gesture,metres
  function draw(next,triangles,response,t=themes.dark,time=0){
    state=next
    const {width:w,height:h}=canvas.getBoundingClientRect()
    if(w<1||h<1)return
    const dpr=Math.min(2,globalThis.devicePixelRatio||1)
    const moving=gesture?.kind==='camera'
    const density=Math.min(moving?1:2,Math.sqrt((moving?470000:1950000)/(w*h)))
    if(source!==triangles){
      mesh=geometry(triangles)
      source=triangles
      cache=null
    }
    const key=[w,h,dpr,density,t.light,...pose,zoomLevel].join()
    if(key!==cache){
      const pw=Math.round(w*dpr),ph=Math.round(h*dpr)
      if(back.width!==pw||canvas.width!==pw)canvas.width=back.width=pw
      if(back.height!==ph||canvas.height!==ph)canvas.height=back.height=ph
      const bg=back.getContext('2d')
      bg.setTransform(dpr,0,0,dpr,0,0)
      ctx.setTransform(dpr,0,0,dpr,0,0)
      view=project(mesh,basis(...pose),w,h,zoomLevel)
      metres=backdrop(bg,view,mesh,t)
      buf=render(mesh,view,density,buf,t.light)
      cache=key
    }
    point=sensorPoint(view,state.angle,state.elevation)
    ctx.drawImage(back,0,0,w,h)
    beam(ctx,view,state,t,time,...point)
    lightReturns(buf,state.heat?response?.weights:null)
    ctx.drawImage(buf.canvas,0,0,w,h)
    sensor(ctx,...point,t,gesture?.kind==='sensor')
    labels(ctx,view,mesh,state,t,metres)
  }

  function zoom(factor){
    zoomLevel=clamp(zoomLevel*factor,.45,3.25)
    onChange()
  }
  function setPose(name){
    pose=poses[name]||poses.iso
    zoomLevel=1
    onChange()
  }
  function position(e){
    const {left,top}=canvas.getBoundingClientRect()
    return [e.clientX-left,e.clientY-top]
  }
  function atSensor(x,y){
    return Math.hypot(x-point[0],y-point[1])<22
  }
  function rotate(a,e){
    pose=[wrap(a),clamp(e,-90,90)]
    onChange()
  }
  canvas.style.touchAction='none'
  canvas.style.cursor='grab'
  canvas.addEventListener('pointerdown',e=>{
    if(!point||gesture||e.button>0)return
    const [x,y]=position(e)
    const kind=atSensor(x,y)?'sensor':'camera'
    gesture={id:e.pointerId,x,y,kind,pose,point}
    canvas.setPointerCapture(e.pointerId)
    canvas.style.cursor='grabbing'
  })
  canvas.addEventListener('pointermove',e=>{
    if(!point)return
    const [x,y]=position(e),g=gesture
    if(!g){
      canvas.style.cursor=atSensor(x,y)?'move':'grab'
      return
    }
    if(g.id!==e.pointerId)return
    const dx=x-g.x,dy=y-g.y
    if(g.kind==='camera'){
      const r=view.compact?.54:.35
      rotate(g.pose[0]+dx*r,g.pose[1]+dy*r)
    }else{
      const [a,b]=pick(view,state,g.point[0]+dx,g.point[1]+dy)
      if(a===state.angle&&b===state.elevation)return
      if(!g.edited)onBeforeEdit?.()
      g.edited=true
      state.angle=a
      state.elevation=b
      onChange()
    }
  })
  const release=e=>{
    if(gesture?.id!==e.pointerId)return
    gesture=null
    canvas.style.cursor='grab'
    onChange()
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,release)
  canvas.addEventListener('wheel',e=>{
    e.preventDefault()
    zoom(Math.exp(-.0018*e.deltaY))
  },{passive:false})
  canvas.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return
    if(['+','=','-','0'].includes(e.key)){
      e.preventDefault()
      if(e.key==='0')setPose('iso')
      else zoom(e.key==='-'?1/1.2:1.2)
      return
    }
    const step=e.shiftKey?15:5
    const arrows={ArrowUp:[0,step],ArrowDown:[0,-step],ArrowLeft:[-step,0],ArrowRight:[step,0]}
    const dir=arrows[e.key]
    if(!dir)return
    e.preventDefault()
    rotate(pose[0]+dir[0],pose[1]+dir[1])
  })
  return {draw,zoom,setPose,reset:()=>setPose('iso')}
}

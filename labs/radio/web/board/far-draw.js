// Orthographic radiation surface in the board frame. Azimuth runs clockwise
// from +y; positive elevation is above the board. Radius is linear in dB.
const rad = Math.PI/180, tau = Math.PI*2
const clamp = (x,lo,hi) => Math.min(hi, Math.max(lo,x))
const views = new WeakMap()
const ramp = [
  [0,36,42,135], [.31,35,89,214], [.49,14,161,242], [.65,12,215,207],
  [.78,92,234,166], [.88,245,230,102], [.955,255,146,58], [1,255,82,49]
]
const colours = Array.from({length:1025},(_,i)=>{
  const x=i/1024
  let j=1
  while(x>ramp[j][0])j++
  const a=ramp[j-1], b=ramp[j], f=(x-a[0])/(b[0]-a[0])
  return [1,2,3].map(k=>a[k]+f*(b[k]-a[k]))
})

function buffer(canvas,w,h,n,dragging) {
  // Supersample the silhouettes on ordinary displays. Cap the work on
  // large external screens and keep both the image and depth map for reuse.
  const density=dragging ? Math.min(.9,Math.sqrt(420000/(w*h)))
    : Math.min(1.5,Math.sqrt(1100000/(w*h)))
  const width=Math.round(w*density),height=Math.round(h*density)
  let cache=views.get(canvas)
  if(!cache){cache={};views.set(canvas,cache)}
  const slot=dragging?'preview':'full'
  let b=cache[slot]
  if(!b||b.width!==width||b.height!==height){
    const layer=document.createElement('canvas')
    layer.width=width;layer.height=height
    const ctx=layer.getContext('2d')
    b={layer,width,height,density,ctx,image:ctx.createImageData(width,height),
      depth:new Float32Array(width*height)}
    cache[slot]=b
  }
  if(b.xyz?.length!==3*n){
    b.xyz=new Float32Array(3*n)
    b.vertices=new Float32Array(8*n)
  }
  cache.current=b
  return b
}

// Invert the board camera using the closest visible triangle. x and y are
// CSS pixels relative to the top left of the canvas, before DPR scaling.
export function pickPattern(canvas,x,y) {
  const view=views.get(canvas)?.current
  if(!view)return null
  const {w,h,cx,cy,r,c,s,a,k,depth,width,height}=view
  if(x<0||x>=w||y<0||y>=h)return null
  const z=depth[Math.floor(y*height/h)*width+Math.floor(x*width/w)]
  if(!(z>=-1.001))return null
  const u=(x-cx)/r,v=(cy-y)/r
  const f=a*v-k*z, X=c*u+s*f, Y=c*f-s*u, Z=k*v+a*z
  return {az:(Math.atan2(X,Y)/rad+360)%360,el:Math.atan2(Z,Math.hypot(X,Y))/rad}
}

// Rasterise colour, graticule and angular cut in one depth-tested pass.
// Screen-space angular gradients give wire widths independent of zoom.
function triangle(b,i,j,l) {
  const {vertices:p,width,height,density,depth,image,cut,angle}=b
  const x=p[i],y=p[i+1],dx=p[j]-x,dy=p[j+1]-y,ex=p[l]-x,ey=p[l+1]-y
  const det=dx*ey-dy*ex
  // With clockwise azimuth and downward canvas y, front faces have positive area.
  if(det<1e-6)return
  const left=Math.max(0,Math.ceil(x+Math.min(0,dx,ex)))
  const right=Math.min(width-1,Math.floor(x+Math.max(0,dx,ex)))
  const top=Math.max(0,Math.ceil(y+Math.min(0,dy,ey)))
  const bottom=Math.min(height-1,Math.floor(y+Math.max(0,dy,ey)))
  if(left>right||top>bottom)return
  const ax=ey/det,ay=-ex/det,bx=-dy/det,by=dx/det
  const u=p[i+6],v=p[i+7],du=p[j+6]-u,eu=p[l+6]-u,dv=p[j+7]-v,ev=p[l+7]-v
  const U=1/(Math.hypot(ax*du+bx*eu,ay*du+by*eu)*density+1e-8)
  const V=1/(Math.hypot(ax*dv+bx*ev,ay*dv+by*ev)*density+1e-8)
  const fadeU=.36*Math.min(1,U*2),fadeV=.36*Math.min(1,V*2)
  const cutFade=Math.min(1,(cut==='el'?U:V)*5)
  const bytes=image.data
  for(let row=top;row<=bottom;row++){
    let f=ax*(left-x)+ay*(row-y),g=bx*(left-x)+by*(row-y)
    let index=row*width+left
    for(let col=left;col<=right;col++,index++,f+=ax,g+=bx){
      if(f<-.00001||g<-.00001||f+g>1.00001)continue
      const h=1-f-g,z=h*p[i+2]+f*p[j+2]+g*p[l+2]
      if(z<=depth[index])continue
      depth[index]=z
      const az=u+du*f+eu*g,el=v+dv*f+ev*g
      const ma=Math.abs(az-15*Math.round(az/15))*U
      const me=Math.abs(el-15*Math.round(el/15))*V
      let shade=1-Math.max(0,(1-1.4*ma)*fadeU,(1-1.4*me)*fadeV)
      // A vertical great circle contains both opposing azimuths.
      const da=az-angle
      const d=cut==='el'?Math.abs(da-180*Math.round(da/180))*U:Math.abs(el-angle)*V
      const stripe=cut?clamp(1.35-d,0,1)*cutFade:0
      if(cut&&d<2.4)shade*=.57+.43*clamp(d-1.4,0,1)
      const offset=4*index
      for(let channel=3;channel<6;channel++){
        const colour=h*p[i+channel]+f*p[j+channel]+g*p[l+channel]
        bytes[offset+channel-3]=colour*shade*(1-stripe)+252*stripe
      }
      bytes[offset+3]=255
    }
  }
}

function surface(b,{power,nAz,nEl}){
  const {xyz,vertices:v,r,cx,cy,c,s,a,k,w,h,width,height}=b
  const row=nAz+1
  b.image.data.fill(0)
  b.depth.fill(-2)
  // Duplicate the 0° seam so interpolation never crosses a 360° jump.
  for(let e=0;e<nEl;e++){
    const el=Math.PI*(e/(nEl-1)-.5),cos=Math.cos(el)
    for(let j=0;j<=nAz;j++){
      const az=tau*j/nAz, p=power[e*nAz+j%nAz]
      const radius=p>.001?Math.min(1,1+Math.log10(p)/3):0
      const i=e*row+j
      xyz[3*i]=radius*Math.sin(az)*cos
      xyz[3*i+1]=radius*Math.cos(az)*cos
      xyz[3*i+2]=radius*Math.sin(el)
      v[8*i+3]=radius
    }
  }
  for(let e=0;e<nEl;e++)for(let j=0;j<=nAz;j++){
    const q=e*row+j,i=3*q,t=8*q
    const x=xyz[i],y=xyz[i+1],z=xyz[i+2],f=x*s+y*c
    v[t]=(cx+r*(x*c-y*s))*width/w-.5
    v[t+1]=(cy-r*(a*f+k*z))*height/h-.5
    v[t+2]=a*z-k*f
    // Central differences, with the cap normal at each pole.
    const left=j?i-3:i+3*(nAz-1),right=j<nAz?i+3:i-3*(nAz-1)
    const low=e?i-3*row:i,high=e<nEl-1?i+3*row:i
    const dx=xyz[right]-xyz[left],dy=xyz[right+1]-xyz[left+1],dz=xyz[right+2]-xyz[left+2]
    const ex=xyz[high]-xyz[low],ey=xyz[high+1]-xyz[low+1],ez=xyz[high+2]-xyz[low+2]
    let X=ey*dz-ez*dy,Y=ez*dx-ex*dz,Z=ex*dy-ey*dx
    if(e===0||e===nEl-1){X=Y=0;Z=e?1:-1}
    const inv=1/(Math.hypot(X,Y,Z)||1)
    const rightward=(X*c-Y*s)*inv,up=((X*s+Y*c)*a+k*Z)*inv,front=(a*Z-k*(X*s+Y*c))*inv
    const lit=Math.max(0,-.47*rightward+.68*up+.56*front)
    const rim=(1-Math.abs(front))**3
    const shine=37*Math.max(0,-.3*rightward+.43*up+.85*front)**22
    const light=.62+.43*lit+.08*rim
    const colour=colours[Math.round(v[t+3]*1024)]
    for(let n=0;n<3;n++)v[t+3+n]=colour[n]*light+shine+rim*(12+10*n)
    v[t+6]=360*j/nAz;v[t+7]=180*e/(nEl-1)-90
    if(e&&j){
      const prev=t-8*row
      triangle(b,prev-8,prev,t)
      triangle(b,prev-8,t,t-8)
    }
  }
  b.ctx.putImageData(b.image,0,0)
}

// Interpolate the selected position on the same triangles as the display.
function sample(b,{nAz,nEl},az,el){
  const u=az*nAz/360,v=(el+90)*(nEl-1)/180
  const i=Math.floor(u),j=Math.min(nEl-2,Math.floor(v)),row=nAz+1
  const x=u-i,y=v-j,p=b.vertices,t=(j*row+i)*8
  const side=t+(x>y?1:row)*8,opposite=t+(row+1)*8
  const mix=k=>(1-Math.max(x,y))*p[t+k]+Math.abs(x-y)*p[side+k]+Math.min(x,y)*p[opposite+k]
  return [(mix(0)+.5)*b.w/b.width,(mix(1)+.5)*b.h/b.height,mix(2)]
}

function line(g,p,q,style,width=1) {
  g.beginPath();g.moveTo(...p);g.lineTo(...q)
  g.lineWidth=width;g.strokeStyle=style;g.stroke()
}

function backdrop(g,b,project,az,el){
  const {w,h,cx,cy,r,cut}=b
  const bg=g.createRadialGradient(cx,cy,0,cx,cy,Math.max(w,h)*.65)
  bg.addColorStop(0,'#16354b');bg.addColorStop(.63,'#0b2031');bg.addColorStop(1,'#060f1b')
  g.fillStyle=bg;g.fillRect(0,0,w,h)
  const fade=g.createRadialGradient(cx,cy,0,cx,cy,Math.max(w,h)*.61)
  fade.addColorStop(0,'#89cbef33');fade.addColorStop(1,'#89cbef00')
  g.strokeStyle=fade;g.lineWidth=.8
  g.beginPath()
  for(let i=-40;i<=40;i++){
    const d=i/5
    g.moveTo(...project(-10,d,0));g.lineTo(...project(10,d,0))
    g.moveTo(...project(d,-10,0));g.lineTo(...project(d,10,0))
  }
  g.stroke()
  function ring(point,colour,fill){
    g.beginPath()
    for(let n=0;n<=144;n++)g.lineTo(...project(...point(n*tau/144)))
    g.closePath()
    if(fill){g.fillStyle=fill;g.fill()}
    g.lineWidth=1;g.strokeStyle=colour;g.stroke()
  }
  const horizontal=(theta,radius=1)=>[radius*Math.sin(theta),radius*Math.cos(theta),0]
  ring(horizontal,'#acd6ea80','#10233747')
  for(let i=0;i<72;i++){
    const theta=i*tau/72
    line(g,project(...horizontal(theta)),project(...horizontal(theta,i%6?1.016:1.04)),
      i%6?'#aad7ef73':'#badbeeaa')
  }
  g.setLineDash([3,4])
  if(cut==='az')ring(t=>[...horizontal(t,Math.cos(el)).slice(0,2),Math.sin(el)],'#dbf8ffc7')
  if(cut==='el')ring(t=>[Math.sin(az)*Math.cos(t),Math.cos(az)*Math.cos(t),Math.sin(t)],
    '#dbf8ffc7','#b0edff0a')
  g.setLineDash([])
}

function axes(g,b,project){
  const {w,h,r,cx,cy}=b
  const labels=[]
  for(const [i,col] of ['#ffa980','#91f3ce','#9fcfff'].entries()){
    const axis=[0,0,0];axis[i]=1
    const [x,y]=project(...axis),mag=Math.hypot(x-cx,y-cy)
    if(mag<r*.17)continue
    const dx=(x-cx)/mag,dy=(y-cy)/mag
    const limit=Math.min((Math.min(cx,w-cx)-20)/Math.abs(dx),((dy>0?h-cy-63:cy-34))/Math.abs(dy))
    const len=Math.min(limit,1.06*r+12)
    if(len<30)continue
    const pos=(n,offset=0)=>[cx+dx*n-dy*offset,cy+dy*n+dx*offset]
    g.setLineDash([4,5])
    line(g,pos(-len+13),pos(0),col+'72')
    g.setLineDash([])
    line(g,pos(0),pos(len-15),col+'aa',1.1)
    for(const side of [-1,1])line(g,pos(len-15),pos(len-21,side*3),col,1.4)
    const p=pos(len)
    // Two axes can project to the same ray in a side view.
    const overlap=labels.find(([q])=>Math.abs(q[0]-p[0])<22&&Math.abs(q[1]-p[1])<15)
    if(overlap){
      const sign=overlap[0][0]<=p[0]?1:-1
      overlap[0][0]-=11*sign;p[0]+=11*sign
    }
    labels.push([p,col,'+'+'xyz'[i]])
  }
  return labels
}

function legend(g,b) {
  const {h,w,cy}=b
  const length=Math.min(h*.4,182),x=w<520?12:24,y=cy-length/2
  const fill=g.createLinearGradient(0,y+length,0,y)
  for(const [u,...rgb] of ramp)fill.addColorStop(u,'rgb('+rgb+')')
  g.fillStyle=fill;g.fillRect(x,y,7,length)
  g.fillStyle='#c6dfef';g.textAlign='left'
  g.fillText('dB',x-1,y-15)
  for(let i=0;i<=6;i++){
    const py=y+i*length/6
    line(g,[x+7,py],[x+(i%2?10:13),py],'#bcdcf0')
    if(!(i%2))g.fillText(i?'−'+5*i:'0',x+17,py)
  }
}

export function drawPattern(canvas,pattern,camera,selection={}) {
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const dpr=Math.min(2,globalThis.devicePixelRatio||1)
  if(canvas.width!==Math.round(w*dpr))canvas.width=Math.round(w*dpr)
  if(canvas.height!==Math.round(h*dpr))canvas.height=Math.round(h*dpr)
  const g=canvas.getContext('2d')
  g.save()
  g.setTransform(canvas.width/w,0,0,canvas.height/h,0,0)
  const {yaw,pitch,zoom}=camera
  const az=((selection.az??0)%360+360)%360,el=clamp(selection.el??0,-90,90)
  const b=buffer(canvas,w,h,(pattern.nAz+1)*pattern.nEl,camera.dragging)
  const cx=w/2+(w<520?20:12),cy=h/2-7
  const r=Math.max(1,Math.min((w-96)*.48,(h-91)*.535))*zoom
  const c=Math.cos(yaw),s=Math.sin(yaw),a=Math.sin(pitch),k=Math.cos(pitch)
  Object.assign(b,{w,h,r,cx,cy,c,s,a,k,cut:selection.cut,angle:selection.cut==='el'?az:el})
  const project=(x,y,z)=>[cx+r*(x*c-y*s),cy-r*((x*s+y*c)*a+z*k)]
  backdrop(g,b,project,az*rad,el*rad)
  const labels=axes(g,b,project)
  // Selection changes along the same cut only move the marker. The
  // numerical solver returns a new power array for each completed run.
  const key=[w,h,yaw,pitch,zoom,b.cut,b.angle,pattern.nAz,pattern.nEl].join('/')
  if(b.power!==pattern.power||b.key!==key){
    surface(b,pattern)
    b.power=pattern.power;b.key=key
  }
  g.drawImage(b.layer,0,0,w,h)
  g.textBaseline='middle';g.textAlign='center'
  g.font='600 12px ui-monospace, monospace'
  g.lineWidth=3;g.strokeStyle='#061522'
  for(const [p,colour,label] of labels){
    g.fillStyle=colour;g.strokeText(label,...p);g.fillText(label,...p)
  }
  g.font=(w<520?11:12)+'px ui-monospace, monospace'
  legend(g,b)
  if(selection.az!=null&&selection.el!=null){
    const [x,y,z]=sample(b,pattern,az,el)
    const depth=b.depth[Math.floor(y*b.height/h)*b.width+Math.floor(x*b.width/w)]
    const behind=z<depth-.035
    g.beginPath();g.arc(x,y,6.2,0,tau)
    g.strokeStyle='#122436';g.lineWidth=4;g.stroke()
    if(behind)g.setLineDash([3,2])
    g.strokeStyle='#ffffff';g.lineWidth=1.8;g.stroke()
    g.setLineDash([])
    g.beginPath();g.arc(x,y,3.5,0,tau)
    g.fillStyle='#ffb451';g.fill()
  }
  g.restore()
}

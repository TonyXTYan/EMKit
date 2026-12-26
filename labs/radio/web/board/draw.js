import {nx,ny,nz,inset,width,height,bottom,feedPoint,dt} from './fdtd.js'

const tau=2*Math.PI
const rgb=(r,g,b,a)=>'rgba('+[r,g,b,a].join(',')+')'
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
function context(canvas){
  const ratio=Math.min(2,devicePixelRatio||1)
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)
  }
  const g=canvas.getContext('2d')
  g.setTransform(ratio,0,0,ratio,0,0)
  return {g,w,h}
}
function line(g,p,q,colour,width=1){
  g.beginPath();g.moveTo(...p);g.lineTo(...q);g.lineWidth=width;g.strokeStyle=colour;g.stroke()
}
function path(g,points,fill,stroke){
  g.beginPath()
  for(const p of points)g.lineTo(...p)
  if(fill){g.closePath();g.fillStyle=fill;g.fill()}
  if(stroke){g.strokeStyle=stroke;g.lineWidth=1;g.stroke()}
}
function label(g,x,y,text,colour,align='center'){
  g.fillStyle=colour;g.textAlign=align;g.font='12px ui-monospace,monospace';g.fillText(text,x,y)
}
function plane(g,origin,u,v){
  g.transform(u[0]-origin[0],u[1]-origin[1],v[0]-origin[0],v[1]-origin[1],...origin)
}

// An edge belongs to the neighbouring pair of pixels. Trace only exterior
// edges so adjacent brush strokes form a continuous sheet of copper.
function copper(b) {
  const metal=b.metal, outline=new Path2D(), foil=new Path2D()
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const p=y*width+x
    if(!metal[p])continue
    const i=x+inset,j=y+inset
    foil.rect(i,j,1,1)
    if(!x||!metal[p-1]){outline.moveTo(i,j);outline.lineTo(i,j+1)}
    if(x===width-1||!metal[p+1]){outline.moveTo(i+1,j);outline.lineTo(i+1,j+1)}
    if(!y||!metal[p-width]){outline.moveTo(i,j);outline.lineTo(i+1,j)}
    if(y===height-1||!metal[p+width]){outline.moveTo(i,j+1);outline.lineTo(i+1,j+1)}
  }
  return {foil,outline}
}

function surface(h){
  const c=document.createElement('canvas')
  c.width=nx;c.height=h
  const g=c.getContext('2d')
  const img=g.createImageData(nx,h)
  return (values,limit)=>{
    const data=img.data
    for(let i=0;i<values.length;i++){
      const u=values[i], f=Math.min(1,Math.abs(u)/limit)
      const l=Math.sqrt(f), t=f*f
      const j=4*i
      data[j]=u>0?8+115*t:211+44*l
      data[j+1]=u>0?102+149*l:49+134*t
      data[j+2]=u>0?222+32*t:76+28*t
      data[j+3]=Math.round(226*l)
    }
    g.putImageData(img,0,0)
    return c
  }
}

export function createDisplay(canvas){
  const horizontal=surface(ny),vertical=surface(nz)
  let layout,key,transform
  const camera={yaw:-.46,pitch:.76,zoom:1}
  function draw(b,state,data){
    const {g,w,h}=context(canvas)
    if(!w||!h)return
    const {view,limit,cursor}=state
    const show=state.show&&!state.editing
    const orbit=view==='orbit',section=view==='section',plan=view==='plan'
    const yaw=orbit?camera.yaw:0, pitch=orbit?camera.pitch:section?0:Math.PI/2
    const c=Math.cos(yaw),s=Math.sin(yaw),a=Math.sin(pitch),k=Math.cos(pitch)
    const top=bottom+b.layers
    const layer=b.volume?b.level+.5:0
    const spanX=(width+8)*Math.abs(c)+(height+8)*Math.abs(s)
    const spanY=((height+6)*Math.abs(c)+(width+6)*Math.abs(s))*a+(section?nz:13)*k
    const scale=Math.min((w-36)/(section?nx:spanX),(h-90)/spanY)*camera.zoom
    function project(i,j,z=0) {
      const x=i-nx/2,y=j-ny/2
      return [w/2+scale*(x*c-y*s),h/2-7-scale*((x*s+y*c)*a+z*k)]
    }
    transform={w,h,scale}
    const bg=g.createRadialGradient(w/2,h*.47,1,w/2,h*.5,Math.max(w,h)*.65)
    bg.addColorStop(0,'#12324a');bg.addColorStop(.59,'#0c2031');bg.addColorStop(1,'#060f1b')
    g.fillStyle=bg;g.fillRect(0,0,w,h)
    const ref=(x,y)=>section?project(x,0,y-top):project(x,y,-b.layers-.3)
    for(let z=-120;z<=192;z+=4) {
      line(g,ref(z,-160),ref(z,192),z%20?'#7abfde13':'#7abfde22')
      line(g,ref(-160,z),ref(192,z),z%20?'#7abfde13':'#7abfde22')
    }
    const pin=feedPoint(b),[px,py]=b.probe
    const hash=b.metal
    if(hash!==key||state.editing){key=hash;layout=copper(b)}
    const start=inset,endX=inset+width,endY=inset+height
    const corners=[[start,start],[endX,start],[endX,endY],[start,endY]]
    const outline=z=>corners.map(([x,y])=>project(x,y,z))
    function onPlane(z,paint){
      g.save()
      plane(g,project(0,0,z),project(1,0,z),project(0,1,z))
      paint()
      g.restore()
    }
    if(!section){
      if(orbit){
        g.save();g.shadowColor='#020912';g.shadowBlur=27;g.shadowOffsetY=15
        path(g,outline(-b.layers),'#071726');g.restore()
        for(let i=b.layers*4;i>=1;i--){
          path(g,outline(-i/4),i===b.layers*4&&b.ground?'#e8a45c':i%4?'#19544f':'#388c79')
        }
        if(b.ground)path(g,outline(-b.layers),null,'#ecac6c')
      }
      onPlane(0,()=>{
        const mask=g.createLinearGradient(start,start,endX,endY)
        mask.addColorStop(0,'#093b38');mask.addColorStop(.54,'#0c5a4a');mask.addColorStop(1,'#11433f')
        g.fillStyle=mask;g.fillRect(start,start,width,height)
        g.lineWidth=.13;g.strokeStyle='#63bca5';g.strokeRect(start,start,width,height)
        g.lineWidth=.065;g.strokeStyle='#68bfa6';g.strokeRect(start+.6,start+.6,width-1.2,height-1.2)
        if(plan){
          for(let i=0;i<=width;i++)line(g,[start+i,start],[start+i,endY],i%5?'#b5ffee22':'#c4ffeb58',.06)
          for(let i=0;i<=height;i++)line(g,[start,start+i],[endX,start+i],i%5?'#b5ffee22':'#c4ffeb58',.06)
        }
        const gold=g.createLinearGradient(start,0,endX,0)
        gold.addColorStop(0,'#d18d47');gold.addColorStop(.24,'#ffdb80')
        gold.addColorStop(.5,'#e6a451');gold.addColorStop(.75,'#ffda81');gold.addColorStop(1,'#df9546')
        g.fillStyle=gold;g.fill(layout.foil)
        g.strokeStyle='#8f5325';g.lineWidth=.35;g.stroke(layout.outline)
        g.strokeStyle='#ffdc8e';g.lineWidth=.14;g.stroke(layout.outline)
      })
      if(orbit){
        line(g,project(...pin,-b.layers),project(...pin),'#ffd598',3)
      }
      if(show&&data?.xy){
        onPlane(layer,()=>{
          g.globalAlpha=plan ? .54 : .77
          g.drawImage(horizontal(data.xy,limit),-.5,-.5)
        })
      }
      if(plan&&cursor){
        onPlane(0,()=>{
          const r=state.tool==='copper'||state.tool==='erase'?state.brush:0
          g.lineWidth=1.5/scale;g.strokeStyle='#fff'
          g.strokeRect(cursor[0]-r,cursor[1]-r,1+2*r,1+2*r)
        })
      }
    }
    if(section&&py>=start&&py<=endY){
      line(g,project(start,py,-b.layers/2),project(endX,py,-b.layers/2),'#107a68',b.layers*scale)
      if(b.ground)line(g,project(start,py,-b.layers),project(endX,py,-b.layers),'#ffbc70',3)
      for(let x=0;x<width;x++)if(b.metal[(py-start)*width+x]||b.metal[(py-start-1)*width+x]){
        line(g,project(x+start,py),project(x+start+1,py),'#ffc573',4)
      }
      if(py===pin[1])line(g,project(...pin,-b.layers),project(...pin),'#ffe1a7',4)
    }
    if((section||orbit)&&show&&data?.xz?.length){
      // Clip the perspective cut to the space above the foil. The orthogonal
      // section includes air, dielectric and the space below the ground.
      const first=section?0:top
      const curtain=vertical(data.xz,limit)
      g.save()
      plane(g,project(0,py,-top),project(1,py,-top),project(0,py,1-top))
      g.fillStyle='#84c5fa0c';g.fillRect(0,first,nx,nz-first)
      g.globalAlpha=section?1:.74
      g.drawImage(curtain,0,first,nx,nz-first,-.5,first,nx,nz-first)
      g.restore()
      g.setLineDash([4,5])
      line(g,project(0,py,layer),project(nx,py,layer),'#a6d2f383')
      g.setLineDash([])
    }
    function marker(pos,colour,name,side){
      const [x,y]=pos
      g.fillStyle='#0d1924';g.strokeStyle=colour;g.lineWidth=2
      g.beginPath();g.arc(x,y,6,0,tau);g.fill();g.stroke()
      g.fillStyle=colour;g.beginPath();g.arc(x,y,2,0,tau);g.fill()
      if(x<72)side=1
      if(x>w-72)side=-1
      const X=x+side*18,Y=y<70?y+26:y-26
      line(g,[x+side*5,y+Math.sign(Y-y)*5],[X,Y],colour)
      const length=name.length*7.6+12
      g.fillStyle='#041321e0';g.fillRect(X+(side>0?0:-length),Y-10,length,20)
      label(g,X+side*6,Y+4,name,colour,side>0?'left':'right')
    }
    if(!section||py===pin[1])marker(project(...pin),'#ffc36e','FEED',-1)
    if(orbit)line(g,project(px,py,0),project(px,py,layer),'#74d3ff')
    marker(project(px,py,layer),'#80dfff','PROBE',1)
    const bar=scale>13?5:10
    line(g,[18,h-74],[18+bar*scale,h-74],'#d4e6ed')
    for(const x of [18,18+bar*scale])line(g,[x,h-78],[x,h-70],'#d4e6ed')
    label(g,18,h-82,bar*2+' mm','#d4e6ed','left')
    if(w>480){
      const p=project(0,0),o=[w-68,h-93]
      for(const [i,j,z,col,t] of [[1,0,0,'#ff9c78','x'],[0,1,0,'#8ff5c0','y'],[0,0,1,'#66caff','z']]){
        const q=project(i,j,z),u=(q[0]-p[0])/scale,v=(q[1]-p[1])/scale
        if(Math.hypot(u,v)<.25)continue
        line(g,o,[o[0]+u*28,o[1]+v*28],col,2)
        label(g,o[0]+u*41,o[1]+v*41+4,t,col)
      }
    }
  }
  return {draw,camera,
    point(x,y){
      const {scale,w,h}=transform
      return [Math.floor((x-w/2)/scale+nx/2),Math.floor((h/2-7-y)/scale+ny/2)]
    },
    reset(){camera.zoom=1;camera.yaw=-.46;camera.pitch=.76},
    invalidate(){key=null}
  }
}

export function drawScope(canvas,history,steps){
  const {g,w,h}=context(canvas)
  if(!w||!h)return
  const css=getComputedStyle(document.documentElement)
  const colour=k=>css.getPropertyValue('--'+k)
  const left=10,right=w-10,mid=(h-16)/2
  g.clearRect(0,0,w,h)
  const count=history.length/2, n=Math.max(count,240)
  for(let i=0;i<=4;i++){
    const x=left+i*(right-left)/4
    line(g,[x,4],[x,h-21],colour('line'))
    const q=Math.max(0,steps-count+1)+Math.round((n-1)*i/4)
    const t=(q*dt*1e9).toFixed(2)
    label(g,x,h-4,t+(i===4?' ns':''),colour('soft'),i===0?'left':i===4?'right':'center')
  }
  for(const y of [4,mid,h-21])line(g,[left,y],[right,y],colour(y===mid?'edge':'line'))
  for(let j=0;j<2;j++){
    let max=j?1e-5:1
    for(let i=j;i<history.length;i+=2)max=Math.max(max,Math.abs(history[i]))
    const points=[]
    for(let i=0;i<count;i++)points.push([left+i*(right-left)/(n-1),mid-history[i*2+j]/max*(mid-6)])
    path(g,points,null,colour(j?'probe':'drive'))
  }
}

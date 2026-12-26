import {power} from './antenna.js'
import {echoProfile} from './radar.js'
import {themes,PAGE_FONTS} from './kit/style.js'
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const db=x=>10*Math.log10(x)
const minus=x=>String(x).replace('-','−')

export function makeTrace(canvas,selectTarget,steer) {
  const g=canvas.getContext('2d')
  let cursor=null, radar, state, left=46, right, width
  const abscissa=t=> radar ? t*1000 : t*360-180
  let response, peak, theme=themes.dark
  const valueAt=t=>clamp(t,0,1)*(right-left)+left
  function plot(r,s,az,style=theme) {
    radar=r; state=s; peak=az; theme=style
    const signal=theme.soft===theme.strong ? theme.ink : theme.matter[2]
    const selected=theme.apart[1]
    response=radar?echoProfile(state):x=>power(state,x)
    const {width:w,height:h}=canvas.getBoundingClientRect()
    if(!w||!h)return
    const ratio=Math.min(devicePixelRatio,2)
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
      canvas.width=w*ratio;canvas.height=h*ratio
    }
    g.setTransform(ratio,0,0,ratio,0,0)
    g.fillStyle=theme.paper
    g.fillRect(0,0,w,h)
    const top=13, bottom=h-28
    left=w>500?46:36;right=w-(w>500?30:26);width=right-left
    const low=radar?-40:-30, high=radar?11:0
    const y=d=>bottom-(bottom-top)*clamp((d-low)/(high-low),0,1)
    function line(x1,y1,x2,y2,color){
      g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2)
      g.strokeStyle=color;g.lineWidth=1;g.stroke()
    }
    g.font='12px '+PAGE_FONTS.mono;g.textAlign='right';g.textBaseline='middle';g.fillStyle=theme.soft
    for(let d=low;d<=high;d+=10){
      line(left,y(d),right,y(d),theme.line)
      g.fillText(minus(d),left-10,y(d))
    }
    const nx=radar?(w>500?10:4):(w>740?12:w>375?6:4)
    g.textAlign='center'
    for(let i=0;i<=nx;i++){
      const x=valueAt(i/nx)
      line(x,top,x,bottom,theme.line)
      g.fillText(minus(Math.round(abscissa(i/nx)))+(radar?' m':'°'),x,bottom+17)
    }
    const grad=g.createLinearGradient(0,top,0,bottom)
    grad.addColorStop(0,signal+'40')
    grad.addColorStop(1,signal+'05')
    const steps=Math.max(radar?2200:1080,Math.floor(width*2))
    const path=new Path2D()
    // Include the grid boundaries even where a null falls below the plot.
    for(let i=0;i<=steps;i++){
      const x=valueAt(i/steps), Y=y(db(response(abscissa(i/steps))))
      if(i)path.lineTo(x,Y);else path.moveTo(x,Y)
    }
    g.save();g.beginPath();g.rect(left-1,top-2,width+2,bottom-top+2);g.clip()
    g.strokeStyle=signal;g.lineWidth=2;g.lineJoin='round';g.stroke(path)
    path.lineTo(right,bottom);path.lineTo(left,bottom);path.closePath();g.fillStyle=grad;g.fill(path)
    g.restore()
    if(radar?state.targets.length:state.type==='array'||peak!=null){
      const u=radar?state.targets[state.selected].range:(peak??state.steering)
      const X=valueAt(radar?u/1000:(u+180)/360),Y=y(db(response(u)))
      g.setLineDash([4,4]);line(X,top,X,bottom,selected);g.setLineDash([])
      g.beginPath();g.arc(X,Y,4.4,0,Math.PI*2);g.fillStyle=selected;g.fill()
      g.strokeStyle=theme.paper;g.lineWidth=1.4;g.stroke()
    }
    if(cursor!=null){
      const X=valueAt(cursor),u=abscissa(cursor),d=db(response(u))
      line(X,top,X,bottom,theme.soft)
      const level=d < -120 ? '< −120' : minus(d.toFixed(1))
      const txt=minus(u.toFixed(1))+(radar?' m':'°')+'   '+level+' dB'
      const tw=g.measureText(txt).width+20
      const x=clamp(X-tw/2,left,right-tw),Y=y(d)
      const ty=Y>top+46?top:bottom-30
      g.fillStyle=theme.ink;g.beginPath();g.roundRect(x,ty,tw,28,6);g.fill()
      g.fillStyle=theme.paper;g.fillText(txt,x+tw/2,ty+14)
      g.fillStyle=theme.ink
      g.beginPath();g.arc(X,Y,3.2,0,Math.PI*2);g.fill()
      g.strokeStyle=theme.paper;g.lineWidth=1.4;g.stroke()
    }
  }
  function hover(e){cursor=clamp((e.offsetX-left)/width,0,1);plot(radar,state,peak)}
  function clear(){cursor=null;plot(radar,state,peak)}
  canvas.addEventListener('pointermove',hover)
  canvas.addEventListener('pointerdown',e=>{
    hover(e)
    if(radar&&state.targets.length){
      const distances=state.targets.map(t=>Math.abs(t.range-abscissa(cursor)))
      selectTarget(distances.indexOf(Math.min(...distances)))
    } else if(!radar&&state.type==='custom'&&state.sources.length)steer(Math.round(abscissa(cursor)))
  })
  canvas.addEventListener('pointerleave', clear)
  canvas.addEventListener('blur', clear)
  canvas.addEventListener('keydown',e=>{
    if(e.key==='Escape')clear()
    if(e.key==='Enter'&&!radar&&state.type==='custom'&&cursor!=null)steer(Math.round(abscissa(cursor)))
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return
    e.preventDefault()
    cursor=clamp((cursor??.5)+(e.key==='ArrowLeft'?-1:1)/(radar?1000:360),0,1)
    plot(radar,state,peak)
  })
  return plot
}

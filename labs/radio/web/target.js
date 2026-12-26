import {angularChart} from './angular.js'
import {makeShape,shapeNames} from './shape.js'
import {prepareResponse} from './response.js'
import {row} from './controls.js'
import {letters,clamp} from './scenes.js'
import {SANS} from './kit/style.js'
import {download} from './extras.js'

const rad=Math.PI/180
const wrap=a=>((a%360)+360)%360
const res=s=>299.792458/(2*s.bandwidth)
const presets=Object.keys(shapeNames).filter(k=>k!=='empty').map(k=>[k,makeShape(k)])
function thumbnail([name,{points,closed}]){
  const w=Math.max(...points.map(p=>Math.abs(p[0]))),h=Math.max(.1,...points.map(p=>Math.abs(p[1])))
  const scale=Math.min(28/w,14/h)
  const d='M'+points.map(([x,y])=>(x*scale).toFixed(1)+','+(-y*scale).toFixed(1)).join('L')+(closed?'Z':'')
  return '<button data-outline="'+name+'" title="'+shapeNames[name]+'"><svg aria-hidden="true" viewBox="-31 -16 62 32"><path d="'+d+'" stroke="currentColor" stroke-linejoin="round" stroke-width="1.5" fill="currentColor" fill-opacity=".13"/></svg>'+(name==='plane'?'Plane':name==='boat'?'Boat':shapeNames[name])+'</button>'
}
export function shapeControls(root,r,{before,refresh,preset,attach,pause,fit,extrude}){
  const s=r.outline
  root.dataset.style='shape'
  root.innerHTML='<div class="silhouettes">'+presets.map(thumbnail).join('')+'</div>'+
    '<div class="closure"><label class="switch">Close outline<input type="checkbox" id="closed"></label><small id="vertices"></small></div>'+
    '<button id="extrude" class="action">Build 3D target</button>'+
    row('angle','slider',['Radar angle',0,360,1,'°'])+row('bandwidth','slider',['Bandwidth',1,2000,1,'MHz'])+
    '<div class="apply"><select id="assign" aria-label="Target on the radar scope">'+
    r.targets.map((t,i)=>'<option value="'+i+'">Target '+letters[i]+'</option>').join('')+
    (r.targets.length<12?'<option value="-1">New target</option>':'')+'</select><button class="accent" id="attach">Use on scope</button></div>'+
    '<details class="precise"><summary>Vertex coordinates</summary>'+
    '<div class="object-row"><select id="vertex" aria-label="Selected vertex"></select><button id="add-vertex">Add</button><button id="drop-vertex">Delete</button></div>'+
    '<div class="coords">'+row('vx','coord',['X',-22,22,.01,'m'])+row('vy','coord',['Y',-22,22,.01,'m'])+'</div>'+
    '<small>Positive x points right and positive y points up. Add inserts a vertex after the selected one.</small></details>'
  const find=id=>root.querySelector('#'+id)
  const buttons=[...root.querySelectorAll('[data-outline]')]
  buttons.forEach(b=>b.onclick=()=>preset(b.dataset.outline))
  find('extrude').onclick=extrude
  find('closed').onchange=e=>{before();s.closed=e.target.checked;refresh()}
  find('assign').value=r.targets.length?r.selected:-1
  find('attach').onclick=()=>attach(+find('assign').value)
  const choose=find('vertex'),add=find('add-vertex'),drop=find('drop-vertex')
  const coords=[find('n-vx'),find('n-vy')]
  choose.onchange=()=>{s.selected=+choose.value;s.tool='edit';refresh()}
  add.onclick=()=>{
    if(s.points.length>=96)return
    pause();before()
    const p=s.points[s.selected],next=s.points[s.selected+1]??(s.closed?s.points[0]:null)
    const q=!p?[0,0]:next&&next!==p?p.map((x,i)=>(x+next[i])/2):[p[0]+(p[0]>21?-1:1),p[1]]
    s.selected=p?s.selected+1:0
    s.points.splice(s.selected,0,q)
    s.tool='edit';fit();refresh();coords[0].focus()
  }
  drop.onclick=()=>{
    if(!s.points.length)return
    pause();before();s.points.splice(s.selected,1)
    s.selected=Math.max(0,Math.min(s.selected,s.points.length-1))
    if(!s.points.length)s.tool='draw'
    refresh()
  }
  coords.forEach((input,i)=>{
    input.onfocus=()=>{pause();input.select()}
    input.onkeydown=e=>{if(e.key==='Enter')input.blur()}
    input.onchange=()=>{
      const p=s.points[s.selected]
      if(!p)return
      if(input.value!==''&&Number.isFinite(+input.value)){
        before();p[i]=+clamp(+input.value,-22,22).toFixed(2);s.tool='edit';fit();refresh()
      }
      input.value=p[i].toFixed(2)
    }
  })
  const updates=['angle','bandwidth'].map(k=>{
    const field=find('n-'+k),slider=root.querySelector('[data-field="'+k+'"] input[type="range"]')
    let drag=false
    const edit=v=>{pause();s[k]=Math.round(clamp(v,+slider.min,+slider.max));refresh()}
    slider.oninput=()=>{if(!drag)before();drag=true;edit(+slider.value)}
    slider.onchange=slider.onblur=slider.onpointerup=()=>{drag=false}
    field.onfocus=()=>{pause();field.select()}
    field.onkeydown=e=>{if(e.key==='Enter')field.blur()}
    field.onchange=()=>{
      if(field.value!==''&&Number.isFinite(+field.value)){before();edit(+field.value)}
      field.value=Math.round(s[k])
    }
    return ()=>{
      const v=Math.round(s[k])
      if(document.activeElement!==field&&field.value!==String(v))field.value=v
      if(+slider.value!==v)slider.value=v
    }
  })
  let last=''
  return ()=>{
    updates.forEach(fn=>fn())
    if(choose.options.length!==s.points.length){
      choose.innerHTML=s.points.map((p,i)=>'<option value="'+i+'">Vertex '+(i+1)+'</option>').join('')
    }
    if(choose.selectedIndex!==s.selected)choose.value=s.selected
    choose.disabled=drop.disabled=!s.points.length
    add.disabled=s.points.length>=96
    coords.forEach((input,i)=>{
      const value=s.points[s.selected]?.[i]?.toFixed(2)??''
      if(document.activeElement!==input&&input.value!==value)input.value=value
      input.disabled=!s.points.length
    })
    const key=JSON.stringify([s.closed,s.points])
    if(last===key)return
    last=key
    find('vertices').textContent=s.points.length+' / 96 vertices'
    find('closed').checked=s.closed
    find('extrude').disabled=find('attach').disabled=!s.points.some(([x,y])=>x!==s.points[0][0]||y!==s.points[0][1])
    presets.forEach(([,p],i)=>buttons[i].setAttribute('aria-pressed',String(JSON.stringify([p.closed,p.points])===key)))
  }
}
function domain(s){
  const dist=s.radius??Math.max(.1,...s.points.map(p=>Math.hypot(...p)))
  const len=dist*1.12+res(s)*2
  const unit=10**Math.floor(Math.log10(len/2))
  return Math.ceil(len/unit)*unit
}
function begin(canvas,t){
  const {width:w,height:h}=canvas.getBoundingClientRect(),k=Math.min(2,devicePixelRatio||1)
  if(w<30||h<30)return
  if(canvas.width!==Math.round(w*k)||canvas.height!==Math.round(h*k)){
    canvas.width=Math.round(w*k);canvas.height=Math.round(h*k)
  }
  const g=canvas.getContext('2d')
  g.setTransform(canvas.width/w,0,0,canvas.height/h,0,0)
  g.fillStyle=t.paper;g.fillRect(0,0,w,h)
  g.font=(w>320?'12':'11')+'px '+SANS;g.textBaseline='middle'
  function text(str,x,y,colour=t.soft,align='center'){
    g.fillStyle=colour;g.textAlign=align;g.fillText(str,x,y)
  }
  function line(x,y,X,Y,colour=t.line,width=1){
    g.strokeStyle=colour;g.lineWidth=width;g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke()
  }
  return {g,w,h,text,line}
}
const fmt=x=>String(+x.toFixed(2)).replace('-','−')
const db=x=>x>0?fmt(10*Math.log10(x))+' dB':'−∞ dB'
export function shapeGraphs(plot,dial,{before,change}){
  let response,s,t,cursor,rect,drag
  function profile(){
    const frame=begin(plot,t)
    if(!frame)return
    const {g,w,h,line,text}=frame
    const l=29,r=w-19,b=h-29,top=11,L=domain(s)
    const floor=s.radius?60:40
    const count=Math.ceil(Math.max((r-l)*2,8*L/res(s)))|1
    const values=response.profileSamples(-L,L,count)
    const X=q=>l+(r-l)*(q/L+1)/2
    const Y=p=>top+(b-top)*Math.min(1,-Math.log10(Math.max(.000001,p))*10/floor)
    rect={l,r,L}
    if(s.radius||s.points.length>1){
      const [min,max]=response.span
      g.fillStyle=t.apart[1];g.globalAlpha=.08;g.fillRect(X(min),top,X(max)-X(min),b-top);g.globalAlpha=1
      g.setLineDash([3,4]);for(const x of [min,max])line(X(x),top,X(x),b,t.apart[1]);g.setLineDash([])
    }
    for(let i=0;i<=floor;i+=(h<120||floor>40)?20:10){
      const y=top+(b-top)*i/floor
      line(l,y,r,y);text(i?'−'+i:'0',l-5,y,t.soft,'right')
    }
    const n=w<355?1:w<570?2:4
    for(let i=-n;i<=n;i++){
      const u=i*L/n,x=X(u)
      line(x,top,x,b,i?t.line:t.rule)
      text(fmt(u)+(i===0?' m':''),x,b+15)
    }
    if((!s.radius&&s.points.length<2)||!response.power){
      text(!s.radius&&s.points.length<2?'Draw an outline':'No return',X(0),(top+b)/2-9,t.ink);return
    }
    g.beginPath()
    values.forEach((p,i)=>g.lineTo(l+i*(r-l)/(count-1),Y(p)))
    g.strokeStyle=t.apart[0];g.lineWidth=1.8;g.stroke()
    g.lineTo(r,b);g.lineTo(l,b);g.closePath()
    g.fillStyle=t.apart[0];g.globalAlpha=.13;g.fill();g.globalAlpha=1
    if(s.radius&&cursor==null&&response.peak?.power){
      const {offset,power}=response.peak
      g.beginPath();g.arc(X(offset),Y(power),3.4,0,2*Math.PI)
      g.fillStyle=t.apart[1];g.fill();g.strokeStyle=t.paper;g.lineWidth=1;g.stroke()
    }
    if(cursor!=null){
      const u=cursor*L,x=X(u),v=response.profile(u),y=Y(v)
      line(x,top,x,b,t.ink)
      g.beginPath();g.arc(x,y,3.5,0,Math.PI*2);g.fillStyle=t.ink;g.fill()
      const str=fmt(u)+' m   '+db(v),width=g.measureText(str).width+12
      const left=clamp(x-width/2,2,w-width-2),ty=y>top+34?top:b-23
      g.fillStyle=t.ink;g.fillRect(left,ty,width,23)
      text(str,left+width/2,ty+12,t.paper)
    }
  }
  const polar=angularChart(dial)
  function inspect(e){
    if(!rect)return
    const {l,r}=rect
    cursor=clamp(2*(e.clientX-plot.getBoundingClientRect().left-l)/(r-l)-1,-1,1)
    profile()
  }
  for(const key of ['pointerdown','pointermove'])plot.addEventListener(key,inspect)
  for(const key of ['pointerleave','blur'])plot.addEventListener(key,()=>{cursor=null;if(response)profile()})
  plot.onkeydown=e=>{
    if(e.key==='Escape')cursor=null
    else if(['ArrowLeft','ArrowRight'].includes(e.key))cursor=clamp((cursor||0)+(e.key==='ArrowLeft'?-.01:.01),-1,1)
    else return
    e.preventDefault();profile()
  }
  function setAngle(e){
    if(drag!==e.pointerId)return
    const b=dial.getBoundingClientRect()
    if(!b.width||!b.height)return
    change(wrap(Math.round(Math.atan2(e.clientX-b.left-b.width/2,b.top+b.height/2-e.clientY)/rad)))
  }
  dial.addEventListener('pointerdown',e=>{
    if(e.button!==0||drag!=null)return
    before();drag=e.pointerId;dial.setPointerCapture(drag);setAngle(e)
  })
  dial.addEventListener('pointermove',setAngle)
  for(const key of ['lostpointercapture','pointerup','pointercancel'])dial.addEventListener(key,()=>{drag=null})
  dial.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key))return
    e.preventDefault();before()
    change(wrap(s.angle+(e.shiftKey?10:1)*(['ArrowUp','ArrowRight'].includes(e.key)?1:-1)))
  }
  function render(outline,theme,model){
    s=outline;t=theme
    response=model??prepareResponse(s,s.bandwidth)
    polar.render(s,response,t);profile()
    if(s.radius)return [['Relative echo',db(response.power)],['Strongest bin',response.peak?.power?fmt(response.peak.offset)+' m':'—'],
      ['Projected depth',(response.span[1]-response.span[0]).toFixed(2)+' m'],['Range resolution',res(s).toFixed(3)+' m']]
    const exists=s.points.length>1
    return [['Relative echo',exists?db(response.power):'—'],['Projected depth',exists?(response.span[1]-response.span[0]).toFixed(2)+' m':'—'],
      ['Range resolution',res(s).toFixed(3)+' m'],['Radar angle',fmt(s.angle)+'°']]
  }
  render.snapshot=polar.snapshot
  return render
}
export function exportResponse(s,model){
  const signal=model??prepareResponse(s,s.bandwidth),L=domain(s)
  const lines=['offset_m,relative_bin_power,radar_angle_deg,elevation_deg,bandwidth_MHz,aspect_deg,relative_total_power']
  const n=Math.max(2049,Math.ceil(16*L/res(s))|1)
  signal.profileSamples(-L,L,n).forEach((p,i)=>{
    lines.push([L*(2*i/(n-1)-1),p,s.angle,s.elevation??0,s.bandwidth,i<=360?i:'',i<=360?signal.aspect(i):''].join(','))
  })
  download(new Blob([lines.join('\n')],{type:'text/csv'}),'target-response.csv')
}

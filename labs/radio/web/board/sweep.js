import {analysisJob} from './analysis.js'
import {encode} from './board.js'

const $=id=>document.getElementById(id)
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
const number=(v,digits=1,suffix='')=>v==null?'—':(Number.isFinite(v)?v.toFixed(digits):v<0?'−∞':'∞')+suffix
const impedance=p=>p?.valid?number(p.r)+(p.x<0?' − j':' + j')+number(Math.abs(p.x))+' Ω':'—'
const decibels=power=>power==null?null:10*Math.log10(power)
const x0=48
const fromX=(canvas,x)=>clamp(Math.round((.5+5.5*(x-x0)/(canvas.clientWidth-x0-20))*20)/20,.5,6)

export function sweepCSV(port){
  const rows=['frequency_GHz,reference_ohm,loss_ohm,steps,R_ohm,X_ohm,S11_dB,VSWR,gamma_real,gamma_imag,radiation_efficiency,valid,peak_realised_gain_dBi']
  for(const p of port.points){
    rows.push([p.frequency,port.z0,port.loss,port.steps,p.r,p.x,p.s11,p.vswr,p.gammaRe,p.gammaIm,p.efficiency,
      p.valid,p.frequency===port.selected.frequency?decibels(port.realisedGain):null].join(','))
  }
  return rows.join('\n')+'\n'
}

// Use a logarithmic ordinate for VSWR. Keep physical zeros, and break
// each trace at unresolved bins so a gap cannot look like a resonance.
export function chart(canvas,metric,points,freq,hover){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const dpr=Math.min(2,devicePixelRatio||1)
  canvas.width=w*dpr;canvas.height=h*dpr
  const g=canvas.getContext('2d'),css=getComputedStyle(canvas)
  const col=k=>css.getPropertyValue('--'+k)
  const x=f=>x0+(w-x0-20)*(f-.5)/5.5
  const z=metric==='z',vswr=metric==='vswr'
  const keys=z?['r','x']:[metric]
  const values=points.flatMap(p=>keys.map(k=>p[k])).filter(Number.isFinite)
  const bottom=h-24,top=20
  let low,high,ticks
  if(vswr){
    low=1;high=10**Math.min(6,Math.ceil(Math.log10(Math.max(10,...values))))
    ticks=high===10?[1,2,3,5,10]:Array.from({length:Math.log10(high)+1},(_,i)=>10**i)
  }else if(z){
    // A smooth signed scale preserves both zero crossings and narrow peaks.
    const magnitude=Math.max(50,...values.map(Math.abs))
    high=50*10**Math.ceil(Math.log10(magnitude/50));low=-high
    ticks=[0]
    for(let v=50;v<=high;v*=10){ticks.push(v);ticks.unshift(-v)}
  }else{
    const min=Math.max(-80,Math.min(-5,...values))
    const max=0
    const raw=(max-min)/4
    const scale=10**Math.floor(Math.log10(raw))
    const interval=[1,2,2.5,5,10].find(n=>n*scale>=raw)*scale
    low=Math.floor(min/interval)*interval;high=Math.ceil(max/interval)*interval
    ticks=Array.from({length:Math.round((high-low)/interval)+1},(_,i)=>low+i*interval)
  }
  function scale(v){
    if(vswr)return Math.log10(v)
    if(z)return Math.asinh(v/25)
    return v
  }
  const y=v=>bottom-(bottom-top)*(scale(clamp(v,low,high))-scale(low))/(scale(high)-scale(low))
  g.scale(dpr,dpr);g.font='11px ui-monospace, monospace';g.textBaseline='middle'
  function line(a,b,c,d,colour){
    g.strokeStyle=col(colour);g.lineWidth=1;g.beginPath();g.moveTo(a,b);g.lineTo(c,d);g.stroke()
  }
  g.fillStyle=col('soft');g.textAlign='right'
  for(const tick of ticks){
    line(x0,y(tick),x(6),y(tick),z&&tick===0?'edge':'line')
    g.fillText(Math.abs(tick)>=1000?tick/1000+'k':String(tick),x0-7,y(tick))
  }
  g.textAlign='center'
  for(const f of (w<390?[.5,2,3,4,5,6]:[.5,1,2,3,4,5,6])){
    line(x(f),top,x(f),bottom,'line')
    g.fillText(String(f),x(f),h-10)
  }
  for(const p of points)if(!p.valid){
    g.fillStyle=col('soft');g.globalAlpha=.12;g.fillRect(x(p.frequency-.025),top,x(.55)-x(.5),bottom-top);g.globalAlpha=1
  }
  g.textAlign='left'
  g.fillText('GHz',4,h-10)
  g.fillText(z?'Ω':vswr?'ratio':'dB',4,8)
  for(const [index,key] of keys.entries()){
    g.lineJoin='round';g.lineWidth=2;g.strokeStyle=g.fillStyle=col(index?'drive':'kit')
    if(z)g.fillText(index?'X':'R',x0+index*24,8)
    let open=false
    g.beginPath()
    for(const point of points){
      if(!point.valid||point[key]==null){open=false;continue}
      const px=x(point.frequency),py=y(point[key])
      if(open)g.lineTo(px,py)
      else g.moveTo(px,py)
      open=true
    }
    g.stroke()
  }
  const chosen=hover??freq
  if(hover!=null)line(x(hover),top,x(hover),bottom,'soft')
  g.setLineDash([4,3]);line(x(freq),top,x(freq),bottom,'ink');g.setLineDash([])
  g.fillStyle=col('ink')
  g.textAlign='center';g.fillText(freq.toFixed(2)+' GHz',clamp(x(freq),z?x0+74:x0+23,w-35),8)
  const point=points.find(p=>p.frequency===chosen)
  if(point?.valid)for(const key of keys){
    g.beginPath();g.arc(x(chosen),y(point[key]),3.5,0,2*Math.PI)
    g.fill();g.lineWidth=1;g.strokeStyle=col('paper');g.stroke()
  }
}

export function createSweep(save,tune){
  const canvas=$('response'),tip=$('sweep-tip')
  let board,port,metric='s11',hover=null,frame,busy=false,previous=false
  function redraw(){
    if(!board||frame)return
    frame=requestAnimationFrame(()=>{
      frame=0
      if(!board)return
      chart(canvas,metric,port?.points??[],board.frequency,hover)
      const point=port?.points.find(p=>p.frequency===hover)
      tip.hidden=!point||previous
      if(!tip.hidden){
        tip.textContent=hover.toFixed(2)+' GHz\n'+(point.valid?metric==='z'?impedance(point):metric==='vswr'?'VSWR '+number(point.vswr,2):'S₁₁ '+number(point.s11,2,' dB'):'Unresolved')
        tip.style.left=clamp((hover-.5)/5.5*(canvas.clientWidth-68)+58,0,canvas.clientWidth-tip.offsetWidth)+'px'
      }
    })
  }
  function readings(){
    const value=previous?null:port
    const p=value?.selected
    $('port-frequency').textContent=board.frequency.toFixed(2)+' GHz'
    $('port-z').textContent=impedance(p)
    $('port-s11').textContent=number(p?.s11,2,' dB')
    $('port-vswr').textContent=number(p?.vswr,2)
    $('port-eff').textContent=number(p?.efficiency==null?null:100*p.efficiency,1,'%')
    $('port-gain').textContent=number(decibels(value?.realisedGain),2,' dBi')
    $('port-csv').disabled=busy||!value
    const model=+$('loss').value===0?'Ideal lossless board.':$('loss').value+' Ω series loss only.'
    $('port-note').textContent=busy?'Measuring the broadband response…':model+' '+(value?.warning||'')
    redraw()
  }
  const job=analysisJob(new URL('./port-worker.js',import.meta.url),result=>{
    busy=!(result.final||result.error)
    $('sweep').dataset.busy=String(busy)
    if(result.reset||result.error){
      if(result.error)port=null
      previous=!!port
      readings()
    }
    if(result.port||result.preview){
      port=result.port||result.preview
      previous=false
      readings()
    }
    const stage=previous?'Previous sweep':port?'Preview':'Sweeping'
    $('sweep-status').textContent=result.error||(busy?
      stage+' · '+Math.round(100*(result.progress||0))+'%':
      port.z0+' Ω · '+port.steps.toLocaleString('en-GB')+' steps · Δf ≈ '+number(port.resolution,2,' GHz'))
    if(result.error)$('port-note').textContent='Change the feed or port settings and try again.'
  })
  function show(b,drawing=false){
    $('sweep').hidden=$('port-settings').hidden=!b
    board=b
    if(!b){job.stop();tip.hidden=true;hover=null;port=null;return}
    const z0=+$('z0').value,loss=+$('loss').value,steps=+$('record').value
    const key=encode({...b,probe:[1,1],level:0,pulse:false})+','+[z0,loss,steps]
    job.submit({board:structuredClone(b),z0,loss,steps},key,drawing)
    redraw()
  }
  const url=new URL(location.href)
  for(const id of ['z0','loss','record']){
    const input=$(id),param=url.searchParams.get(id)
    if(param&&Number.isFinite(Number(param))&&(id!=='record'||[...input.options].some(o=>o.value===param)))input.value=param
    if(id!=='record'){
      input.oninput=()=>$(id+'-val').textContent=input.value+' Ω'
      input.oninput()
    }
    input.onchange=()=>show(board)
  }
  for(const btn of document.querySelectorAll('[data-metric]'))btn.onclick=()=>{
    metric=btn.dataset.metric
    for(const b of document.querySelectorAll('[data-metric]'))b.setAttribute('aria-pressed',String(btn===b))
    redraw()
  }
  canvas.onpointermove=e=>{hover=fromX(canvas,e.clientX-canvas.getBoundingClientRect().left);redraw()}
  canvas.onpointerleave=()=>{hover=null;redraw()}
  canvas.onclick=e=>{hover=null;tune(fromX(canvas,e.clientX-canvas.getBoundingClientRect().left))}
  canvas.onkeydown=e=>{
    if(['ArrowRight','ArrowLeft'].includes(e.key)){
      e.preventDefault();hover=null
      tune(clamp((Math.round(board.frequency*20)+(e.key==='ArrowRight'?1:-1))/20,.5,6))
    }
  }
  $('port-csv').onclick=()=>save('port.csv',new Blob([sweepCSV(port)],{type:'text/csv'}))
  new ResizeObserver(redraw).observe(canvas)
  return {show,redraw}
}

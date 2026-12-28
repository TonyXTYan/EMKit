import {analyse,design,designWave,field,quantise,tiles} from '../../js/metasurface.js'

const options=[
  ['lens','Metalens • drag to focus'],['split','Twin foci'],['twins','Binary twin beams'],
  ['ramp','Break the twin beam'],['steer','Steer • drag on plot'],['reactive','Reactive reflector'],
  ['oblique','Oblique incidence'],['mirror','Flat mirror'],['custom','Hand-painted']
]
const models=[['finite','Finite aperture'],['periodic','Periodic phase mask'],['coupled','Periodic impedance']]
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const percent=v=>(100*v).toFixed(2)+'%'
const angle=v=>v.toFixed(1)+'°'
const palette=['#09172d','#172e59','#154d79','#008399','#40d4cb','#f4eca1','#ff9c41','#fff8ef']

function preset(id) {
  const s={id,frequency:10,angle:id==='oblique'?-25:0,pitch:100,phase:90,beam:30,
    levels:0,loss:0,cutoff:id==='reactive'?96:48,tx:id==='split' ? .19 : .07,tz:.55,
    model:['lens','split','steer'].includes(id)?'finite':id==='reactive'?'coupled':'periodic'}
  const type=['reactive','oblique'].includes(id)?'ramp':id
  s.mask=make(s,type)
  if(id==='reactive') s.mask=s.mask.map(p=>(p+45)%360)
  return s
}

const pitch=s=>designWave*3/8*s.pitch/100
const height=s=>pitch(s)*tiles*.65
function make(s,type) {
  return design(type,pitch(s),s.angle,type==='steer'?s.beam:s.tx*pitch(s)*tiles,s.tz*height(s))
}

function restore(o) {
  const valid=(opts,v)=>opts.some(([id])=>id===v)
  if(!o||!valid(options,o.id)||!valid(models,o.model)||![32,48,64,96].includes(o.cutoff)||
    ![0,2,4,8,16].includes(o.levels)||!Array.isArray(o.mask)||o.mask.length!==tiles||
    !o.mask.every(p=>Number.isFinite(p)&&p>=0&&p<=360)) return preset('lens')
  const copy={id:o.id,model:o.model,mask:o.mask.slice(),cutoff:o.cutoff,levels:o.levels}
  for(const [key,a,b] of [['frequency',6,14],['angle',-50,50],['pitch',60,140],['phase',0,360],
    ['loss',0,.5],['beam',-90,90],['tx',-.5,.5],['tz',.05,1]]) {
    if(!Number.isFinite(o[key])||o[key]<a||o[key]>b) return preset('lens')
    copy[key]=o[key]
  }
  return copy
}

function spectrum(ctx,w,y,h,result,target) {
  const left=21,width=w-2*left, base=y+h-20,top=y+25
  const x=a=>left+width*(a+90)/180
  const finite=result.model==='finite'
  ctx.font='11px system-ui'
  ctx.textAlign='center'
  for(let a=-90;a<=90;a+=w<480?45:30) {
    ctx.fillStyle='#a2b7ce'
    ctx.fillText(a+'°',x(a),base+14)
    ctx.fillStyle='#223752'
    ctx.fillRect(x(a),top,1,base-top)
  }
  ctx.fillRect(left,base,width,1)
  ctx.fillStyle='#e1ecfa'
  ctx.textAlign='left'
  ctx.fillText(finite?'Far field  ·  flux / rad':'Orders  ·  reflected flux',left,y+15)
  ctx.textAlign='right'
  ctx.fillStyle='#63dfd3'
  const peak=result.peak
  ctx.fillText(peak.flux<1e-12?'No resolved peak':(finite?peak.flux.toFixed(2)+'/rad':percent(peak.flux))+' at '+angle(peak.angle),w-left,y+15)
  const norm=Math.max(1e-14,peak.flux)
  ctx.beginPath()
  ctx.moveTo(left,base)
  for(const o of result.orders) {
    const v=x(o.angle),bar=o.flux/norm*(base-top)
    if(finite) ctx.lineTo(v,base-bar)
    else if(o.flux>1e-12) {
      const size=clamp(width/result.orders.length*.45,2,13)
      ctx.fillStyle=o===peak?'#ffc67c':'#49d7ca'
      ctx.fillRect(v-size/2,base-bar,size,bar)
    }
  }
  if(finite) {
    ctx.strokeStyle='#52e1d8'
    ctx.lineWidth=1.65
    ctx.stroke()
    ctx.lineTo(w-left,base);ctx.closePath()
    ctx.fillStyle='#42ccc52c'
    ctx.fill()
  }
  if(target!==null) {
    ctx.fillStyle='#ffd58a'
    ctx.fillRect(x(target)-1,top-3,2,base-top+4)
    ctx.textAlign=target>0?'right':'left'
    const tx=x(target)+(target>0?-6:6)
    const tag=angle(target)
    ctx.strokeStyle='#0a1526';ctx.lineWidth=4
    ctx.strokeText(tag,tx,top+10);ctx.fillText(tag,tx,top+10)
  }
}

function colourTable(wave) {
  const stops=wave?['#caeeff','#52dbed','#177daa','#112e56','#091527','#58204b','#d24551','#ff9551','#fff0b1']:palette
  return Array.from({length:256},(_,i)=>{
    const f=i*(stops.length-1)/255, a=Math.min(stops.length-2,Math.floor(f))
    const rgb=k=>[1,3,5].map(j=>parseInt(stops[k].slice(j,j+2),16))
    const right=rgb(a+1)
    return rgb(a).map((c,j)=>c+(right[j]-c)*(f-a))
  })
}
const waveColours=colourTable(true),magColours=colourTable(false)

export function mount(ui) {
  let s=restore(ui.load), result, grid, raster, failure='', selected=-1, dragging='', pending=false
  let wave=ui.load.wave!==false, run=!ui.reduced && ui.load.run!==false, last
  let clock=Number.isFinite(ui.load.clock)?ui.load.clock%(2*Math.PI):0
  let layout, undo=[]
  const layer=document.createElement('canvas'), paint=layer.getContext('2d')
  ui.save(()=>({...s,wave,run,clock}))
  ui.toolbar.innerHTML='<button>Wave</button><button>Magnitude</button><button>Pause</button><button>Undo</button>'
  const [waveButton,magButton,playButton,undoButton]=ui.toolbar.querySelectorAll('button')
  function mode() {
    waveButton.setAttribute('aria-pressed',wave)
    magButton.setAttribute('aria-pressed',!wave)
    playButton.textContent=run?'Pause':'Play'
    playButton.disabled=!wave
    ui.animate(wave&&run)
    ui.redraw()
  }
  ui.onReduce(()=>{run=false;mode()})
  waveButton.onclick=()=>{wave=true;mode()}
  magButton.onclick=()=>{wave=false;mode()}
  playButton.onclick=()=>{run=!run;mode()}
  function remember() {
    undo.push({...s,mask:s.mask.slice()})
    if(undo.length>40) undo.shift()
    undoButton.disabled=false
  }
  undoButton.disabled=true
  undoButton.onclick=()=>{
    if(!undo.length)return
    s=undo.pop()
    undoButton.disabled=!undo.length
    sync();schedule()
  }

  const inputs={}
  ui.section('Design')
  inputs.id=ui.select('Pattern',options,s.id,v=>{
    remember()
    if(v==='custom')s.id=v
    else s=preset(v)
    selected=-1
    sync();schedule()
  })
  inputs.model=ui.select('Boundary',models,s.model,v=>{s.model=v;sync();schedule()})
  const slider=(key,label,min,max,step,format)=>{
    inputs[key]=ui.range(label,min,max,step,s[key],v=>{s[key]=v;schedule()},format)
  }
  slider('frequency','Frequency',6,14,.05,v=>v.toFixed(2)+' GHz')
  slider('angle','Incidence',-50,50,1,v=>v+'°')
  slider('pitch','Tile pitch',60,140,1,v=>pitch({pitch:v}).toFixed(2)+' mm')
  ui.section('Paint phase')
  inputs.levels=ui.select('Quantisation',[[0,'Continuous'],[2,'2 levels'],[4,'4 levels'],[8,'8 levels'],[16,'16 levels']]
    .map(([v,t])=>[String(v),t]),String(s.levels),v=>{s.levels=Number(v);schedule()})
  inputs.phase=ui.range('Brush',0,360,5,s.phase,v=>{s.phase=v;ui.redraw()},v=>v+'°')
  ui.button('Fill all tiles',()=>{remember();s.mask.fill(s.phase);s.id='custom';sync();schedule()})
  ui.button('Reverse tile order',()=>{remember();s.mask.reverse();s.id='custom';sync();schedule()})
  ui.advanced('Impedance solver')
  inputs.cutoff=ui.select('Orders per side',[32,48,64,96].map(m=>[String(m),'±'+m]),String(s.cutoff),
    v=>{s.cutoff=Number(v);schedule()})
  slider('loss','Conductance',0,.5,.01,v=>v.toFixed(2)+' / Z₀')
  ui.note('Periodic impedance couples TE modes. The brush sets the target reflection phase at normal incidence. Values near 180° clip to ±165°.')
  function sync() {
    for(const [k,el] of Object.entries(inputs)) el.value=String(s[k])
    inputs.loss.disabled=inputs.cutoff.disabled=s.model!=='coupled'
    ui.sync()
    ui.hint('Drag to focus in the field, paint on the strip or steer on the plot. Arrow keys select tiles, Space paints.')
  }

  function schedule() {
    if(pending)return
    pending=true
    requestAnimationFrame(compute)
  }
  function compute() {
    pending=false
    failure=''
    try {
      const phases=s.mask.map(p=>quantise(p,s.levels))
      result=analyse({...s,pitch:pitch(s),phases})
      grid=field(result,height(s))
      layer.width=grid.cols;layer.height=grid.rows
      raster=paint.createImageData(grid.cols,grid.rows)
    } catch (err) {
      failure=err.message;ui.metrics([]);ui.extra.textContent='';ui.redraw();return
    }
    const {diagnostics:d,peak,reflected}=result
    let reading=['Design λ',designWave.toFixed(2)+' mm']
    if(['lens','split'].includes(s.id)) {
      const x=clamp(Math.round((s.tx+.5)*grid.cols),0,grid.cols-1)
      const i=Math.round(s.tz*(grid.rows-1))*grid.cols+x
      reading=['|E| at ring',Math.hypot(grid.real[i],grid.imag[i]).toFixed(2)+'×']
    } else if(s.id==='steer') reading=['Aim',angle(s.beam)]
    ui.metrics([['Peak direction',peak.flux<1e-12?'—':angle(peak.angle)],
      ['Reflected flux',percent(reflected)],['Width',(result.width/result.wave).toFixed(2)+' λ'],
      d?['Absorbed',percent(d.absorbed)]:reading])
    ui.extra.style.cssText='font-size:13px;line-height:1.55;color:var(--soft);padding:10px 0;overflow-wrap:anywhere'
    const details=d?
      'Flux imbalance '+(Math.abs(1-reflected-d.absorbed)).toExponential(2)+
      ' · Boundary residual '+d.residual.toExponential(2)+
      ' · Largest power change from ±'+d.coarse+' to ±'+s.cutoff+' orders is '+(d.change*100).toFixed(3)+' percentage points.'+
      (d.change>.01?' Refine before trusting beam fractions.':''):
      'Flux is relative to incident power. A prescribed field can predict a deficit or excess even without absorption.'
    ui.extra.textContent=details
    if(d?.missingOpen) {
      const warning=document.createElement('strong')
      warning.style.cssText='display:block;color:var(--ink);margin-bottom:6px'
      warning.textContent='Cutoff omits '+d.missingOpen+' open order'+(d.missingOpen===1?'':'s')+
        '. Increase Orders per side before interpreting the flux.'
      ui.extra.prepend(warning)
    }
    if(s.model!=='finite') {
      const list=document.createElement('div')
      list.style.cssText='margin-top:8px;color:var(--ink);font-variant-numeric:tabular-nums'
      const strongest=result.orders.filter(o=>o.flux>1e-8).sort((a,b)=>b.flux-a.flux).slice(0,4)
      list.textContent=strongest.map(o=>'m '+(o.m>0?'+':'')+o.m+'   '+angle(o.angle)+'   '+percent(o.flux)).join('    ·    ')
      ui.extra.append(list)
    }
    ui.redraw()
  }

  ui.draw((ctx,w,h,time)=>{
    ctx.fillStyle='#0a1526';ctx.fillRect(0,0,w,h)
    if(!grid||failure) {
      ctx.fillStyle='white';ctx.fillText(failure||'Computing…',12,24);return
    }
    const graphH=clamp(h*.235,72,125), top=29, bottom=h-graphH-43, fh=bottom-top
    layout={w,top,bottom,fh}
    if(wave&&run && last!==undefined) clock=(clock+Math.min(80,time-last)*.003)%(2*Math.PI)
    last=time
    const a=Math.cos(clock), b=Math.sin(clock), colours=wave?waveColours:magColours
    const {real,imag,cols,rows}=grid
    for(let i=0;i<real.length;i++) {
      const re=real[i],im=imag[i]
      const value=wave ? .5+.5*Math.tanh(.95*(a*re-b*im)) : 1-Math.exp(-.68*Math.hypot(re,im))
      const c=colours[Math.round(value*255)]
      const dst=4*((rows-1-Math.floor(i/cols))*cols+i%cols)
      raster.data[dst]=c[0];raster.data[dst+1]=c[1];raster.data[dst+2]=c[2];raster.data[dst+3]=255
    }
    paint.putImageData(raster,0,0)
    ctx.drawImage(layer,0,top,w,fh)
    ctx.textAlign='left';ctx.font='12px system-ui';ctx.fillStyle='#deefff'
    ctx.fillText(wave?'Reflected Eᵧ':'Magnitude |Eᵧ|',12,19)
    ctx.textAlign='right'
    ctx.fillText('z   0 – '+(grid.height/result.wave).toFixed(1)+' λ',w-12,19)
    const grad=ctx.createLinearGradient(w/2-39,0,w/2+39,0)
    for(let j=0;j<=8;j++) grad.addColorStop(j/8,'rgb('+colours[Math.round(j*255/8)].join(',')+')')
    ctx.fillStyle=grad;ctx.fillRect(w/2-39,11,78,6)
    if(w>=390) {
      ctx.fillStyle='#cbdfed';ctx.fillText(wave?'−':'0',w/2-43,18)
      ctx.textAlign='left';ctx.fillText('+',w/2+43,18)
    }
    ctx.fillStyle='#d7edffa0'
    for(let j=1;j<grid.height/result.wave;j++)ctx.fillRect(0,bottom-j*result.wave/grid.height*fh,6,1)
    if(['lens','split'].includes(s.id)) {
      for(const x of s.id==='split'?[s.tx,-s.tx]:[s.tx]) {
        const px=(x+.5)*w,py=bottom-s.tz*fh
        ctx.strokeStyle='#061526';ctx.lineWidth=3;ctx.beginPath();ctx.arc(px,py,10,0,2*Math.PI);ctx.stroke()
        ctx.strokeStyle='white';ctx.lineWidth=1.5;ctx.stroke()
        ctx.fillStyle='white';ctx.fillRect(px-2,py-2,4,4)
      }
    }
    const tile=w/tiles
    for(let j=0;j<tiles;j++) {
      const p=result.phases[j]
      ctx.fillStyle='hsl('+((p+178)%360)+' 78% 63%)'
      ctx.fillRect(j*tile+.65,bottom+3,tile-1.3,21)
      if(tile>16) {
        const cx=(j+.5)*tile,cy=bottom+13
        ctx.strokeStyle='#071628';ctx.lineWidth=1.8
        ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(cx+6*Math.cos(p*Math.PI/180),cy-6*Math.sin(p*Math.PI/180));ctx.stroke()
        ctx.fillStyle='#071628';ctx.fillRect(cx-1.5,cy-1.5,3,3)
      }
    }
    if(selected>=0) {
      ctx.strokeStyle='white';ctx.lineWidth=2;ctx.strokeRect(selected*tile+1,bottom+2,tile-2,23)
    }
    ctx.font='11px system-ui';ctx.textAlign='left';ctx.fillStyle='#c6d6ea'
    ctx.fillText(selected<0?'32 phase tiles':'Tile '+(selected+1)+'  ·  '+angle(result.phases[selected]),12,bottom+39)
    ctx.textAlign='right'
    ctx.fillText('Brush  '+angle(quantise(s.phase,s.levels)),w-12,bottom+39)
    spectrum(ctx,w,h-graphH,graphH,result,s.id==='steer'?s.beam:null)
  })

  function update(ev) {
    if(!layout)return
    const rect=ui.canvas.getBoundingClientRect(), {top,bottom,fh}=layout
    const x=clamp((ev.clientX-rect.left)/rect.width,0,1),y=ev.clientY-rect.top
    const j=Math.min(tiles-1,Math.floor(x*tiles))
    if(!dragging) {
      if(y<top)return
      dragging=y>bottom+42?'steer':y>=bottom-1?'paint':'lens'
      ui.canvas.setPointerCapture(ev.pointerId)
      remember();selected=-1
    }
    if(dragging==='steer') {
      s.beam=clamp((x*rect.width-21)/(rect.width-42)*180-90,-90,90)
      s.id='steer';s.mask=make(s,'steer')
    } else if(dragging==='paint') {
      if(selected===j)return
      if(selected<0)selected=j
      s.mask.fill(s.phase,Math.min(j,selected),Math.max(j,selected)+1)
      selected=j;s.id='custom'
    } else {
      s.tx=x-.5;s.tz=clamp((bottom-y)/fh,.05,1)
      if(s.id!=='split')s.id='lens'
      s.mask=make(s,s.id)
    }
    inputs.id.value=s.id;schedule()
  }
  ui.canvas.addEventListener('pointerdown',update)
  ui.canvas.addEventListener('pointermove',e=>{if(dragging)update(e)})
  ui.canvas.addEventListener('lostpointercapture',()=>{dragging=''})
  ui.canvas.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight',' '].includes(e.key))return
    e.preventDefault()
    if(e.key===' ') {
      remember();selected=Math.max(0,selected);s.mask[selected]=s.phase;s.id='custom';sync();schedule()
    } else selected=(selected+tiles+(e.key==='ArrowLeft'?(selected<0?0:-1):1))%tiles
    ui.redraw()
  })
  sync();compute();mode()
}

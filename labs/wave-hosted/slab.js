import {defaults, geometry, solveSlab} from '../../js/slab.js'

const basic = {...defaults, view:'wave', probe:8, px:0, rays:true, playing:true}
const beam = {source:'beam', tilt:35, x:-.85, waist:1.15, px:-.85, a:2.5}
const pair = {source:'pair', micro:true, a:.25, d:.5, probe:1, evanescent:true,
  view:'intensity', rays:false}
const scenes = [
  ['Image through a flat lens', {}],
  ['Negative beam shift', beam],
  ['Two emitters · ideal', pair],
  ['Two emitters · lossy', {...pair, loss:.01}],
  ['Dispersive lens', {...beam, model:'drude', loss:.006}],
  ['Glass plate', {...beam, eps:2.25, mu:1, probe:6.5, px:2.55}],
  ['Single-negative barrier', {eps:-1, mu:1, a:3, d:.5, probe:3.5}]
]
const clamp = (x,a,b) => Math.min(b,Math.max(a,x))
const length = v => v.toFixed(2)+' λ₀'
function pct(v) {
  if (v===null) return '—'
  if (v>0 && v<.0005) return '<0.05%'
  if (v>.9995 && v<1-1e-14) return '>99.95%'
  return (100*v).toFixed(1)+'%'
}
const degrees = r => (Math.abs(r)<Math.PI/3600 ? 0 : r*180/Math.PI).toFixed(1)+'°'

function limits(micro) {
  return {
    a:micro ? [.05,.85,.01] : [.2,4,.05],
    d:micro ? [.05,1,.01] : [.1,6,.05],
    probe:micro ? [0,2,1/128] : [0,12,1/24],
    px:micro ? [-1,1,1/96] : [-4,4,1/24],
    x:micro ? [-.6,.6,.01] : [-2.5,2.5,.05],
    separation:micro ? [.08,.8,.01] : [.1,3,.05],
    waist:micro ? [.08,.6,.01] : [.25,2.5,.05],
    tilt:[-65,65,1], phase:[-180,180,5], loss:[0,.2,.001],
    f:[.75,1.25,.005], eps:[-4,4,.05], mu:[-4,4,.05]
  }
}

function restore(raw) {
  const s = {...basic}
  for (const key of ['micro','evanescent','rays','playing']) {
    if (typeof raw[key]==='boolean') s[key] = raw[key]
  }
  const choices = {source:['spot','beam','pair'], model:['constant','drude'],
    view:['wave','phase','intensity'], polarisation:['TE','TM']}
  for (const [key, options] of Object.entries(choices)) {
    if (options.includes(raw[key])) s[key] = raw[key]
  }
  for (const [k,[a,b,step]] of Object.entries(limits(s.micro))) {
    const value = Number.isFinite(raw[k]) ? raw[k] : s[k]
    s[k] = +clamp(a+step*Math.round((clamp(value,a,b)-a)/step),a,b).toFixed(10)
  }
  if (!s.micro) s.evanescent = false
  return s
}

// Relative field colours are fixed across experiments. For the signed field,
// a compressed response keeps weak diffracted lobes visible.
const ramps = {
  wave:[[255,226,138],[251,115,68],[146,50,51],[8,20,39],[4,87,132],[28,194,224],[199,255,244]],
  intensity:[[7,18,33],[23,31,74],[74,54,147],[11,143,200],[29,222,191],[248,235,117],[255,253,224]],
  phase:[[240,103,107],[249,191,74],[54,214,166],[50,160,238],[122,95,219],[218,88,191],[240,103,107]]
}
function colour(key,t) {
  const v = clamp(t,0,1)*6
  const i = Math.min(5,Math.floor(v))
  return ramps[key][i].map((c,j)=>Math.round(c+(ramps[key][i+1][j]-c)*(v-i)))
}
const palettes = Object.fromEntries(Object.keys(ramps).map(key=>[key,
  Array.from({length:1025},(_,i)=>colour(key,i/1024))]))

function image(field) {
  const {nx,nz,re,im} = field
  const canvas = document.createElement('canvas')
  canvas.width = nz
  canvas.height = nx
  const ctx = canvas.getContext('2d')
  const pixels = ctx.createImageData(nz,nx)
  let lastView, lastAngle
  return (view,angle) => {
    if (view===lastView && (view!=='wave' || angle===lastAngle)) return canvas
    lastView = view
    lastAngle = angle
    const c = Math.cos(angle), d = Math.sin(angle)
    const palette = palettes[view]
    for (let j=0;j<nx;j++) for (let i=0;i<nz;i++) {
      const p = i*nx+j, b = 4*((nx-1-j)*nz+i)
      const u = re[p], v = im[p]
      let t
      if (view==='wave') {
        const a = u*c-v*d
        t = .5+.6*a/(.2+Math.abs(a))
      } else if (view==='intensity') t = 1+Math.log10(u*u+v*v)/4
      else t = (u*u+v*v)<1e-8 ? -1 : .5+Math.atan2(v,u)/(2*Math.PI)
      const rgb = t<0 && view==='phase' ? ramps.wave[3] : palette[clamp(Math.round(1024*t),0,1024)]
      pixels.data[b] = rgb[0]
      pixels.data[b+1] = rgb[1]
      pixels.data[b+2] = rgb[2]
      pixels.data[b+3] = 255
    }
    ctx.putImageData(pixels,0,0)
    return canvas
  }
}

function rayPaths(ctx,s,f,X,Y) {
  if (!s.rays || s.source==='pair') return
  const point = (z,x) => ctx.lineTo(X(z),Y(x))
  const start = s.source==='beam' ? s.tilt : 0
  const matched = f.eps[0]===-1 && f.mu[0]===-1 && s.loss===0
  if (s.source!=='beam' && !matched) return
  ctx.save()
  ctx.setLineDash([6,5])
  ctx.lineWidth = 1.4
  ctx.strokeStyle = '#fff6c4b5'
  for (const tilt of s.source==='beam' ? [start] : [-48,-28,28,48]) {
    const m = Math.tan(tilt*Math.PI/180), entry = s.x+s.a*m
    const refracted = s.source==='beam' ? f.centre.angle : -tilt*Math.PI/180
    ctx.beginPath()
    ctx.moveTo(X(0),Y(s.x))
    point(s.a,entry)
    if (refracted!==null) {
      const exit = entry+s.d*Math.tan(refracted)
      point(s.a+s.d,exit)
      point(f.depth,exit+(f.depth-s.a-s.d)*m)
    }
    ctx.stroke()
  }
  ctx.restore()
  // Central propagation branch, not the local flow of the interfering beams.
  if (s.source==='beam' && f.centre.angle!==null && X(s.d)-X(0)>90) {
    const tilt=s.tilt*Math.PI/180
    const mid=s.a+s.d/2
    const u=X(mid), v=Y(s.x+Math.tan(tilt)*s.a+Math.tan(f.centre.angle)*s.d/2)
    const arrow=(label,color,dx,dz,offset)=>{
      const a=Math.atan2(Y(dx)-Y(0),X(dz)-X(0))
      ctx.save()
      ctx.translate(u,v+offset)
      ctx.rotate(a)
      ctx.strokeStyle='#081422'
      ctx.lineWidth=5
      ctx.beginPath()
      ctx.moveTo(0,0)
      ctx.lineTo(26,0)
      ctx.moveTo(20,-5)
      ctx.lineTo(26,0)
      ctx.lineTo(20,5)
      ctx.stroke()
      ctx.lineWidth=2.5
      ctx.strokeStyle=color
      ctx.stroke()
      ctx.restore()
      ctx.strokeStyle='#081422'
      ctx.lineWidth=3
      ctx.fillStyle=color
      ctx.textAlign='center'
      ctx.strokeText(label,u+36*Math.cos(a),v+offset+36*Math.sin(a))
      ctx.fillText(label,u+36*Math.cos(a),v+offset+36*Math.sin(a))
    }
    arrow('S','#ffe399',Math.sin(f.centre.angle),Math.cos(f.centre.angle),9)
    arrow('k','#f2ffff',Math.sin(tilt),f.centre.q[0],-9)
  }
}

function plot(ctx,w,h,s,f,texture,angle) {
  const l=34, r=w-16, t=35, b=h-32
  const X = z => l + (r-l)*z/f.depth
  const Y = x => (t+b)/2 - x*(b-t)/(2*f.radius)
  const compact = w<540
  ctx.fillStyle='#0a1526'
  ctx.fillRect(0,0,w,h)
  ctx.font='12px system-ui, sans-serif'
  ctx.textBaseline='middle'
  ctx.fillStyle='#dae6f9'
  ctx.fillText((s.polarisation==='TE'?'Eᵧ':'Hᵧ')+'  ·  '+(10*s.f).toFixed(2)+' GHz',l,17)
  const bar = Math.min(125,w*.18)
  const [low,high] = s.view==='wave' ? ['−1','+1'] :
    s.view==='intensity' ? ['−40','0 dB'] : ['−π','+π']
  const g = ctx.createLinearGradient(r-34-bar,0,r-34,0)
  ramps[s.view].forEach((rgb,j)=>g.addColorStop(j/6,'rgb('+rgb.join(',')+')'))
  ctx.fillStyle=g
  ctx.fillRect(r-34-bar,13,bar,8)
  ctx.fillStyle='#cddbf0'
  ctx.textAlign='right'
  ctx.fillText(low,r-40-bar,17)
  ctx.fillText(high,r,17)
  if (!compact) {
    ctx.textAlign='center'
    ctx.fillText('εᵣ′ '+f.eps[0].toFixed(2)+'   μᵣ′ '+f.mu[0].toFixed(2), (w-bar)/2,17)
  }
  // Align field sample centres with the physical coordinates at both ends.
  const hz = (r-l)/(f.nz-1), hx = (b-t)/(f.nx-1)
  ctx.save()
  ctx.beginPath()
  ctx.rect(l,t,r-l,b-t)
  ctx.clip()
  ctx.drawImage(texture(s.view,angle),l-hz/2,t-hx/2,r-l+hz,b-t+hx)
  rayPaths(ctx,s,f,X,Y)
  ctx.restore()
  ctx.strokeStyle='#bcd6fa55'
  ctx.lineWidth=1
  ctx.strokeRect(l,t,r-l,b-t)
  ctx.fillStyle='#acbfd8'
  ctx.textAlign='center'
  const ticks = compact ? 4 : 8
  for (let j=0;j<=ticks;j++) {
    const z = j*f.depth/ticks
    ctx.fillText(String(z),X(z),b+16)
  }
  ctx.textAlign='right'
  for (let j=-2;j<=2;j++) ctx.fillText(String(j*f.radius/2),l-7,Y(j*f.radius/2))
  ctx.fillText('x',l-7,17)
  ctx.fillStyle='#0a1526ae'
  ctx.fillRect(r-48,b-24,48,24)
  ctx.fillStyle='#fff'
  ctx.fillText('z / λ₀',r-7,b-12)

  for (const edge of [s.a,s.a+s.d]) {
    const x = X(edge)
    ctx.fillStyle='#aadfffa0'
    ctx.fillRect(x-.75,t,1.5,b-t)
    ctx.fillStyle='#d2eeff'
    ctx.beginPath()
    ctx.moveTo(x-6,t)
    ctx.lineTo(x+6,t)
    ctx.lineTo(x,t+8)
    ctx.fill()
  }
  if (X(s.d)-l>60) {
    const mid = X(s.a+s.d/2)
    ctx.fillStyle='#0a1526ba'
    ctx.fillRect(mid-27,t+5,54,19)
    ctx.fillStyle='#eef8ff'
    ctx.textAlign='center'
    ctx.fillText('Slab',mid,t+14)
  }
  const dot = (x,y,fill) => {
    ctx.beginPath()
    ctx.arc(x,y,5.5,0,2*Math.PI)
    ctx.fillStyle=fill
    ctx.fill()
    ctx.strokeStyle='#fff'
    ctx.lineWidth=1.8
    ctx.stroke()
  }
  for (const offset of s.source==='pair' ? [-.5,.5] : [0]) dot(l,Y(s.x+offset*s.separation),'#ee6545')
  const u = X(s.probe), v = Y(s.px)
  ctx.save()
  ctx.strokeStyle='#ffde72'
  ctx.lineWidth=1.5
  ctx.setLineDash([4,4])
  ctx.beginPath()
  ctx.moveTo(u,t)
  ctx.lineTo(u,b)
  ctx.stroke()
  ctx.restore()
  dot(u,v,'#ffc546')
  return {l,r,t,b}
}

function readScreen(ui,s,f) {
  const iz = Math.round(s.probe/f.dz), ix = Math.round((s.px+f.radius)/f.dx)
  const power = i => f.re[i]**2+f.im[i]**2
  const linear = Array.from({length:f.nx},(_,i)=>power(iz*f.nx+i))
  const peak = Math.max(...linear)
  const at = iz*f.nx+ix
  const angle = power(at)<1e-16 ? '—' : degrees(Math.atan2(f.im[at],f.re[at]))
  ui.metrics([
    ['Transmitted',pct(f.T)],['Reflected',pct(f.R)],
    ['Probe |U|²',power(at).toPrecision(3)],['Probe phase',angle]
  ])
  const path = linear.map((p,i)=>(i?'L':'M')+(i*720/(f.nx-1)).toFixed(2)+' '+(90-85*p/(peak||1)).toFixed(2)).join('')
  const u=720*ix/(f.nx-1)
  const label = s.source==='beam' ? 'Energy angle '+(f.centre.angle===null?'—':degrees(f.centre.angle)) :
    s.source==='pair' && peak>0 ? 'Midpoint / peak '+pct(linear[Math.round((f.radius+s.x)/f.dx)]/peak) :
    'Peak '+peak.toPrecision(3)
  const legend = f.modes+' modes · '+f.evanescent+' evanescent'+(f.grazing?' · '+f.grazing+' grazing bins omitted':'')
  ui.extra.innerHTML = `<div style="padding:12px 16px;font-size:13px;border-top:1px solid var(--line)">
    <div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap">
    <strong>Screen |U|² at z = ${length(iz*f.dz)}</strong><span>${label}</span></div>
    <svg style="display:block;width:100%;height:92px;margin-top:6px" viewBox="0 0 720 94" preserveAspectRatio="none" role="img" aria-label="Linear profile scaled to its peak">
      <path d="M0 90H720 M0 47H720 M360 0V90" stroke="currentColor" opacity=".2"/>
      <path d="${path}L720 90H0Z" fill="#27a8d8" opacity=".14"/>
      <path d="${path}" fill="none" stroke="#20a5cf" stroke-width="2" vector-effect="non-scaling-stroke"/>
      <path d="M${u} 0V90" stroke="#e6aa32" stroke-width="2" vector-effect="non-scaling-stroke"/>
    </svg>
    <div style="display:flex;justify-content:space-between"><span>−${f.radius}</span><span>x / λ₀ · scaled to peak</span><span>+${f.radius}</span></div>
    <div style="margin-top:10px;color:var(--soft)">${legend}. Power fractions use propagating modes only.</div>
    </div>`
}

export function mount(ui) {
  let s = restore({...ui.load,playing:!ui.reduced && ui.load.playing!==false})
  let f, texture, frame, error, dirty, drag, last = 0
  let phase = Number.isFinite(ui.load.framePhase) ? ui.load.framePhase%(2*Math.PI) : 0
  const inputs = {}
  const views = {}
  function toolbar(text,fn) {
    const b = document.createElement('button')
    b.textContent = text
    b.onclick = fn
    ui.toolbar.append(b)
    return b
  }
  for (const [key,title] of [['wave','Wave'],['intensity','Intensity'],['phase','Phase']]) {
    views[key] = toolbar(title,()=>{s.view=key; refresh(false)})
  }
  ui.onReduce(()=>{s.playing=false;refresh(false)})
  const play = toolbar('Pause',()=>{s.playing=!s.playing; refresh(false)})
  const ray = toolbar('Rays',()=>{s.rays=!s.rays; refresh(false)})
  const preset = ui.select('Experiment',[['','Choose a starting point'],...scenes.map(([name],i)=>[String(i),name])],
    Object.keys(ui.load).length ? '' : '0', value=>{
      if (value==='') return
      s = restore({...basic,playing:!ui.reduced,...scenes[+value][1]})
      phase=0
      refresh()
    })

  function change(key,value) {
    if (!['px','probe'].includes(key)) preset.value=''
    s[key]=value
    refresh(!['px','probe'].includes(key))
  }
  function select(key,label,choices) {
    inputs[key] = ui.select(label,choices,s[key],v=>change(key,v))
  }
  function range(key,label,format=length) {
    inputs[key] = ui.range(label,...limits(s.micro)[key],s[key],v=>change(key,v),format)
  }

  ui.section('Slab')
  select('model','Material',[['constant','Set εᵣ and μᵣ'],['drude','Matched Drude model']])
  range('eps','Permittivity εᵣ′',v=>v.toFixed(2))
  range('mu','Permeability μᵣ′',v=>v.toFixed(2))
  range('loss','Loss at 10 GHz',v=>v.toFixed(3))
  range('f','Frequency',v=>(v*10).toFixed(2)+' GHz')
  const material = ui.note('')
  range('a','Front face')
  range('d','Thickness')
  ui.button('Compare with vacuum',()=>{
    Object.assign(s,{model:'constant',loss:0,eps:1,mu:1})
    preset.value=''
    refresh()
  })
  ui.button('Restore ideal lens',()=>{
    Object.assign(s,{model:'constant',loss:0,eps:-1,mu:-1})
    preset.value=''
    refresh()
  })
  ui.section('Illumination')
  select('polarisation','Polarisation',[['TE','TE · electric field'],['TM','TM · magnetic field']])
  select('source','Source',[['spot','One emitter'],['pair','Two emitters'],['beam','Gaussian beam']])
  range('x','Source position')
  range('separation','Separation')
  range('phase','Relative phase',v=>v+'°')
  range('tilt','Beam angle',v=>v+'°')
  range('waist','Beam radius')
  ui.advanced()
  inputs.micro = ui.check('Thin slab window',s.micro,value=>{
    const optics = value ? {a:.25,d:.5,probe:1,waist:.3} : {a:2,d:4,probe:8,waist:1}
    s = restore({...s,...optics,micro:value,evanescent:value,x:0,px:0})
    preset.value=''
    refresh()
  })
  inputs.evanescent = ui.check('Evanescent modes to 2.5k',s.evanescent,v=>change('evanescent',v))
  const nearNote = ui.note('Finite band only. Ideal surface fields can be large. Try 0.010 loss and compare screen profiles.')
  ui.section('Screen')
  range('probe','Screen depth')
  range('px','Probe position')
  ui.note('Distances use λ₀ = 29.98 mm at 10 GHz. Wave and phase show the scalar field. Intensity shows |U|², not normal flux.')

  function refresh(solve=true) {
    const bounds = limits(s.micro)
    for (const [key,input] of Object.entries(inputs)) {
      if (input.type==='checkbox') input.checked=s[key]
      else {
        if (bounds[key]) [input.min,input.max,input.step] = bounds[key]
        input.value=s[key]
      }
    }
    for (const key of ['eps','mu']) inputs[key].closest('label').hidden=s.model==='drude'
    for (const key of ['tilt','waist']) inputs[key].closest('label').hidden=s.source!=='beam'
    for (const key of ['phase','separation']) inputs[key].closest('label').hidden=s.source!=='pair'
    inputs.evanescent.closest('label').hidden=nearNote.hidden=!s.micro
    ui.sync()
    ui.hint(s.source==='beam' ? 'Drag source, slab or probe. S shows energy flow and k the phase direction of the central forward mode.' : 'Drag the orange source, top triangles or gold probe. Arrow keys move the probe. Both axes use λ₀.')
    const animating = s.view==='wave' && s.playing
    for (const key in views) views[key].setAttribute('aria-pressed',String(s.view===key))
    play.hidden=s.view!=='wave'
    play.textContent=s.playing?'Pause':'Play'
    ray.hidden=s.source==='pair' || (s.source==='spot' && (s.loss!==0 ||
      (s.model==='drude' ? s.f!==1 : s.eps!==-1 || s.mu!==-1)))
    ray.setAttribute('aria-pressed',String(s.rays))
    dirty ||= solve
    ui.animate(animating && (dirty || !error))
    if (!dirty && f) readScreen(ui,s,f)
  }

  ui.draw((ctx,w,h,time)=>{
    if (dirty) {
      dirty=false
      try {
        f=solveSlab(s)
        texture=image(f)
        error=null
        const loss = Math.abs(f.eps[1])
        material.textContent = 'εᵣ = '+f.eps[0].toFixed(2)+' − '+loss.toFixed(3)+'i  ·  μᵣ = '+f.mu[0].toFixed(2)+' − '+loss.toFixed(3)+'i'
        readScreen(ui,s,f)
      } catch (err) {
        if (!(err instanceof RangeError)) throw err
        error=err.message
        f=null
        frame=null
        ui.animate(false)
        material.textContent=error
        ui.metrics([])
        ui.extra.replaceChildren()
      }
    }
    if (!f) {
      if (error) {
        ctx.fillStyle='#f3d7a8'
        ctx.font='14px system-ui'
        ctx.textAlign='center'
        ctx.fillText(error,w/2,h/2,w-24)
      }
      return
    }
    if (s.playing && s.view==='wave') phase=(phase+Math.min(80,time-last)*s.f*.004)%(2*Math.PI)
    last=time
    frame=plot(ctx,w,h,s,f,texture,phase)
  })

  function move(event) {
    if (!drag || !frame) return
    const {left,top}=ui.canvas.getBoundingClientRect()
    const {l,r,t,b}=frame
    const {depth,radius}=geometry(s.micro)
    const z=(event.clientX-left-l)/(r-l)*depth
    const x=(1-2*(event.clientY-top-t)/(b-t))*radius
    if (drag==='source') s=restore({...s,x:x-dragOffset})
    if (drag==='front') s=restore({...s,a:z})
    if (drag==='back') s=restore({...s,d:z-s.a})
    if (drag==='screen') s=restore({...s,probe:z,px:x})
    else preset.value=''
    refresh(drag!=='screen')
  }
  let dragOffset=0
  ui.canvas.addEventListener('pointerdown',event=>{
    if (!frame || !event.isPrimary) return
    const {left,top}=ui.canvas.getBoundingClientRect()
    const {l,r,t,b}=frame
    const z=event.clientX-left-l, y=event.clientY-top-t
    const X=z=>z*(r-l)/f.depth
    drag='screen'
    dragOffset=0
    if (y<36 && Math.min(Math.abs(z-X(s.a)),Math.abs(z-X(s.a+s.d)))<14) {
      drag=Math.abs(z-X(s.a))<Math.abs(z-X(s.a+s.d))?'front':'back'
    } else if (Math.abs(z)<16) {
      drag='source'
      if (s.source==='pair') dragOffset=((1-2*y/(b-t))*f.radius>s.x ? .5 : -.5)*s.separation
    }
    ui.canvas.setPointerCapture(event.pointerId)
    move(event)
  })
  ui.canvas.addEventListener('pointermove',event=>{if(event.isPrimary) move(event)})
  ui.canvas.addEventListener('lostpointercapture',()=>{drag=null})
  ui.canvas.addEventListener('keydown',event=>{
    if (!f || !['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)) return
    event.preventDefault()
    const step = event.shiftKey ? 8 : 1
    const probe = s.probe + (event.key==='ArrowRight'?1:event.key==='ArrowLeft'?-1:0)*f.dz*step
    const px = s.px + (event.key==='ArrowUp'?1:event.key==='ArrowDown'?-1:0)*f.dx*step
    s=restore({...s,probe,px})
    refresh(false)
  })
  ui.save(()=>({...s,framePhase:phase}))
  refresh()
}

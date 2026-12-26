import {meshFor,solidNames} from './solids.js'
import {letters,clamp} from './scenes.js'
import {row} from './controls.js'
import {icon} from './icons.js'

// Small, fixed isometric projections of the actual meshes for the chooser.
function miniature(canvas,name,t){
  const g=canvas.getContext('2d'),mesh=meshFor({name})
  const project=([x,y,z])=>[.8*x+.6*y,.28*x-.3733*y-.884*z,.53*x-.71*y+.466*z]
  const tris=mesh.map(({a,b,c,mat})=>{
    const p=project(a),q=project(b),r=project(c)
    return {p,q,r,z:p[2]+q[2]+r[2],mat}
  }).sort((a,b)=>a.z-b.z)
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
  for(const {p,q,r} of tris)for(const [x,y] of [p,q,r]){
    x0=Math.min(x,x0);y0=Math.min(y,y0);x1=Math.max(x,x1);y1=Math.max(y,y1)
  }
  const k=Math.min(156/(x1-x0),72/(y1-y0))
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,164,80)
  g.setTransform(k,0,0,k,82-k*(x0+x1)/2,40-k*(y0+y1)/2)
  g.lineJoin='round';g.lineWidth=1/k
  const fills={trim:t.rule,accent:t.matter[2],glass:t.apart[0],gold:t.apart[1],engine:t.bar}
  for(const {p,q,r,mat} of tris){
    const u=q.map((x,i)=>x-p[i]),v=r.map((x,i)=>x-p[i])
    const x=u[1]*v[2]-u[2]*v[1],y=u[2]*v[0]-u[0]*v[2],z=u[0]*v[1]-u[1]*v[0]
    const light=(-.33*x-.75*y+.55*z)*Math.sign(z)/(Math.hypot(x,y,z)||1)
    const value=Math.round((t.light?122:177)+68*light)
    g.strokeStyle=g.fillStyle=fills[mat]??'rgb('+(value-12)+','+value+','+(value+12)+')'
    g.beginPath();g.moveTo(p[0],p[1]);g.lineTo(q[0],q[1]);g.lineTo(r[0],r[1]);g.closePath();g.fill();g.stroke()
  }
}
export function solidControls(root,r,{refresh,before,preset,pause,attach,sketch}){
  const s=r.solid
  root.dataset.style='solid'
  const params={angle:['Radar azimuth',0,360,1,'°'],elevation:['Elevation',-90,90,1,'°'],bandwidth:['Bandwidth',1,2000,1,'MHz']}
  if(s.name==='sketch'){
    params.height=['Height',.2,20,.1,'m']
    params.taper=['Top width',10,150,1,'%']
  }
  root.innerHTML='<div class="silhouettes models">'+Object.entries(solidNames).map(([k,v])=>
    '<button data-model="'+k+'" aria-pressed="'+(s.name===k)+'"><canvas aria-hidden="true" width="164" height="80"></canvas>'+v+'</button>').join('')+'</div>'+
    '<button class="action" id="draw-model">'+icon('pen')+(s.name==='sketch'?'Edit the outline':'Draw your own target')+'</button>'+
    Object.entries(params).map(([k,values])=>row(k,'slider',values)).join('')+
    (s.name==='sketch'?'<small id="volume"></small>':'')+
    '<div class="apply"><select id="assign" aria-label="Target on the radar scope">'+
    r.targets.map((t,i)=>'<option value="'+i+'">Target '+letters[i]+'</option>').join('')+
    (r.targets.length<12?'<option value="-1">New target</option>':'')+'</select><button class="accent" id="attach">Use on scope</button></div>'
  const find=id=>root.querySelector('#'+id)
  const buttons=[...root.querySelectorAll('[data-model]')]
  buttons.forEach(b=>b.onclick=()=>preset(b.dataset.model))
  find('draw-model').onclick=sketch
  find('assign').value=r.targets.length?r.selected:-1
  find('attach').onclick=()=>attach(+find('assign').value)
  const updates=Object.entries(params).map(([k,[label,min,max,step,unit]])=>{
    const field=find('n-'+k),slider=root.querySelector('[data-field="'+k+'"] input[type="range"]')
    let drag=false
    const digits=step<1?1:0
    const edit=v=>{
      if(k==='angle')pause()
      s[k]=+(Math.round(clamp(v,min,max)/step)*step).toFixed(digits)
      refresh()
    }
    slider.oninput=()=>{if(!drag)before();drag=true;edit(+slider.value)}
    slider.onchange=slider.onblur=slider.onpointerup=()=>{drag=false}
    field.onfocus=()=>{if(k==='angle')pause();field.select()}
    field.onkeydown=e=>{if(e.key==='Enter')field.blur()}
    field.onchange=()=>{
      if(field.value!==''&&Number.isFinite(+field.value)){before();edit(+field.value)}
      field.value=s[k].toFixed(digits)
    }
    return ()=>{
      const v=s[k].toFixed(digits)
      if(document.activeElement!==field&&field.value!==v)field.value=v
      if(slider.value!==String(+v))slider.value=v
    }
  })
  let palette
  return theme=>{
    if(palette!==theme){
      for(const b of buttons)miniature(b.querySelector('canvas'),b.dataset.model,theme)
      palette=theme
    }
    updates.forEach(fn=>fn())
    if(s.name==='sketch'){
      const mesh=meshFor(s)
      const label=mesh.capped?'Closed solid':s.sketch.closed?'Crossed or flat outline · walls only':'Open outline · walls only'
      if(find('volume').textContent!==label)find('volume').textContent=label
    }
  }
}

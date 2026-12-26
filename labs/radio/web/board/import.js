// Client-side geometry only. Parse in millimetres with +y upwards, then
// register every sheet with one transform on the fixed simulation mesh.
import {preset,validate} from './board.js'
import {width,height,cell} from './fdtd.js'

const mm=cell*1000, tau=2*Math.PI, deg=Math.PI/180
const maxBytes=8*1024*1024, size=width*height
const limitMessage='Choose one KiCad board or up to five Gerber copper files, 8 MiB total.'
const fail=message=>{throw new Error(message)}
const finite=x=>{
  if(!Number.isFinite(x)||Math.abs(x)>100000)fail('Invalid or out-of-range PCB coordinate.')
  return x
}
const num=s=>finite(Number(s))
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x))
const plus=(p,q)=>[p[0]+q[0],p[1]+q[1]]
const rotate=(p,a)=>[p[0]*Math.cos(a)-p[1]*Math.sin(a),p[1]*Math.cos(a)+p[0]*Math.sin(a)]
const positive=a=>(a%tau+tau)%tau
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])

function arc(c,start,sweep,n=0) {
  const r=distance(c,start)
  const a=Math.atan2(start[1]-c[1],start[0]-c[0])
  // At most 7.5 degrees per interval, with extra samples for large arcs.
  n ||= clamp(Math.ceil(Math.abs(sweep)*Math.max(8,Math.sqrt(r/0.4))),2,512)
  return Array.from({length:n+1},(_,i)=>{
    const t=a+i*sweep/n
    return [c[0]+r*Math.cos(t),c[1]+r*Math.sin(t)]
  })
}
function through(p,q,r) {
  const x=q[0]-p[0],y=q[1]-p[1],u=r[0]-p[0],v=r[1]-p[1]
  const d=2*(x*v-y*u)
  if(Math.abs(d)<1e-10)return [p,q,r]
  const a=x*x+y*y,b=u*u+v*v
  const c=plus(p,[(a*v-b*y)/d,(b*x-a*u)/d])
  const angle=t=>Math.atan2(t[1]-c[1],t[0]-c[0])
  const sweep=angle(r)-angle(p)
  return arc(c,p,d>0?positive(sweep):-positive(-sweep))
}

// Outline of a centred aperture. The corner radius ranges from zero for a
// rectangle to half its shorter side for an obround or circle.
function aperture(w,h,r=0,angle=0) {
  if(!(w>0&&h>0))fail('Invalid pad or aperture dimensions.')
  const x=w/2-r,y=h/2-r,points=[]
  for(const [i,[cx,cy]] of [[x,y],[-x,y],[-x,-y],[x,-y]].entries()){
    if(!r)points.push([cx,cy])
    else for(let k=0;k<=10;k++){
      const t=(i+k/10)*tau/4
      points.push([cx+r*Math.cos(t),cy+r*Math.sin(t)])
    }
  }
  return angle?points.map(p=>rotate(p,angle)):points
}

// Collect only bounded drawing commands. Layer numbers run from top (0)
// through positive inner layers to bottom (-1). Keep plane registration
// even for an intentionally blank inner sheet.
function drawing() {
  const warnings=new Set(), layers=new Set(), commands=[],vias=[]
  let left=Infinity,bottom=Infinity,right=-Infinity,top=-Infinity,points=0
  const warn=s=>warnings.add(s)
  function include([x,y],r=0) {
    if(++points>300000)fail('PCB geometry is too complex for the sandbox.')
    left=Math.min(left,finite(x-r));right=Math.max(right,finite(x+r))
    bottom=Math.min(bottom,finite(y-r));top=Math.max(top,finite(y+r))
  }
  function paint(layer,paths,width=0,ink=1,anchor=null) {
    if(!paths.length||layer==null)return
    if(width<0||!Number.isFinite(width))fail('Invalid line width.')
    for(const path of paths)for(const p of path)include(p,width/2)
    if(layer==='edge')return
    if(commands.length>=40000)fail('Too many PCB drawing operations.')
    layers.add(layer)
    commands.push({layer,paths,width,ink,anchor})
  }
  function finish(base,format) {
    if(!commands.length||!Number.isFinite(left))fail('No supported copper found. Check the layers and refill any KiCad zones.')
    const inside=[...layers].filter(l=>l>0).sort((a,b)=>a-b)
    if(inside.length>3)fail('This mesh supports at most three inner copper sheets.')
    const board=preset('empty')
    for(const key of ['er','frequency','pulse','level','layers'])if(base?.[key]!=null)board[key]=base[key]
    board.volume=true
    board.ground=false
    const previous=board.layers
    if(!Number.isInteger(previous)||previous<1||previous>4)fail('Invalid substrate thickness.')
    board.layers=Math.max(previous,inside.length+1)
    if(previous<board.layers)warn('Increased the substrate thickness to fit all copper sheets.')
    const empty=()=>new Uint8Array(size)
    board.back=empty();board.vias=empty()
    board.inner=Array.from({length:board.layers-1},empty)
    const sheets=new Map([[0,board.metal],[-1,board.back]])
    for(const [i,key] of inside.entries()){
      const fromTop=Math.round((i+1)*board.layers/(inside.length+1))
      sheets.set(key,board.inner[board.layers-fromTop-1])
    }
    const dx=right-left,dy=top-bottom
    const scale=Math.min(1,width*mm/dx,height*mm/dy)
    if(scale<1-1e-9)warn('Reduced the layout to '+(scale*100).toFixed(1)+'% to fit. Its electrical size has changed.')
    const project=([x,y])=>[width/2+(x-(left+right)/2)*scale/mm,height/2+(y-(top+bottom)/2)*scale/mm]
    const budget={remaining:40000000}
    for(const [layer,mask] of sheets){
      raster(commands.filter(c=>c.layer===layer),mask,project,scale/mm,budget)
    }
    for(const p of vias){
      const [x,y]=project(p)
      const i=clamp(Math.round(x),0,width-1)+width*clamp(Math.round(y),0,height-1)
      board.vias[i]=1
    }
    if(![...sheets.values()].some(mask=>mask.some(Boolean)))fail('No copper survived on the 2 mm grid.')
    // A nearby top conductor is just a starting point, never an inferred port.
    let best=Infinity
    for(let i=0;i<size;i++){
      if(!board.metal[i]||board.vias[i])continue
      const x=i%width,y=Math.floor(i/width)
      const d=(x-width/2)**2+(y-height/2)**2
      if(d<best){board.feed=[x,y];best=d}
    }
    warn('Check the feed, stack and clearances. The 2 mm grid can merge fine features or lose them.')
    if(vias.length)warn('Plated holes are through connections on the nearest grid node. Drill diameters are omitted.')
    const count=[...sheets.values()].filter(mask=>mask.some(Boolean)).length
    const nodes=board.vias.reduce((n,v)=>n+v,0)
    return {board:validate(board),warnings:[...warnings],
      summary:format+' · '+dx.toFixed(1)+' × '+dy.toFixed(1)+' mm source · '+count+' copper '+(count===1?'sheet':'sheets')+' · '+nodes+' via '+(nodes===1?'node':'nodes')}
  }
  return {warn,paint,layers,vias,finish}
}

// Eight subpixels per cell axis. Fill contours by scanline even–odd parity.
// A narrow stroke gets a minimum sampled diameter of two subpixels. Clear
// polarity operates on the same subpixels, before reducing the finished layer.
function raster(commands,mask,project,scale,budget) {
  if(!commands.length)return
  const n=8,w=width*n,h=height*n,pixels=new Uint8Array(w*h)
  const map=p=>project(p).map(x=>x*n)
  function spend(n) {
    budget.remaining-=n
    if(budget.remaining<0)fail('PCB rasterisation budget exceeded. Simplify the copper artwork.')
  }
  function stroke(p,q,r,ink) {
    const x=p[0],y=p[1],dx=q[0]-x,dy=q[1]-y,len=dx*dx+dy*dy
    const l=Math.max(0,Math.floor(Math.min(x,q[0])-r)),b=Math.max(0,Math.floor(Math.min(y,q[1])-r))
    const u=Math.min(w,Math.ceil(Math.max(x,q[0])+r)),t=Math.min(h,Math.ceil(Math.max(y,q[1])+r))
    spend((u-l)*(t-b))
    for(let j=b;j<t;j++)for(let i=l;i<u;i++){
      const a=i+.5-x,c=j+.5-y
      const f=len?clamp((a*dx+c*dy)/len,0,1):0
      if((a-f*dx)**2+(c-f*dy)**2<=r*r)pixels[i+j*w]=ink
    }
  }
  function fill(paths,ink) {
    const scans=new Map()
    for(const path of paths){
      let p=path.at(-1)
      for(const q of path){
        const a=p[1]<q[1]?p:q,b=a===p?q:p
        const lo=Math.max(0,Math.ceil(a[1]-.5)),hi=Math.min(h,Math.ceil(b[1]-.5))
        spend((hi-lo)*8)
        for(let j=lo;j<hi;j++){
          if(!scans.has(j))scans.set(j,[])
          scans.get(j).push(a[0]+(j+.5-a[1])*(b[0]-a[0])/(b[1]-a[1]))
        }
        p=q
      }
    }
    for(const [j,x] of scans){
      x.sort((a,b)=>a-b)
      for(let i=1;i<x.length;i+=2){
        const left=clamp(Math.ceil(x[i-1]-.5),0,w),right=clamp(Math.ceil(x[i]-.5),0,w)
        spend(right-left)
        pixels.fill(ink,j*w+left,j*w+right)
      }
    }
  }
  for(const cmd of commands){
    const paths=cmd.paths.map(p=>p.map(map))
    if(cmd.width){
      const r=Math.max(1,cmd.width*scale*n/2)
      for(const path of paths)for(let i=1;i<path.length;i++)stroke(path[i-1],path[i],r,cmd.ink)
    }else fill(paths,cmd.ink)
    // Preserve a small flashed pad even when its centre straddles a grid
    // node. Later clear operations can still remove the same subpixels.
    if(cmd.anchor&&cmd.ink){
      const [x,y]=map(cmd.anchor).map(v=>Math.max(0,Math.floor(v/2)*2))
      if(x<w&&y<h)for(const i of [0,1,w,w+1])pixels[x+y*w+i]=1
    }
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)mask[Math.floor(y/n)*width+Math.floor(x/n)]+=pixels[y*w+x]
  // Prefer preserving thin artwork to leaving gaps along narrow tracks.
  for(let i=0;i<size;i++)mask[i]=Number(mask[i]>=4)
}

// KiCad S-expressions. Quoted atoms, including text containing parentheses,
// must never become commands. Limit both nesting and allocated syntax nodes.
function sexpr(text) {
  const root=[],stack=[root]
  const token=/\s+|;[^\n]*|\(|\)|"(?:[^"\\]|\\[\s\S])*"|[^\s()";]+/gy
  let pos=0,count=0
  while(pos<text.length){
    const match=token.exec(text)
    if(!match)fail('Invalid KiCad string.')
    pos=token.lastIndex
    const t=match[0]
    if(/^\s|^;/.test(t))continue
    if(++count>850000||stack.length>64)fail('KiCad file is too complex.')
    const parent=stack.at(-1)
    if(t==='('){const node=[];parent.push(node);stack.push(node)}
    else if(t===')'){
      if(stack.length===1)fail('Unmatched KiCad parenthesis.')
      stack.pop()
    }else parent.push(t[0]==='"'?t.slice(1,-1).replace(/\\(.)/gs,'$1'):t)
  }
  if(stack.length!==1||root.length!==1||root[0]?.[0]!=='kicad_pcb')fail('Expected a complete KiCad PCB.')
  return root[0]
}
const all=(o,k)=>o.filter(p=>Array.isArray(p)&&p[0]===k)
const get=(o,k)=>o?.find(p=>Array.isArray(p)&&p[0]===k)
const value=(o,k)=>get(o,k)?.[1]
function kiLayer(s){
  if(s==='F.Cu')return 0
  if(s==='B.Cu')return -1
  if(s==='Edge.Cuts')return 'edge'
  const inner=/^In([1-9]\d?)\.Cu$/.exec(s)
  if(inner)return +inner[1]
}

// KiCad's file y axis points down. Local positions rotate by the footprint
// angle. Pad orientation in a board file is already an absolute angle.
function kiTransform(origin=[0,0],angle=0){
  return p=>plus(origin,rotate([num(p?.[1]),-num(p?.[2])],angle*deg))
}
function kicad(text,doc) {
  const root=sexpr(text)
  const {paint,warn,layers,vias}=doc
  const global=kiTransform()
  for(const row of get(root,'layers')||[]){
    if(Array.isArray(row)&&kiLayer(row[1])>0)layers.add(kiLayer(row[1]))
  }
  if(layers.size>3)fail('This mesh supports at most three inner copper sheets.')
  const inner=[...layers]
  function graphic(obj,map,layer=kiLayer(value(obj,'layer'))) {
    if(layer==null)return
    const type=obj[0].replace(/^(gr|fp)_/,'')
    const stroke=num(value(obj,'width')??value(get(obj,'stroke'),'width')??0)
    let points,closed=false
    if(type==='line'||type==='segment')points=[map(get(obj,'start')),map(get(obj,'end'))]
    else if(type==='arc'){
      const p=map(get(obj,'start')),q=map(get(obj,'end')),m=get(obj,'mid')
      points=m?through(p,map(m),q):arc(p,q,-num(value(obj,'angle'))*deg)
    }else if(type==='rect'){
      const [,x,y]=get(obj,'start')||[],[,u,v]=get(obj,'end')||[]
      points=[[0,x,y],[0,u,y],[0,u,v],[0,x,v]].map(map)
      closed=true
    }else if(type==='poly'||type==='filled_polygon'){
      points=[]
      for(const p of get(obj,'pts')||[]){
        if(p[0]==='xy')points.push(map(p))
        if(p[0]==='arc')points.push(...through(map(get(p,'start')),map(get(p,'mid')),map(get(p,'end'))))
        if(points.length>150000)fail('KiCad polygon is too complex.')
      }
      if(points.length<3)fail('Incomplete KiCad polygon.')
      closed=true
    }else if(type==='circle'){
      points=arc(map(get(obj,'center')),map(get(obj,'end')),tau)
      closed=true
    }else {
      warn('Some unsupported KiCad graphics or copper lettering were skipped.')
      return
    }
    if(layer==='edge'){paint(layer,[points]);return}
    if(closed&&(type==='filled_polygon'||['yes','solid'].includes(value(obj,'fill'))||(!stroke&&value(obj,'fill')==null))){
      paint(layer,[points])
    }
    if(stroke>0)paint(layer,[closed?[...points,points[0]]:points],stroke)
    else if(!closed)warn('Zero-width KiCad lines were skipped.')
  }
  function pad(o,map){
    const kind=o[2],shape=o[3]
    if(kind==='np_thru_hole'){warn('Non-plated holes and cut-outs are omitted.');return}
    const at=get(o,'at'),centre=map(at),angle=num(at[3]??0)
    const w=num(get(o,'size')?.[1]),h=num(get(o,'size')?.[2])
    const targets=new Set()
    for(const name of get(o,'layers')||[]){
      if(name==='*.Cu'||name==='F&B.Cu'){
        targets.add(0);targets.add(-1)
        if(name==='*.Cu')for(const key of inner)targets.add(key)
      }else if(typeof kiLayer(name)==='number')targets.add(kiLayer(name))
    }
    if(!targets.size)return
    if(kind==='thru_hole')vias.push(centre)
    const anchor=shape==='custom'?value(get(o,'options'),'anchor'):shape
    let radius=0
    if(anchor==='circle'||anchor==='oval')radius=Math.min(w,h)/2
    else if(anchor==='roundrect')radius=Math.min(w,h)*clamp(num(value(o,'roundrect_rratio')??.25),0,.5)
    else if(anchor!=='rect')warn('Unrecognised pad outlines were approximated by rectangles.')
    for(const layer of targets){
      paint(layer,[aperture(w,h,radius,angle*deg).map(p=>plus(p,centre))],0,1,centre)
      if(shape==='custom'){
        const local=kiTransform(centre,angle)
        for(const primitive of get(o,'primitives')||[])if(Array.isArray(primitive))graphic(primitive,local,layer)
      }
    }
  }
  function entry(obj,map) {
    if(!Array.isArray(obj))return
    const type=obj[0]
    if(type==='pad')pad(obj,map)
    else if(type==='zone'){
      if(get(obj,'keepout'))return
      const polygons=all(obj,'filled_polygon')
      const layer=kiLayer(value(obj,'layer'))
      if(!polygons.length&&(layer!=null||get(obj,'layers')))warn('Unfilled zones were skipped. Refill in KiCad and save again.')
      for(const p of polygons)graphic(p,map,kiLayer(value(p,'layer'))??layer)
    }else if(type==='segment'||type==='arc'||/^(fp|gr)_/.test(type))graphic(obj,map)
  }
  for(const obj of root){
    if(!Array.isArray(obj))continue
    if(obj[0]==='footprint'||obj[0]==='module'){
      const at=get(obj,'at')
      const map=kiTransform(global(at),num(at[3]??0))
      for(const p of obj)entry(p,map)
    }else if(obj[0]==='via'){
      const pair=get(obj,'layers')
      if(obj.includes('micro')||obj.includes('blind')||(pair&&(!pair.includes('F.Cu')||!pair.includes('B.Cu')))){
        warn('Blind, buried and microvias were omitted.')
        continue
      }
      const p=global(get(obj,'at')),d=num(value(obj,'size'))
      if(!(d>0))fail('Invalid KiCad via size.')
      vias.push(p)
      for(const sheet of [0,-1])paint(sheet,[[p,p]],d,1,p)
    }else entry(obj,global)
  }
}

function gerberLayer(name,text,only,warn){
  if(/TF\.FilePolarity,Negative/i.test(text))fail('Negative Gerber file polarity is unsupported.')
  // X2 attributes may be native extended commands or KiCad G04 #@! comments.
  const attribute=/TF\.FileFunction,([^*%\r\n]+)/i.exec(text)
  if(attribute){
    const [kind,index,position]=attribute[1].trim().toLowerCase().split(',')
    if(kind!=='copper')fail('Select copper layers only. The Gerber file function is not copper.')
    if(position==='top')return 0
    if(position==='bot'||position==='bottom')return -1
    if(position==='inr'&&/^l[2-9]\d?$/.test(index))return +index.slice(1)-1
  }
  const s=name.toLowerCase()
  if(/\.(gts|gbs|gto|gbo|gtp|gbp|gko|drl|gm\d+)$|mask|paste|silk|edge[._-]?cuts|profile|outline|drill/.test(s))
    fail('Select only Gerber copper layers, without masks, drills or outlines.')
  if(/\.gtl$|(?:^|[._ -])(?:f[._-]?cu|top|front)(?:[._ -]|$)/.test(s))return 0
  if(/\.gbl$|(?:^|[._ -])(?:b[._-]?cu|bot|bottom|back)(?:[._ -]|$)/.test(s))return -1
  const inner=/(?:^|[._ -])(?:in(?:ner)?|g)([1-9]\d?)(?:[._-]?cu)?(?:[._ -]|$)/.exec(s)
  if(inner)return +inner[1]
  if(!only)fail('Cannot identify each layer. Use .gtl, .gbl and .g1–.g3 or X2 copper attributes.')
  warn('Unlabelled Gerber treated as top copper.')
  return 0
}

function gerberArc(p,q,i,j,clockwise,single) {
  const sign=clockwise?-1:1
  let best
  const tolerance=Math.max(.01,.001*Math.hypot(i,j))
  for(const x of single?[i,-i]:[i])for(const y of single?[j,-j]:[j]){
    const c=plus(p,[x,y]),r=distance(c,p)
    if(!r)continue
    const error=Math.abs(r-distance(q,c))
    const angle=t=>Math.atan2(t[1]-c[1],t[0]-c[0])
    const span=positive(sign*(angle(q)-angle(p)))||tau
    if(single&&span>Math.PI/2+.001)continue
    if(!best||error<best.error)best={c,span,error}
  }
  if(!best||best.error>tolerance)fail('Invalid Gerber arc. Check the I/J offsets and quadrant mode.')
  const points=arc(best.c,p,sign*best.span)
  points[points.length-1]=q
  return points
}

// Sweeping a convex aperture along a line gives the convex hull of its
// endpoints. A rectangular draw therefore keeps its actual corner shape.
function hull(points){
  const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
  function half(list){
    const out=[]
    for(const p of list){
      while(out.length>=2&&cross(out.at(-2),out.at(-1),p)<=0)out.pop()
      out.push(p)
    }
    out.pop()
    return out
  }
  points.sort((a,b)=>a[0]-b[0]||a[1]-b[1])
  return [...half(points),...half(points.reverse())]
}

function gerber(file,doc,only) {
  const {text,name}=file
  const {paint,layers,warn}=doc
  const layer=gerberLayer(name,text,only,warn)
  if(layers.has(layer))fail('Duplicate copper layer. Select one Gerber per layer.')
  layers.add(layer)
  const apertures=new Map()
  let units,format,mode=1,operation=2,pen,position=[0,0],single=false,ink=1,ended=false
  let region=null,commands=0,regionPoints=0
  function coordinate(raw,axis) {
    if(!units)fail('Gerber units missing. Use MOMM or MOIN.')
    if(raw.includes('.'))return finite(units*num(raw))
    if(!format)fail('Gerber coordinate format missing. Export absolute RS-274X with FS.')
    const [whole,frac]=format[axis],digits=raw.replace(/^[-+]/,'')
    if(digits.length>whole+frac)fail('Gerber coordinate exceeds the declared format.')
    const padded=format.trailing?digits.padEnd(whole+frac,'0'):digits
    return finite((raw[0]==='-'?-1:1)*units*Number(padded)/(10**frac))
  }
  function define(id,type,raw) {
    if(!['C','O','P','R'].includes(type)){
      // Macro bodies are deliberately never interpreted.
      apertures.set(id,{macro:true})
      return
    }
    if(!units||!raw)fail('Gerber aperture needs units and dimensions.')
    const args=raw.split('X').map(num)
    const dims=args.map(v=>v*units)
    const [w,h]=dims
    // A zero-size aperture is often selected before a Gerber region.
    if(type==='C'&&w===0){apertures.set(id,{empty:true});return}
    if(!(w>0))fail('Invalid Gerber aperture size.')
    let points,offset
    if(type==='C'){
      points=aperture(w,w,w/2);offset=1
    }else if(type==='R'||type==='O'){
      points=aperture(w,h,type==='O'?Math.min(w,h)/2:0);offset=2
    }else if(type==='P'){
      const count=args[1],rotation=(args[2]??0)*deg
      if(!Number.isInteger(count)||count<3||count>64)fail('Invalid Gerber polygon aperture.')
      points=Array.from({length:count},(_,i)=>rotate([w/2,0],rotation+i*tau/count))
      offset=3
    }
    const paths=[points]
    if(dims[offset]>0){
      const d=dims[offset]
      if(d>=w||dims[offset+1]>=(type==='C'?w:h))fail('Invalid Gerber aperture hole.')
      paths.push(dims[offset+1]?aperture(d,dims[offset+1]):aperture(d,d,d/2))
    }
    apertures.set(id,{paths,diameter:type==='C'?w:0})
  }
  function extended(s){
    const fs=/^FS([LT])AX([1-6])([0-7])Y([1-6])([0-7])$/.exec(s)
    const ad=/^ADD(\d+)([A-Z_.$][A-Z0-9_.$]*)(?:,(.*))?$/.exec(s)
    if(fs)format={trailing:fs[1]==='T',X:[+fs[2],+fs[3]],Y:[+fs[4],+fs[5]]}
    else if(s==='MOIN'||s==='MOMM')units=s==='MOIN'?25.4:1
    else if(ad)define(+ad[1],ad[2],ad[3])
    else if(s==='LPD'||s==='LPC')ink=Number(s==='LPD')
    else if(!/^(T[FADO]|LN|IN|IPPOS$|LMN$|LR0(?:\.0+)?$|LS1(?:\.0+)?$|SR$|ASAXBY$)/.test(s))
      fail('Unsupported Gerber parameter. Use untransformed, positive, absolute copper artwork.')
  }
  function ordinary(s) {
    if(/^G0?4/.test(s))return
    if(s==='M02'||s==='M2'){ended=true;return}
    const tokens=/([GXYIJD])([+-]?(?:\d+(?:\.\d*)?|\.\d+))/gy
    let pos=0,d,coords={}
    while(pos<s.length){
      const match=tokens.exec(s)
      if(!match)fail('Unsupported Gerber command. Export RS-274X copper artwork.')
      pos=tokens.lastIndex
      const [,key,raw]=match,code=Number(raw)
      if(key==='G'){
        if(code===1||code===2||code===3)mode=code
        else if(code===74||code===75)single=code===74
        else if(code===70||code===71)units=code===70?25.4:1
        else if(code===36&&!region)region=[]
        else if(code===37&&region){
          if(!region.length||region.some(loop=>loop.length<3))fail('Incomplete Gerber region.')
          paint(layer,region,0,ink)
          region=null
        }else if(code!==54&&code!==90)fail('Unsupported Gerber G code. Use absolute coordinates.')
      }else if(key==='D')d=code
      else coords[key]=coordinate(raw,key==='I'?'X':key==='J'?'Y':key)
    }
    if(d>=10){
      pen=apertures.get(d)
      if(!pen)fail('Unknown Gerber aperture.')
      if(pen.macro)fail('Gerber aperture macros are unsupported. Export flattened copper regions instead.')
      return
    }
    if(d!=null){
      if(![1,2,3].includes(d))fail('Invalid Gerber D code.')
      operation=d
    }
    const {X,Y,I,J}=coords
    if(X==null&&Y==null&&I==null&&J==null&&d!==3)return
    const next=[X??position[0],Y??position[1]]
    if(operation===2){
      if(region)region.push([next])
    }else if(operation===3){
      if(!pen||region)fail('Invalid Gerber flash.')
      if(!pen.empty)paint(layer,pen.paths.map(path=>path.map(p=>plus(p,next))),0,ink,pen.paths.length===1?next:null)
    }else{
      const path=mode===1?[position,next]:gerberArc(position,next,I??0,J??0,mode===2,single)
      if(region){
        regionPoints+=path.length
        if(regionPoints>300000)fail('Gerber region is too complex.')
        if(!region.length)region.push([position])
        region.at(-1).push(...path.slice(1))
        if(region.at(-1).length>150000)fail('Gerber region is too complex.')
      }else if(!pen?.empty){
        if(!pen)fail('Select a Gerber aperture before drawing.')
        if(pen.paths.length>1)warn('Aperture holes are ignored during Gerber line draws.')
        if(pen.diameter)paint(layer,[path],pen.diameter,ink)
        else for(let j=1;j<path.length;j++){
          const shifted=q=>pen.paths[0].map(p=>plus(p,q))
          paint(layer,[hull([...shifted(path[j-1]),...shifted(path[j])])],0,ink)
        }
      }
    }
    position=next
  }
  // Read commands without interpreting macro expressions or embedded code.
  let start=0,extendedMode=false,macro=false
  for(let i=0;i<text.length;i++){
    if(text[i]!=='*'&&text[i]!=='%')continue
    const s=text.slice(start,i).replace(/\s+/g,'').toUpperCase()
    start=i+1
    if(text[i]==='%'){
      if(s)fail('Missing Gerber command terminator.')
      extendedMode=!extendedMode;macro=false
    }else if(s){
      if(++commands>100000||s.length>16384)fail('Gerber file is too complex.')
      if(extendedMode){
        if(s.startsWith('AM'))macro=true
        else if(!macro)extended(s)
      }else ordinary(s)
      if(ended)break
    }
  }
  if(region||extendedMode||!ended)fail('Incomplete Gerber. Check G36/G37 regions and the M02 terminator.')
}

function check(files) {
  if(!files.length||files.length>5)fail(limitMessage)
  if(files.some(f=>typeof f.name!=='string'||f.name.length>512))fail('Invalid PCB file name.')
}
// Synchronous text entry point for local checks or an importing worker.
export function parsePCB(files,base) {
  check(files)
  let remaining=maxBytes
  for(const f of files){
    if(typeof f.text!=='string'||!f.text.trim()||f.text.includes('\0'))fail('Expected non-empty text PCB files.')
    if(f.text.length>remaining||(remaining-=new TextEncoder().encode(f.text).length)<0)fail(limitMessage)
  }
  const doc=drawing()
  if(files.some(f=>/\.kicad_pcb$/i.test(f.name)||/^\s*\(kicad_pcb\b/.test(f.text))){
    if(files.length!==1)fail('Choose one KiCad board by itself.')
    kicad(files[0].text,doc)
    return doc.finish(base,'KiCad')
  }
  for(const f of files)gerber(f,doc,files.length===1)
  doc.warn('Gerber copper does not identify plated holes. Add any required vias manually.')
  return doc.finish(base,'Gerber')
}

export async function importPCB(input,base) {
  const files=Array.from(input)
  check(files)
  if(files.reduce((n,f)=>n+f.size,0)>maxBytes)fail(limitMessage)
  return parsePCB(await Promise.all(files.map(async file=>({name:file.name,text:await file.text()}))),base)
}

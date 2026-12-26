// Editable plan views. Coordinates are metres east and north of the centre.
// The bearing is clockwise from north, towards the sensor.
export const shapeNames = {
  car:'Car', boat:'Large boat', plane:'Passenger plane', circle:'Circle',
  rectangle:'Rectangle', plate:'Flat plate', empty:'Blank canvas'
}
const TAU=2*Math.PI, RAD=TAU/360, MAX=96, LIMIT=22
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x))
const round=x=>Math.round(x*100)/100
const wrap=x=>((x%360)+360)%360
const face='system-ui, sans-serif'
const mirror=half=>[...half,...half.slice().reverse().filter(p=>p[1]!==0).map(([x,y])=>[x,-y])]
const profiles={
  // Roof view of a compact saloon with projecting door mirrors.
  car:mirror([[2.3,0],[2.26,.57],[2.16,.82],[1.91,.92],[1.25,.94],
    [.91,.89],[.84,1.05],[.67,1.07],[.7,.91],[-.65,.92],[-1.51,.95],
    [-2.04,.9],[-2.24,.8],[-2.3,.55]]),
  // Tapered bow, parallel sides, cut-away quarters and a transom platform.
  boat:mirror([[17.8,0],[16.2,1.43],[13.7,2.82],[10.6,3.82],[6.4,4.49],
    [2.2,4.72],[-12.4,4.72],[-15.4,4.46],[-16.3,3.76],[-16.3,2.92],[-17.65,2.78]]),
  // Twin-engine passenger jet with swept wings, nacelles and tailplanes.
  plane:mirror([[19,0],[18.73,.83],[17.9,1.48],[16.3,1.84],[14.2,1.93],[4.6,1.93],
    [3.1,3.62],[2.44,4.96],[4.25,4.96],[4.54,5.26],[4.54,6.78],[4.25,7.03],
    [1.44,7.03],[-3.45,17.23],[-3.28,17.92],[-4.61,17.92],[-5.04,17.35],
    [-3.85,8.09],[-4.13,4.24],[-5.3,1.93],[-10.1,1.93],[-13.52,1.57],
    [-16.9,6.12],[-18.42,6.12],[-16.74,.99],[-18.38,.58],[-19,.22]]),
  circle:Array.from({length:64},(_,i)=>[5*Math.cos(i*TAU/64),5*Math.sin(i*TAU/64)]),
  rectangle:[[-5,-2.5],[5,-2.5],[5,2.5],[-5,2.5]],
  plate:[[-5,0],[5,0]],
  empty:[]
}

export function makeShape(name='car') {
  if (!Object.hasOwn(profiles,name)) throw Error('Unknown outline')
  return {points:profiles[name].map(p=>p.slice()), closed:name!=='plate',
    angle:name==='plate'?0:35, tool:name==='empty'?'draw':'edit', selected:0}
}

function nearestOnSegment(p,a,b) {
  const dx=b[0]-a[0],dy=b[1]-a[1]
  const t=clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1),0,1)
  return [a[0]+dx*t,a[1]+dy*t]
}
function distance(a,b) { return Math.hypot(a[0]-b[0],a[1]-b[1]) }

// Split the chord with the largest deviation first. This version of
// Douglas–Peucker keeps corners even when the vertex budget is exhausted.
function simplify(points,tolerance) {
  if (points.length<3) return points.slice()
  const kept=[0,points.length-1], work=[]
  function add(i,j) {
    let best=tolerance,index
    for (let k=i+1;k<j;k++) {
      const d=distance(points[k], nearestOnSegment(points[k],points[i],points[j]))
      if (d>best) {best=d;index=k}
    }
    if (index!==undefined) work.push({i,j,index,best})
  }
  add(...kept)
  while (work.length && kept.length<MAX) {
    let top=0
    for (let k=1;k<work.length;k++) if (work[k].best>work[top].best) top=k
    const {i,j,index}=work.splice(top,1)[0]
    kept.push(index)
    add(i,index);add(index,j)
  }
  return kept.sort((a,b)=>a-b).map(i=>points[i])
}

function line(g,x,y,X,Y,col,width=1) {
  g.beginPath();g.moveTo(x,y);g.lineTo(X,Y)
  g.strokeStyle=col;g.lineWidth=width;g.stroke()
}
function dot(g,x,y,r,fill,stroke,width=1) {
  g.beginPath();g.arc(x,y,r,0,TAU)
  if (fill) {g.fillStyle=fill;g.fill()}
  if (stroke) {g.strokeStyle=stroke;g.lineWidth=width;g.stroke()}
}
function label(g,str,x,y,col,align='center',size=12) {
  g.fillStyle=col;g.textAlign=align;g.textBaseline='middle'
  g.font='500 '+size+'px '+face
  g.fillText(str,x,y)
}
function gridUnit(scale) {
  const desired=50/scale, base=10**Math.floor(Math.log10(desired))
  return base*(desired/base<1.5 ? 1 : desired/base<3.5 ? 2 : desired/base<7 ? 5 : 10)
}
function grid(g,v,t,state) {
  const {w,h,cx,cy,s,r}=v
  const unit=gridUnit(s), pitch=unit*s
  g.fillStyle=t.paper;g.fillRect(0,0,w,h)
  g.save()
  g.translate(cx,cy)
  g.lineWidth=.8
  for (const major of [false,true]) {
    const step=pitch/5
    g.strokeStyle=t.line
    g.globalAlpha=major ? .7 : .23
    g.beginPath()
    const nx=Math.ceil(w/2/step), ny=Math.ceil(Math.max(cy,h-cy)/step)
    for(let i=-nx;i<=nx;i++) if((i%5===0)===major) {
      g.moveTo(i*step,-cy);g.lineTo(i*step,h-cy)
    }
    for(let i=-ny;i<=ny;i++) if((i%5===0)===major) {
      g.moveTo(-cx,i*step);g.lineTo(w-cx,i*step)
    }
    g.stroke()
  }
  g.globalAlpha=.6
  line(g,-cx,0,w-cx,0,t.rule)
  line(g,0,-cy,0,h-cy,t.rule)
  g.globalAlpha=1
  if (LIMIT*s<Math.max(cx,cy)) {
    g.strokeStyle=t.rule;g.setLineDash([5,4])
    g.strokeRect(-LIMIT*s,-LIMIT*s,2*LIMIT*s,2*LIMIT*s)
    g.setLineDash([])
  }
  dot(g,0,0,r,null,t.rule)
  for (let i=0;i<360;i+=5) {
    const x=Math.sin(i*RAD),y=-Math.cos(i*RAD), len=i%30?3:7
    const major=i%90===0
    line(g,(r-len)*x,(r-len)*y,r*x,r*y,major?t.ink:t.rule,major?1.6:1)
    const delta=Math.abs(wrap(i-state.angle+180)-180)
    if (major && delta>10) {
      const px=x*(r+22),py=y*(r+14)
      g.fillStyle=t.paper;g.fillRect(px-15,py-8,30,16)
      label(g,i+'°',px,py,t.soft)
    }
  }
  g.restore()
  const left=w>450?21:12
  const metres=unit<.1?round(unit*100)+' cm':round(unit)+' m'
  label(g,metres,left,20,t.ink,'left',13)
  line(g,left,33,left+pitch,33,t.soft,1.4)
  for (const x of [left,left+pitch]) line(g,x,29,x,37,t.soft,1.4)
  label(g,'Radar '+round(wrap(state.angle))+'°',w-left,20,t.apart[1],'right',13)
}

// In this local frame the sensor sits at (0,−r). The two dashed lines
// are the nearest and farthest projected positions of the actual outline.
function projections(g,v,state,t) {
  if(!state.points.length) return
  const angle=state.angle*RAD,sa=Math.sin(angle),ca=Math.cos(angle)
  const {cx,cy,r,s}=v, orange=t.apart[1]
  let near=-Infinity,far=Infinity,xmax=-Infinity,xmin=Infinity
  for (const [x,y] of state.points) {
    const a=s*(x*sa+y*ca), b=s*(x*ca-y*sa)
    near=Math.max(a,near);far=Math.min(a,far)
    xmax=Math.max(xmax,b);xmin=Math.min(xmin,b)
  }
  g.save()
  g.translate(cx,cy);g.rotate(angle)
  g.setLineDash([5,5]);g.globalAlpha=.66
  const span=Math.max(22,r*.24)
  for(const y of [-near,-far]) line(g,Math.min(xmin-15,-span),y,Math.max(xmax+15,span),y,orange)
  g.setLineDash([])
  const to=-near-8, from=-r+18
  if (to>from+6) {
    line(g,0,from,0,to,orange,1.35)
    for (const x of [-4,4]) line(g,x,to-6,0,to,orange,1.5)
    const width=clamp((to-from)*.8,8,36)
    for (let i=1;i<=3;i++) {
      g.globalAlpha=.18+.13*i
      const y=from+(to-from-5)*i/4
      line(g,-width,y,width,y,orange,1.3)
    }
  }
  g.restore()
}
function sensor(g,v,t,state,hot) {
  const {cx,cy,r}=v,a=state.angle*RAD,col=t.apart[1]
  g.save()
  g.translate(cx+r*Math.sin(a),cy-r*Math.cos(a))
  g.rotate(a)
  g.globalAlpha=.18
  dot(g,0,0,hot?23:19,col)
  g.globalAlpha=1
  dot(g,0,0,hot?15:13,t.paper,col,1.8)
  dot(g,0,-5,2.2,col)
  for (const radius of [6,10]) {
    g.beginPath();g.arc(0,-5,radius,.28*Math.PI,.72*Math.PI)
    g.lineWidth=1.8;g.strokeStyle=col;g.stroke()
  }
  g.restore()
}

// Faint registration lines help identify the unedited silhouettes.
// They are decoration only and never become scattering edges.
function details(g,v,t,points) {
  const kind=['car','boat','plane'].find(k=>profiles[k].length===points.length &&
    profiles[k].every(([x,y],i)=>distance([x,y],points[i])<1e-4))
  if (!kind) return
  const blue=t.apart[0]
  g.save()
  g.translate(v.cx,v.cy);g.scale(v.s,-v.s)
  g.lineWidth=1/v.s;g.strokeStyle=blue;g.fillStyle=blue
  g.globalAlpha=.5
  function contour(half,solid=false) {
    g.beginPath()
    for (const [x,y] of mirror(half))g.lineTo(x,y)
    g.closePath();g.stroke()
    if(solid) {g.globalAlpha=.12;g.fill();g.globalAlpha=.5}
  }
  if(kind==='car') {
    contour([[.48,.56],[.98,.74],[1.08,.46],[1.11,0]],true)
    contour([[-1.18,.54],[-1.64,.71],[-1.75,.46]],true)
    for(const side of [1,-1]) {
      g.save();g.scale(1,side)
      g.beginPath();g.moveTo(.94,.81);g.lineTo(.46,.64);g.lineTo(-1.12,.64);g.lineTo(-1.57,.81);g.closePath();g.stroke()
      line(g,-.38,.64,-.38,.81,blue,1/v.s)
      line(g,2.17,.62,1.89,.78,blue,2/v.s)
      line(g,-2.14,.47,-2.04,.77,blue,2/v.s)
      g.restore()
    }
  } else if(kind==='boat') {
    contour([[14.6,0],[10.4,2.35],[6.8,3.42],[-12.8,3.42],[-14.2,2.65]])
    contour([[7.7,0],[6.6,2.5],[-3.3,2.8],[-5.3,2.1]],true)
    contour([[3.5,0],[3,1.78],[-1.75,1.8]])
    g.strokeRect(-11,-2.6,4.6,5.2)
    line(g,-16.3,-2.92,-16.3,2.92,blue,1/v.s)
  } else {
    contour([[17.2,0],[16.66,1.25],[16.23,1.22],[16.65,0]],true)
    for (const side of [1,-1]) {
      line(g,3.65,4.96*side,3.65,7.03*side,blue,1/v.s)
      line(g,4.6,1.93*side,-5.3,1.93*side,blue,1/v.s)
      line(g,-.6,2.1*side,-3.84,16.8*side,blue,1/v.s)
      for(let i=0;i<27;i++) dot(g,14-i*.9,1.5*side,.075,blue)
    }
    line(g,-18.4,0,-11,0,blue,1.6/v.s)
  }
  g.restore()
}

function outline(g,v,t,state,hover) {
  const blue=t.apart[0], points=state.points, n=points.length
  if (!n) {
    label(g,'Draw an outline',v.cx,v.cy-10,t.ink,'center',16)
    label(g,'Drag a stroke or tap to place points',v.cx,v.cy+14,t.soft)
    return
  }
  g.save()
  g.lineJoin='round';g.lineCap='round'
  g.beginPath()
  for(const [x,y] of points)g.lineTo(v.cx+x*v.s,v.cy-y*v.s)
  if (state.closed && n>=3) {
    g.closePath()
    g.fillStyle=blue;g.globalAlpha=t.light ? .1 : .14;g.fill('evenodd')
    g.globalAlpha=1
  }
  g.strokeStyle=blue;g.lineWidth=1.8;g.stroke()
  if (state.closed) details(g,v,t,points)
  const erase=state.tool==='erase'
  for(let i=0;i<n;i++) {
    const [x,y]=points[i],px=v.cx+v.s*x,py=v.cy-v.s*y
    const hot=hover?.kind==='point'&&hover.i===i
    const selected=i===state.selected && state.tool!=='draw'
    const colour=erase&&hot?t.apart[1]:blue
    if(selected||hot||n===1) {
      dot(g,px,py,5.2,t.paper,colour,1.7)
      dot(g,px,py,2.3,colour)
      if (hot&&erase) {
        dot(g,px,py,6.4,t.paper,colour,1.5)
        line(g,px-3,py,px+3,py,colour,1.9)
      }
    } else if(state.tool!=='draw' || (!state.closed && (i===0||i===n-1))) {
      dot(g,px,py,n>40?2.15:2.9,t.paper,blue,1.15)
    }
  }
  if(hover?.kind==='edge') {
    const [x,y]=hover.p
    dot(g,x,y,6.7,t.paper,blue,1.5)
    line(g,x-3,y,x+3,y,blue,1.5);line(g,x,y-3,x,y+3,blue,1.5)
  }
  g.restore()
}

export function createShape(canvas,onChange,onBeforeEdit) {
  const g=canvas.getContext('2d')
  let state, theme, view, gesture, hover, extent, zoomFactor=1, lastPoints
  canvas.tabIndex=0;canvas.style.touchAction='none'

  function render() {
    if(!view||!state) return
    grid(g,view,theme,state)
    projections(g,view,state,theme)
    outline(g,view,theme,state,hover)
    sensor(g,view,theme,state,hover?.kind==='sensor'||gesture?.kind==='sensor')
  }
  function draw(next,t=theme) {
    if (!gesture && (next!==state || lastPoints!==next.points)) {
      extent=undefined;zoomFactor=1;hover=null
    }
    lastPoints=next.points
    state=next;theme=t
    const {width:w,height:h}=canvas.getBoundingClientRect()
    if (!w||!h||!t) return
    const dpr=Math.min(2.5,globalThis.devicePixelRatio||1)
    const width=Math.round(w*dpr),height=Math.round(h*dpr)
    if (canvas.width!==width || canvas.height!==height) {
      canvas.width=width;canvas.height=height
    }
    g.setTransform(width/w,0,0,height/h,0,0)
    const extra=w>h+260 ? 0 : (w>=480?36:0)
    const r=Math.max(24,Math.min(w/2-38,(h-extra)/2-29))
    if(!extent) {
      const largest=Math.max(0,...state.points.map(([x,y])=>Math.hypot(x,y)))
      extent=largest>0?Math.max(.5,largest*1.28):8
    }
    view={w,h,cx:w/2,cy:(h-extra)/2,r,s:r*zoomFactor/extent}
    canvas.style.cursor=gesture?'grabbing':state.tool==='draw'?'crosshair':'default'
    const message='Target outline with '+state.points.length+' vertices. Radar bearing '+round(state.angle)+
      ' degrees. Drag the radar around the dial. Use the arrow keys to move the selected vertex.'
    if(canvas.getAttribute('aria-label')!==message)canvas.setAttribute('aria-label',message)
    render()
  }
  function reset() {
    gesture=null;hover=null;zoomFactor=1;extent=undefined
    if(state)draw(state)
  }
  function zoom(factor) {
    zoomFactor=clamp(zoomFactor*factor,.15,10)
    if(state)draw(state)
  }
  function screen([x,y]) {return [view.cx+x*view.s,view.cy-y*view.s]}
  function bounded(x,y) {return [round(clamp(x,-LIMIT,LIMIT)),round(clamp(y,-LIMIT,LIMIT))]}
  function world([x,y]) {return bounded((x-view.cx)/view.s,(view.cy-y)/view.s)}
  function locate(e) {
    const rect=canvas.getBoundingClientRect()
    return [e.clientX-rect.left,e.clientY-rect.top]
  }
  function hit(p,touch) {
    const {cx,cy,r}=view
    const a=state.angle*RAD
    if(distance(p,[cx+r*Math.sin(a),cy-r*Math.cos(a)])<(touch?22:16))return {kind:'sensor'}
    const points=state.points.map(screen), n=points.length
    let best=touch?16:8,result=null
    if(state.tool!=='draw') {
      for (let i=0;i<n;i++) {
        const d=distance(p,points[i])
        if(d<best){best=d;result={kind:'point',i}}
      }
      if(result)return result
      if(state.tool==='edit' && n<MAX) {
        const length=state.closed&&n>2?n:n-1
        for(let i=0;i<length;i++) {
          const edge=nearestOnSegment(p,points[i],points[(i+1)%n])
          const d=distance(p,edge)
          if(d<best){best=d;result={kind:'edge',i:i+1,p:edge}}
        }
        if(result)return result
      }
    }
    if(Math.abs(distance(p,[cx,cy])-r)<(touch?12:7) && state.tool==='edit')return {kind:'sensor'}
    return state.tool==='draw'?{kind:'draw'}:null
  }
  function before() {
    if (!gesture.changed) {onBeforeEdit();gesture.changed=true}
  }
  function change() {
    lastPoints=state.points
    onChange()
  }
  function remove(i) {
    state.points.splice(i,1)
    state.selected=clamp(state.selected-(i<state.selected?1:0),0,Math.max(0,state.points.length-1))
  }
  function stroke(commit=false) {
    const draft=simplify(gesture.raw,1.35/view.s)
    if (state.closed && draft.length>3 && distance(draft[0],draft.at(-1))<4/view.s)draft.pop()
    if (commit && draft.length>1 && distance(draft[0],draft.at(-1))<1e-6 && state.closed)draft.pop()
    state.points=draft
    state.selected=draft.length-1
    change()
  }
  function move(p,touch) {
    const drag=gesture
    if(drag.kind==='sensor') {
      const x=p[0]-view.cx,y=view.cy-p[1]
      if(Math.hypot(x,y)<12)return
      const next=wrap(Math.round(Math.atan2(x,y)/RAD))
      if(next!==state.angle){before();state.angle=next;change()}
    } else if(drag.kind==='point') {
      const old=state.points[drag.i]
      if(!old)return
      const q=world([p[0]+drag.dx,p[1]+drag.dy])
      if(distance(old,q)>.0001) {
        before();state.points[drag.i]=q;change()
      }
    } else if(drag.kind==='erase') {
      const item=hit(p,touch)
      if(item?.kind==='point'){before();remove(item.i);change()}
    } else if(drag.kind==='draw') {
      const q=world(p)
      if(!drag.changed && distance(drag.start,p)<3)return
      if(distance(q,drag.raw.at(-1))*view.s<1.1)return
      before()
      drag.raw.push(q)
      if(drag.raw.length>1400)drag.raw=simplify(drag.raw,.65/view.s)
      stroke()
    }
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!view||gesture||e.button!==0)return
    const p=locate(e), touch=e.pointerType==='touch'
    const item=hit(p,touch)
    if(!item)return
    hover=null
    canvas.setPointerCapture(e.pointerId)
    gesture={id:e.pointerId,kind:item.kind,i:item.i,start:p}
    if(item.kind==='draw')gesture.raw=[world(p)]
    else if(item.kind==='sensor')move(p,touch)
    else if(state.tool==='erase') {
      gesture.kind='erase'
      move(p,touch)
    } else {
      if(item.kind==='edge') {
        before()
        state.points.splice(item.i,0,world(item.p))
        gesture.kind='point'
      }
      const q=screen(state.points[item.i])
      gesture.dx=q[0]-p[0];gesture.dy=q[1]-p[1]
      state.selected=item.i
      change()
    }
    canvas.style.cursor=item.kind==='draw'?'crosshair':'grabbing'
  })
  canvas.addEventListener('pointermove',e=>{
    if(!view)return
    const touch=e.pointerType==='touch',p=locate(e)
    if(gesture) {
      if(e.pointerId===gesture.id)move(p,touch)
      return
    }
    hover=hit(p,touch)
    canvas.style.cursor=hover?.kind==='sensor'?'grab':state.tool==='draw'||hover?.kind==='edge'?'crosshair':
      hover?.kind==='point'?(state.tool==='erase'?'pointer':'grab'):'default'
    render()
  })
  function finish(e) {
    if(!gesture||e.pointerId!==gesture.id)return
    if(gesture.kind==='draw' && e.type==='pointerup') {
      move(locate(e),e.pointerType==='touch')
      if(gesture.changed)stroke(true)
      else if(state.points.length<MAX) {
        const next=gesture.raw[0]
        if(!state.points.some(q=>distance(q,next)<1e-6)) {
          before()
          state.selected=state.points.push(next)-1
          change()
        }
      }
    }
    gesture=null
    canvas.style.cursor=state.tool==='draw'?'crosshair':'default'
    render()
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,finish)
  canvas.addEventListener('pointerleave',()=>{hover=null;if(!gesture)render()})
  canvas.addEventListener('keydown',e=>{
    if(!state||gesture||e.altKey||e.ctrlKey||e.metaKey)return
    const i=state.selected,point=state.points[i]
    if(!point)return
    const vector={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key]
    if(vector) {
      const step=e.shiftKey ? .1 : .01
      const next=bounded(point[0]+vector[0]*step,point[1]+vector[1]*step)
      if(distance(point,next)>1e-6){onBeforeEdit();state.points[i]=next;change()}
    } else if(e.key==='Delete'||e.key==='Backspace') {
      onBeforeEdit();remove(i);change()
    } else return
    e.preventDefault();e.stopPropagation()
  })
  return {draw,reset,zoom}
}

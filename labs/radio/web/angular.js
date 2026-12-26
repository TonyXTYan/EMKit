import {SANS} from './kit/style.js'

// Fixed drawing coordinates keep the graph live while the surrounding layout
// is hidden or changing size. The browser scales the SVG into its grid cell.
// Use the same geometry and colours for the downloaded PNG.
const width=204,height=176,radius=63
const rad=Math.PI/180
function point(angle,length){
  const a=angle*rad
  return [+(length*Math.sin(a)).toFixed(3),+(-length*Math.cos(a)).toFixed(3)]
}
const spokes=Array.from({length:8},(_,i)=>'M0,0L'+point(i*45,radius)).join('')
const bearings=Array.from({length:360},(_,i)=>point(i,radius))
const labels=[['0°',0,-78],['90°',82,0],['180°',0,78],['270°',-83,0]]
const fmt=v=>String(+v.toFixed(1))

export function angularChart(svg){
  svg.setAttribute('viewBox',[-width/2,-height/2,width,height].join(' '))
  svg.setAttribute('font-family',SANS)
  const nodes=[]
  function item(tag,attrs,label){
    const el=svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg',tag)
    for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value)
    if(label)el.textContent=label
    svg.append(el)
    nodes.push(el)
    return el
  }
  const change=(el,key,v)=>{
    if(el.getAttribute(key)!==String(v))el.setAttribute(key,v)
  }
  const rings=[.25,.5,.75,1].map(k=>item('circle',{r:radius*k,fill:'none'}))
  const axes=item('path',{d:spokes,fill:'none'})
  const text=(word,x,y)=>item('text',{x,y:y+5,'text-anchor':'middle','font-size':14},word)
  const ticks=labels.map(args=>text(...args))
  const envelope=item('path',{'fill-opacity':.22,'stroke-width':2.7,'stroke-linejoin':'round'})
  const ray=item('path',{'stroke-width':2,fill:'none'})
  const dot=item('circle',{r:5,'stroke-width':1.5})
  const empty=text('Draw a shape',0,0)
  let paper
  function render(s,response,t){
    paper=t.paper
    const blank=!s.radius&&s.points.length<2
    for(const [i,ring] of rings.entries())change(ring,'stroke',i===3?t.rule:t.line)
    change(axes,'stroke',t.line)
    for(const tick of ticks)change(tick,'fill',t.text)
    change(empty,'fill',t.ink)
    change(empty,'visibility',blank?'visible':'hidden')
    for(const item of [envelope,ray,dot])change(item,'visibility',blank?'hidden':'visible')
    change(svg,'aria-valuenow',fmt(s.angle))
    if(blank){
      change(svg,'aria-valuetext','Draw a shape to see its angular response')
      return
    }
    const values=bearings.map((_,a)=>response.aspect(a))
    const ref=s.radius?Math.max(...values,response.power,1e-12):1
    const fraction=response.power/ref
    let path=''
    for(let i=0;i<values.length;i++){
      const [x,y]=bearings[i],k=values[i]/ref
      path+=(i?'L':'M')+(x*k).toFixed(2)+','+(y*k).toFixed(2)
    }
    change(envelope,'d',path+'Z')
    change(envelope,'fill',t.apart[0])
    change(envelope,'stroke',t.apart[0])
    change(ray,'stroke',t.apart[1])
    change(ray,'d','M0,0L'+point(s.angle,radius))
    const [cx,cy]=point(s.angle,radius*fraction)
    change(dot,'cx',cx);change(dot,'cy',cy)
    change(dot,'fill',t.apart[1]);change(dot,'stroke',t.paper)
    change(svg,'aria-valuetext',fmt(s.angle)+' degrees, '+fmt(100*fraction)+(s.radius?'% of peak power':'% of broadside plate power'))
  }
  function snapshot(){
    const page=svg.ownerDocument.createElement('canvas')
    page.width=width*3;page.height=height*3
    const g=page.getContext('2d')
    g.scale(3,3);g.fillStyle=paper;g.fillRect(0,0,width,height)
    g.translate(width/2,height/2)
    g.lineJoin='round';g.textAlign='center';g.textBaseline='alphabetic'
    for(const el of nodes){
      const get=key=>el.getAttribute(key)
      if(get('visibility')==='hidden')continue
      g.fillStyle=get('fill')||paper
      if(el.localName==='text'){
        g.font=get('font-size')+'px '+SANS
        g.fillText(el.textContent,+get('x'),+get('y'))
        continue
      }
      const p=new Path2D(get('d')||'')
      if(el.localName==='circle')p.arc(+get('cx'),+get('cy'),+get('r'),0,2*Math.PI)
      if(get('fill')!=='none'){
        g.globalAlpha=+(get('fill-opacity')||1);g.fill(p);g.globalAlpha=1
      }
      g.lineWidth=+(get('stroke-width')||1);g.strokeStyle=get('stroke');g.stroke(p)
    }
    return page
  }
  return {render,snapshot}
}

import {analysisJob} from './analysis.js'
import {encode} from './board.js'
import {width,height,feedPoint,inset} from './fdtd.js'
import {drawPattern,pickPattern} from './far-draw.js'

const $=id=>document.getElementById(id)
const clamp=(x,l,h)=>Math.min(h,Math.max(l,x))
const wrap=angle=>(angle%360+360)%360
const db=power=>10*Math.log10(power)
const snap=angle=>Math.round(angle/5)*5
const directionIndex=(p,az,el)=>Math.round((el+90)*(p.nEl-1)/180)*p.nAz+Math.round(wrap(az)*p.nAz/360)%p.nAz
const bearing=(az,el)=>az+'° / '+el+'°'

// The thumbnail uses the same +y-up plan as the editor. The feed is a
// Yee node, whereas each copper pixel covers a full cell.
function drawBoardMap(board){
  const map=$('layout-map'),g=map.getContext('2d')
  const scale=map.width/width
  g.setTransform(scale,0,0,-scale,0,map.height)
  g.fillStyle='#174e49';g.fillRect(0,0,width,height)
  function sheet(mask,colour){
    g.fillStyle=colour
    mask?.forEach((metal,i)=>{if(metal)g.fillRect(i%width,Math.floor(i/width),1,1)})
  }
  if(!board.ground)sheet(board.back,'#498bae')
  for(const mask of board.inner??[])sheet(mask,'#a786c8')
  sheet(board.metal,'#f0ae67')
  g.fillStyle='#061829'
  board.vias?.forEach((via,i)=>{if(via)g.fillRect(i%width-.5,Math.floor(i/width)-.5,1,1)})
  g.fillStyle='#fff';g.strokeStyle='#002434';g.lineWidth=.8
  g.beginPath();g.arc(...feedPoint(board).map(v=>v-inset),1.8,0,2*Math.PI);g.fill();g.stroke()
  $('loading-map').getContext('2d').drawImage(map,0,0)
}

// Polar angle measured clockwise from the top. Keep a fixed orientation
// when selecting the opposite half of an elevation cut.
function onCut({cut,az,el},angle){
  if(cut==='az')return {az:angle,el}
  return {az:az%180+(angle>180?180:0),el:Math.abs(angle-180)-90}
}

function polarPlot(canvas,p,sel) {
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const dpr=Math.min(2,devicePixelRatio||1)
  canvas.width=w*dpr;canvas.height=h*dpr
  const g=canvas.getContext('2d'),r=Math.min(h/2-22,w/2-36)
  if(r<=0)return
  const style=getComputedStyle(canvas), colour=k=>style.getPropertyValue('--'+k)
  g.scale(dpr,dpr);g.translate(w/2,h/2)
  function point(angle,radius){
    const t=angle*Math.PI/180
    return [Math.sin(t)*radius,-Math.cos(t)*radius]
  }
  g.strokeStyle=colour('line')
  g.beginPath()
  for(let i=1;i<=3;i++){g.moveTo(i*r/3,0);g.arc(0,0,i*r/3,0,2*Math.PI)}
  for(let i=0;i<360;i+=30){g.moveTo(0,0);g.lineTo(...point(i,r))}
  g.stroke()
  const radius=(az,el)=>r*Math.max(0,1+db(p.power[directionIndex(p,az,el)])/30)
  g.beginPath()
  for(let i=0;i<360;i+=5) {
    const {az,el}=onCut(sel,i)
    g.lineTo(...point(i,radius(az,el)))
  }
  g.closePath()
  g.fillStyle=g.strokeStyle=colour('kit')
  g.globalAlpha=.14;g.fill();g.globalAlpha=1;g.lineWidth=2;g.stroke()
  const vertical=sel.cut==='el', base=sel.az%180
  const labels=vertical?['+z',base+'°','−z',base+180+'°']:['0°','90°','180°','270°']
  g.textBaseline='middle';g.textAlign='center';g.font='12px ui-monospace,monospace'
  g.fillStyle=colour('text')
  labels.forEach((s,i)=>g.fillText(s,...point(i*90,r+(i%2?19:12))))
  g.textAlign='left';g.fillStyle=colour('soft');g.font='11px ui-monospace,monospace'
  g.fillText('0 dB',-w/2+10,12-h/2)
  if(r>50)for(const level of [10,20])g.fillText('−'+level,...point(45,r*(1-level/30)))
  const t=vertical?(sel.az<180?90-sel.el:270+sel.el):sel.az
  g.beginPath();g.moveTo(0,0);g.lineTo(...point(t,r))
  g.strokeStyle=colour('drive');g.lineWidth=1;g.stroke()
  g.beginPath();g.arc(...point(t,radius(sel.az,sel.el)),4,0,2*Math.PI)
  g.fillStyle=colour('drive');g.fill();g.strokeStyle=colour('paper');g.stroke()
}

function sphereCSV(p,frequency,cycles){
  const rows=['frequency_GHz,cycles,azimuth_deg,elevation_deg,relative_power,relative_dB,directivity_dBi,axial_ratio_dB']
  for(let e=0;e<p.nEl;e++)for(let a=0;a<p.nAz;a++){
    const i=e*p.nAz+a, power=p.power[i]
    rows.push([frequency,cycles,360*a/p.nAz,180*e/(p.nEl-1)-90,power,
      power?db(power):'',power?db(power*p.directivity):'',power>1e-10?2*db(p.axialRatio[i]):''].join(','))
  }
  return rows.join('\n')+'\n'
}

export function createFarView(save) {
  const canvas=$('radiation'),polar=$('polar'),length=$('cycles')
  const param=new URL(location.href).searchParams.get('cycles')
  if(['10','20','40'].includes(param))length.value=param
  const home={yaw:-.5,pitch:.54,zoom:1,dragging:false}
  const camera={...home},sel={az:0,el:0,cut:'el'}
  let board,pattern,drag,frame,work,complete,preview
  function render(){
    if(!pattern||!board)return
    drawPattern(canvas,pattern,camera,sel)
    if(camera.dragging)return
    polarPlot(polar,pattern,sel)
    const {az,el}=sel
    const i=directionIndex(pattern,az,el), power=pattern.power[i]
    const ratio=2*db(pattern.axialRatio[i])
    for(const id of ['az','el']){
      $(id).value=sel[id]
      $(id+'-val').textContent=sel[id]+'°'
    }
    $('bench-direction').textContent=bearing(az,el)+' · '+(power ? db(power).toFixed(1)+' dB' : 'Null')
    $('db').textContent=power ? db(power).toFixed(1)+' dB' : 'Null'
    $('direction-d').textContent=power ? db(power*pattern.directivity).toFixed(1)+' dBi' : 'Null'
    $('ar').textContent=power<=1e-10?'—':ratio>60?'>60 dB':ratio.toFixed(1)+' dB'
  }
  function draw(){
    if(!frame)frame=requestAnimationFrame(()=>{frame=null;render()})
  }
  function select({az,el}){
    sel.az=wrap(snap(az));sel.el=clamp(snap(el),-90,90)
    draw()
  }
  function peak(){
    select({az:pattern.peakAz,el:pattern.peakEl})
  }
  function controls(){
    $('far-readings').hidden=work||!complete
    $('csv').disabled=$('png').disabled=!work&&!!board&&!complete
    $('sphere-csv').disabled=$('sphere-png').disabled=!complete
    $('far-tools').hidden=!pattern
  }
  const job=analysisJob(new URL('./far-worker.js',import.meta.url),result=>{
    const bar=$('far-bar'),status=$('far-status'),detail=$('far-detail'),refine=$('far-refine')
    if(result.reset||result.error){
      complete=false
      preview=false
      drag=null;camera.dragging=false
      // Hold the previous shape during a stroke, with explicit provenance.
      if(!work||result.error)pattern=null
      refine.hidden=!pattern
      refine.textContent='Previous layout · updating'
      $('far-progress').hidden=!!pattern
      $('retry').hidden=!result.error
      bar.hidden=!!result.error;bar.value=0
      status.textContent=result.error?'Far field unavailable':'Starting 3D solve…'
      detail.textContent=result.error||board.frequency.toFixed(2)+' GHz · '+length.value+' cycles'
      $('far-directivity').textContent=''
      if(!work)$('engine').textContent=result.error?'Calculation stopped':'3D far field · '+length.value+' cycles'
      controls()
      return
    }
    if(!work)$('engine').textContent=result.backend+' · 3D far field'
    if(result.pattern||result.preview){
      const first=!preview
      pattern=result.pattern||result.preview
      complete=!!result.pattern
      preview=!complete
      $('far-progress').hidden=true
      $('far-directivity').textContent='Peak D '+db(pattern.directivity).toFixed(1)+' dBi'
      $('far-peak').textContent=bearing(pattern.peakAz,pattern.peakEl)
      refine.hidden=complete
      controls()
      if(first||!drag)peak()
      draw()
    }
    if(!complete){
      const percent=Math.round(result.progress*100)+'%'
      bar.value=result.progress
      status.textContent=result.stage||'Sampling E and H'
      detail.textContent=length.value+' cycles · '+percent
      refine.textContent=(preview?'Preview':'Previous layout')+' · '+percent
    }
  })
  function show(b,bench=false,drawing=false){
    const wasWorkbench=work
    work=bench
    board=b
    $('near-view').hidden=$('near-settings').hidden=!!b&&!bench
    $('near-readings').hidden=!!b
    $('far-view').hidden=$('far-settings').hidden=!b
    $('csv').textContent=b&&!bench?'Download far-field CSV':'Download trace CSV'
    $('png').textContent=b&&!bench?'Save pattern image':'Save field image'
    if(!board){
      job.stop();pattern=null;complete=false;drag=null;camera.dragging=false
      controls()
      $('far-readings').hidden=true
      return
    }
    if(wasWorkbench&&!work&&!complete){
      // A previous layout must never masquerade as a standalone solution.
      if(!preview){pattern=null;$('far-progress').hidden=false}
    }
    const key=encode({...board,probe:[1,1],level:0})+length.value
    drawBoardMap(board)
    $('far-frequency').textContent=board.frequency.toFixed(2)+' GHz'
    job.submit({board:structuredClone(board),cycles:+length.value,progressive:bench},key,drawing)
    controls()
    draw()
  }
  length.onchange=()=>show(board,work)
  $('retry').onclick=()=>{job.stop();show(board,work)}
  $('peak').onclick=peak
  for(const button of $('cuts').querySelectorAll('button'))button.onclick=()=>{
    sel.cut=button.dataset.cut
    for(const item of $('cuts').querySelectorAll('button'))item.setAttribute('aria-pressed',String(item===button))
    if(sel.cut==='az')sel.el=0
    draw()
  }
  for(const id of ['az','el'])$(id).oninput=e=>{sel[id]=+e.target.value;draw()}
  function zoom(factor){camera.zoom=clamp(camera.zoom*factor,.55,2.5);draw()}
  $('far-in').onclick=()=>zoom(1.18)
  $('far-out').onclick=()=>zoom(1/1.18)
  $('far-centre').onclick=()=>{Object.assign(camera,home);draw()}
  canvas.onkeydown=e=>{
    const delta={ArrowRight:[5,0],ArrowLeft:[-5,0],ArrowDown:[0,-5],ArrowUp:[0,5]}[e.key]
    if(delta){e.preventDefault();select({az:sel.az+delta[0],el:sel.el+delta[1]})}
  }
  canvas.onpointerdown=e=>{
    if(e.button!==0||drag||!pattern)return
    canvas.setPointerCapture(e.pointerId)
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,...camera}
  }
  canvas.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(!camera.dragging&&Math.hypot(dx,dy)<4)return
    camera.dragging=true
    camera.yaw=drag.yaw+.009*dx;camera.pitch=clamp(drag.pitch+.008*dy,-1.57,1.57)
    draw()
  }
  canvas.onpointerup=e=>{
    if(!camera.dragging&&drag?.id===e.pointerId){
      const rect=canvas.getBoundingClientRect()
      const point=pickPattern(canvas,e.clientX-rect.left,e.clientY-rect.top)
      if(point)select(point)
    }
  }
  canvas.onlostpointercapture=e=>{
    if(drag?.id!==e.pointerId)return
    drag=null;camera.dragging=false;draw()
  }
  polar.onpointerdown=e=>{polar.setPointerCapture(e.pointerId);pointOnPlot(e)}
  polar.onpointermove=e=>{if(polar.hasPointerCapture(e.pointerId))pointOnPlot(e)}
  function pointOnPlot(e){
    const rect=polar.getBoundingClientRect()
    const angle=Math.atan2(e.clientX-rect.left-rect.width/2,rect.top+rect.height/2-e.clientY)
    select(onCut(sel,wrap(snap(angle*180/Math.PI))))
  }
  new ResizeObserver(draw).observe(canvas)
  new ResizeObserver(draw).observe(polar)
  return {show,redraw:draw,
    csv:()=>save('far-field.csv',new Blob([sphereCSV(pattern,board.frequency,length.value)],{type:'text/csv'})),
    png:()=>{
      const copy=document.createElement('canvas')
      copy.width=canvas.width;copy.height=canvas.height
      const g=copy.getContext('2d')
      g.drawImage(canvas,0,0)
      g.scale(copy.width/canvas.clientWidth,copy.height/canvas.clientHeight)
      g.fillStyle='#d6e5ee';g.font='12px monospace'
      g.fillText($('far-frequency').textContent+' · '+length.value+' cycles',12,23)
      g.textAlign='right'
      g.fillText($('far-directivity').textContent,canvas.clientWidth-12,23)
      g.fillText(bearing(sel.az,sel.el)+' · '+$('db').textContent,canvas.clientWidth-12,canvas.clientHeight-12)
      copy.toBlob(blob=>save('far-field.png',blob))
    }}
}

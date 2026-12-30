import {createSweep} from './sweep.js'
import {icon,icons} from '../icons.js'
import {appearance,reduced} from '../appearance.js'
import {preset,designs,encode,decode,stroke,layerMask,setLayers} from './board.js'
import {nx,ny,nz,inset,width,height,cell,dt,C,at} from './fdtd.js'
import {createDisplay,drawScope} from './draw.js'
import {createFarView} from './far-view.js'

const $=id=>document.getElementById(id)
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi))
const canvas=$('board'),display=createDisplay(canvas)
const far=createFarView(save)
const sweep=createSweep(save,freq=>change(()=>b.frequency=freq))
const ui={work:false,layer:'top',tool:'',view:'orbit',brush:0,show:true,limit:10**1.4,cursor:null,editing:false}
let timer
function notify(text){
  clearTimeout(timer)
  $('notice').textContent=text
  $('notice').hidden=false
  timer=setTimeout(()=>$('notice').hidden=true,3300)
}
function initial(){
  const name=new URL(location.href).searchParams.get('design')
  try{
    if(location.hash.startsWith('#board='))return decode(decodeURIComponent(location.hash.slice(7)))
    if(name)return preset(name)
  }catch{notify('Invalid board link. Loaded the patch pair.')}
  return preset()
}
let b=initial(),playing=!reduced,steps=0,data=null
let revision=0,dirty=true,busy=false,pausedSteps=0,sliceDirty=false,sampling=0
const undo=[],redo=[],history=[]
let worker
function useLocalSolver(){
  worker?.terminate()
  worker=null
  busy=false
  restart()
  notify('Module workers unavailable. Running the solver on this page.')
}
let frame=0
function redraw(){
  display.draw(b,ui,data)
  if(!ui.work)drawScope($('scope'),history,steps)
  $('clock').textContent=(steps*dt*1e9).toFixed(3)+' ns'
  const value=data?.xy[at(...b.probe)]??0
  $('reading').textContent=(Math.abs(value)<.001&&value!==0?value.toExponential(2):value.toFixed(3))+' V/m'
  $('bench-probe').textContent='Probe '+$('reading').textContent
}
function request(){
  if(!frame)frame=requestAnimationFrame(()=>{
    frame=0
    if(ui.view==='far')return
    redraw()
    if(busy||(ui.editing&&!ui.work)||(!dirty&&!sliceDirty&&!playing&&!pausedSteps))return
    const rate=ui.editing&&ui.work&&ui.tool!=='probe'?16:Number($('rate').value)
    const count=playing?rate:Math.min(16,pausedSteps)
    pausedSteps-=Math.min(pausedSteps,count)
    busy=true
    const msg={id:revision,board:dirty?b:null,level:b.level,probe:b.probe,count,sampling}
    if(worker)worker.postMessage(msg)
    else {
      const copy=structuredClone(msg)
      import('./worker.js').then(m=>m.update(copy)).then(receive).catch(e=>failed(e.message))
    }
    dirty=false;sliceDirty=false
  })
}
function failed(message){
  playing=false
  busy=false
  $('engine').textContent='Solver stopped'
  notify(message)
  playback()
}
function receive(result){
  busy=false
  if(result.id!==revision){request();return}
  if(result.error){failed(result.error);return}
  if(result.reset){history.length=0;notify('GPU unavailable. Rewound the simulation on the CPU.')}
  steps=result.steps
  if(result.sampling===sampling){
    data=result
    history.push(...result.signals)
    if(history.length>1024)history.splice(0,history.length-1024)
  }
  if(ui.view!=='far')$('engine').textContent=result.backend+' · '+(b.volume?'3D Yee':'2D TMz')
  if(b.pulse&&steps*dt*b.frequency*1e9>=10&&playing){
    playing=false
    playback()
  }
  request()
}
function analyse(drawing=false){
  if(ui.work||ui.view==='far')far.show(b,ui.work,drawing)
  if(ui.work)sweep.show(b,drawing)
}
function restart(){
  revision++;dirty=true;steps=0;pausedSteps=0;history.length=0;data=null
  display.invalidate()
  analyse(ui.editing)
  request()
}
function resample(){
  sampling++;sliceDirty=true;history.length=0;data=null
  request()
}
function playback(){
  $('run').innerHTML=icon(playing?'pause':'play')
  $('run').title=playing?'Pause (Space)':'Play (Space)'
  $('run').setAttribute('aria-label',playing?'Pause':'Play')
  $('status').textContent=ui.work&&ui.editing?'Editing':playing?'Running':'Paused'
}
function pressed(parent,attr,value){
  for(const btn of $(parent).querySelectorAll('button[data-'+attr+']')){
    btn.setAttribute('aria-pressed',String(btn.dataset[attr]===String(value)))
  }
}
function selectView(view,tool=''){
  if(!b.volume)view='plan'
  if(ui.view==='far'&&view!=='far')$('engine').textContent=data?.backend?data.backend+' · 3D Yee':'Starting solver…'
  ui.work=view==='work'
  ui.view=ui.work?'plan':view
  ui.tool=ui.view==='plan'?tool||'copper':''
  document.querySelector('.board-stage').classList.toggle('work',ui.work)
  for(const id of ['sphere-png','sphere-csv','port-csv'])$(id).hidden=!ui.work
  far.show(ui.work||view==='far'?b:null,ui.work)
  sweep.show(ui.work?b:null)
  ui.cursor=null
  display.camera.zoom=1
  pressed('views','view',view)
  pressed('tools','tool',ui.tool)
  $('brush').disabled=ui.layer==='via'||!['copper','erase'].includes(ui.tool)
  canvas.style.cursor=view==='orbit'?'grab':view==='section'?'default':'crosshair'
  $('hint').textContent=view==='orbit'?'Drag to orbit':view==='section'?'Vertical cut through the probe':
    ({copper:'Drag to lay copper',erase:'Drag to remove copper',probe:'Tap to sample the field',feed:'Tap the board to move the feed'})[ui.tool]
  request()
}
function updateHistory(){
  $('undo').disabled=!undo.length
  $('redo').disabled=!redo.length
}
function sync(){
  const custom=b.id==='empty'&&(b.back||b.inner||b.vias||b.metal.some(Boolean))
  $('preset').value=custom?'custom':b.id
  $('description').textContent=b.volume?'112 × 80 mm · 2 mm cells. Ideal conductors on a lossless board.':
    'The line feed snaps to the nearest open cell. Switch to 3D for far field.'
  $('grid').textContent=b.volume?nx+' × '+ny+' × '+nz:nx+' × '+ny
  $('stack').hidden=$('slice').hidden=!b.volume
  $('views').querySelectorAll('button').forEach(btn=>btn.hidden=!b.volume&&btn.dataset.view!=='plan')
  $('ground').checked=b.ground
  $('layer-row').hidden=!b.volume
  if(!b.volume||Number(ui.layer)>=b.layers)ui.layer='top'
  const masks=[['top','Top copper']]
  for(let i=b.layers-1;i>0;i--)masks.push([String(i),'Inner '+i])
  masks.push(['back','Bottom copper'],['via','Vias'])
  $('layer').replaceChildren(...masks.map(([value,name])=>new Option(name,value)))
  $('layer').value=ui.layer
  $('clear').title='Clear '+$('layer').selectedOptions[0].text.toLowerCase()
  pressed('solver','dim',b.volume?3:2)
  pressed('source','pulse',b.pulse?'yes':'no')
  for(const [id,value] of [['freq',b.frequency],['er',b.er],['layers',b.layers],['level',b.level]]){
    $(id).value=value
    setLabel(id)
  }
  $('dt').textContent=(dt*1e12).toFixed(2)+' ps'
  updateHistory()
}
function setLabel(id){
  const n=Number($(id).value)
  let label=n
  if(id==='freq'){
    label=n.toFixed(2)+' GHz'
    $('lambda').textContent=(C/(n*1e6)).toFixed(1)+' mm'
  }
  if(id==='er')label=n.toFixed(1)
  if(id==='layers'||id==='level')label=(n+(id==='level'?.5:0))*cell*1000+' mm'
  if(id==='gain'){
    ui.limit=10**n
    label=Number(ui.limit.toPrecision(3))
    $('low').textContent='−'+label
    $('high').textContent='+'+label
    label+=' V/m'
  }
  $(id+'-val').textContent=label
}
function commit(previous,probeOnly=false){
  if(previous===encode(b)){analyse();request();return}
  undo.push(previous)
  if(undo.length>60)undo.shift()
  redo.length=0
  sync()
  if(probeOnly)resample()
  else restart()
}
function change(fn,probeOnly=false){
  const previous=encode(b)
  fn()
  commit(previous,probeOnly)
}
function restore(from,to){
  if(!from.length||ui.editing)return
  to.push(encode(b));b=decode(from.pop())
  sync();selectView(ui.work?'work':ui.view,ui.tool);restart()
}
function load(board,view=ui.work?'work':ui.view==='far'?'far':'orbit'){
  ui.layer='top'
  const previous=encode(b)
  b=board
  if(previous!==encode(b)){
    undo.push(previous);if(undo.length>60)undo.shift()
    redo.length=0
  }
  sync()
  display.reset()
  selectView(view)
  restart()
}
function toggle(){
  if(!playing&&b.pulse&&steps*dt*b.frequency*1e9>=10)restart()
  playing=!playing;playback();request()
}

try{
  worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'})
  worker.onerror=e=>{e.preventDefault();useLocalSolver()}
  worker.onmessage=e=>receive(e.data)
}catch{useLocalSolver()}
icons()
for(const [name,title] of Object.entries(designs))$('preset').add(new Option(title,name))
const custom=new Option('Custom layout','custom')
custom.disabled=true
$('preset').add(custom)
$('preset').onchange=e=>load(preset(e.target.value))
$('reset').onclick=()=>load(preset(b.id))
$('undo').onclick=()=>restore(undo,redo)
$('redo').onclick=()=>restore(redo,undo)
$('layout-preview').onclick=()=>selectView('plan')
$('layer').onchange=e=>{
  ui.layer=e.target.value;sync();display.invalidate()
  selectView(ui.work?'work':'plan',ui.tool==='erase'?'erase':'copper')
}
function editableMask(){
  if(ui.layer==='back'&&b.ground){
    b.ground=false
    $('ground').checked=false
    notify('Editing bottom copper. Full ground plane switched off.')
  }
  return layerMask(b,ui.layer)
}
$('clear').onclick=()=>{change(()=>editableMask().fill(0));selectView(ui.work?'work':'plan')}
$('run').onclick=toggle
$('restart').onclick=restart
$('step').onclick=()=>{playing=false;pausedSteps++;playback();request()}
$('brush').onchange=e=>ui.brush=+e.target.value
$('show').onchange=e=>{ui.show=e.target.checked;request()}
$('ground').onchange=e=>change(()=>b.ground=e.target.checked)
for(const id of ['freq','er','layers','level','rate','gain']){
  $(id).oninput=()=>{setLabel(id);request()}
  if(id!=='rate'&&id!=='gain')$(id).onchange=()=>change(()=>{
    if(id==='layers')setLayers(b,Number($(id).value))
    else b[id==='freq'?'frequency':id]=Number($(id).value)
  },id==='level')
}
for(const btn of document.querySelectorAll('[data-dim]'))btn.onclick=()=>{
  const volume=btn.dataset.dim==='3'
  if(volume===b.volume)return
  if(!volume)selectView('plan')
  change(()=>b.volume=volume)
  selectView(volume?'work':'plan')
}
for(const btn of document.querySelectorAll('[data-pulse]'))btn.onclick=()=>change(()=>b.pulse=btn.dataset.pulse==='yes')
for(const btn of document.querySelectorAll('[data-view]'))btn.onclick=()=>selectView(btn.dataset.view)
for(const btn of document.querySelectorAll('[data-tool]'))btn.onclick=()=>selectView(ui.work?'work':'plan',btn.dataset.tool)
function zoom(factor){display.camera.zoom=clamp(display.camera.zoom*factor,.55,2.5);request()}
$('in').onclick=()=>zoom(1.18)
$('out').onclick=()=>zoom(1/1.18)
$('centre').onclick=()=>{display.reset();request()}

let drag=null
function point(e){
  const r=canvas.getBoundingClientRect()
  return display.point(e.clientX-r.left,e.clientY-r.top)
}
function edit(p){
  const local=[p[0]-inset,p[1]-inset]
  if(ui.tool==='probe'){
    b.probe=[clamp(p[0],1,nx-2),clamp(p[1],1,ny-2)]
  }else if(local[0]>=0&&local[0]<width&&local[1]>=0&&local[1]<height){
    if(ui.tool==='feed')b.feed=local
    else stroke(editableMask(),drag?.last??local,local,ui.layer==='via'?0:ui.brush,ui.tool==='copper'?1:0)
    if(drag)drag.last=local
  }else if(drag)drag.last=null
  display.invalidate()
  if(drag&&ui.work&&ui.tool!=='probe'){
    // Coalesce pointer events into physical snapshots. The latest edit on
    // release always wins, even if a slower analysis is still running.
    drag.pending=true
    if(!drag.timer)drag.timer=setTimeout(function sample(){
      if(!drag)return
      drag.timer=null
      if(drag.pending){
        drag.pending=false
        const next=encode(b)
        if(next!==drag.snapshot){
          drag.snapshot=next
          restart()
        }
        drag.timer=setTimeout(sample,350)
      }
    },75)
  }
  request()
}
canvas.onpointerdown=e=>{
  if(e.button!==0||drag||ui.view==='section')return
  canvas.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,...display.camera,previous:encode(b)}
  if(ui.view==='plan'){ui.editing=true;playback();ui.cursor=point(e);edit(ui.cursor)}
  else canvas.style.cursor='grabbing'
}
canvas.onpointermove=e=>{
  if(drag&&drag.id!==e.pointerId)return
  if(ui.view==='plan'){
    ui.cursor=point(e)
    if(drag)edit(ui.cursor)
    request()
  }else if(drag){
    display.camera.yaw=drag.yaw+(e.clientX-drag.x)*.009
    display.camera.pitch=clamp(drag.pitch+(e.clientY-drag.y)*.007,.27,1.5)
    request()
  }
}
canvas.onpointerleave=()=>{ui.cursor=null;request()}
canvas.onlostpointercapture=e=>{
  if(!drag||drag.id!==e.pointerId)return
  clearTimeout(drag.timer)
  if(ui.editing){
    ui.editing=false
    playback()
    commit(drag.previous,ui.tool==='probe')
  }else canvas.style.cursor='grab'
  drag=null
}
document.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]')||e.target.matches('button,select,input,textarea')||drag)return
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){
    e.preventDefault();e.shiftKey?restore(redo,undo):restore(undo,redo)
  }else if(e.key.toLowerCase()==='s'&&!e.ctrlKey&&!e.metaKey){e.preventDefault();$('hide').click()}
  else if(e.code==='Space'&&ui.view!=='far'){e.preventDefault();toggle()}
  else if(e.target===canvas&&ui.view==='plan'){
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key]
    ui.cursor??=[nx/2,ny/2]
    if(delta){
      e.preventDefault()
      ui.cursor=delta.map((v,i)=>clamp(ui.cursor[i]+v,1,(i?ny:nx)-2))
      request()
    }else if(e.key==='Enter'){
      e.preventDefault();change(()=>edit(ui.cursor),ui.tool==='probe')
    }
  }
})

let imported,importId=0
$('import-board').onclick=()=>{
  $('pcb-files').value=''
  $('import-info').textContent=''
  $('apply-import').disabled=true
  imported=null;importId++
  $('import-box').showModal()
}
$('pcb-files').onchange=async e=>{
  const id=++importId,files=Array.from(e.target.files)
  imported=null
  $('apply-import').disabled=true
  $('import-info').textContent='Reading copper…'
  try{
    const {importPCB}=await import('./import.js')
    const result=await importPCB(files,b)
    if(id!==importId)return
    imported=result.board
    $('import-info').textContent=[result.summary,...result.warnings].join('\n')
    $('apply-import').disabled=false
  }catch(error){if(id===importId)$('import-info').textContent=error.message}
}
$('apply-import').onclick=()=>{
  if(!imported)return
  load(imported,'work')
  $('import-box').close()
  notify('Loaded layout. Verify the feed and layer stack.')
}
if($('all').matches('button'))$('all').onclick=()=>$('library').showModal() // a link to the front page on the hosted site
$('guide').onclick=()=>$('guide-box').showModal()
function boardLink(){
  const url=new URL(location.href)
  url.searchParams.delete('design')
  for(const key of ['z0','loss','record']){
    if(ui.work)url.searchParams.set(key,$(key).value)
    else url.searchParams.delete(key)
  }
  if(ui.view==='far'||ui.work){
    url.searchParams.set('view',ui.work?'work':'far')
    url.searchParams.set('cycles',$('cycles').value)
  }else{
    url.searchParams.set('view',ui.view)
    url.searchParams.delete('cycles')
  }
  url.hash='board='+encodeURIComponent(encode(b))
  return url.href
}
// On the hosted site the bar over the lab copies this link and hides the controls: labs/tools/pages/lab.js
dispatchEvent(new CustomEvent('lab-ready',{detail:{url:boardLink,side:()=>$('hide').click()}}))
$('export').onclick=()=>{
  $('link').value=boardLink()
  $('message').textContent=''
  $('files').showModal()
}
$('share').onclick=async()=>{
  try{await navigator.clipboard.writeText($('link').value);$('message').textContent='Board link copied.'}
  catch{$('link').select();$('message').textContent='Select and copy the board link.'}
}
function save(name,blob){
  const a=document.createElement('a')
  a.download='emkit-'+name
  a.href=URL.createObjectURL(blob)
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
$('sphere-png').onclick=far.png
$('sphere-csv').onclick=far.csv
$('save').onclick=()=>save('board.json',new Blob([encode(b)],{type:'application/json'}))
$('png').onclick=()=>ui.view==='far'?far.png():canvas.toBlob(blob=>save('field.png',blob))
$('csv').onclick=()=>{
  if(ui.view==='far')return far.csv()
  let csv='time_s,drive_V,probe_Ez_V_per_m\n'
  for(let i=0;i<history.length;i+=2){
    const t=(steps+1-history.length/2+i/2)*dt
    csv+=[t,history[i],history[i+1]].join(',')+'\n'
  }
  save('trace.csv',new Blob([csv],{type:'text/csv'}))
}
$('open').onclick=()=>$('file').click()
$('file').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  try{
    if(file.size>4096)throw new Error()
    load(decode(await file.text()))
    $('files').close()
  }catch{$('message').textContent='Could not open this board. Check the EMKit JSON file.'}
  e.target.value=''
}
window.addEventListener('hashchange',()=>load(initial()))
new ResizeObserver(request).observe(canvas)
new ResizeObserver(request).observe($('scope'))
appearance(()=>{request();sweep.redraw();far.redraw()})
setLabel('gain')
sync()
const view=new URL(location.href).searchParams.get('view')
selectView(['plan','orbit','section','far'].includes(view)?view:'work')
playback()
request()

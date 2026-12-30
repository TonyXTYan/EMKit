import {labs,stages,radarModes,routeFor,titleFor,tagModelControls} from './labs.js'
import {createKitView,sceneLink} from './kit-adapter.js'
import {installPCB} from './pcb.js'
import {installMenus} from './menus.js'
import {makeSolid,meshFor,extent,solidNames} from './solids.js'
import {prepareSurface} from './surface.js'
import {solidControls} from './solid-controls.js'
import {createSolidView} from './solid-view.js'
import {appearance,theme,reduced} from './appearance.js'
import {makeShape,createShape} from './shape.js'
import {shapeControls,shapeGraphs,exportResponse} from './target.js'
import * as A from './antenna.js'
import * as R from './radar.js'
import {createWaves} from './waves.js'
import {icons,icon} from './icons.js'
import {makeControls} from './controls.js'
import {makeTrace} from './trace.js'
import {guide,saveImage,saveCSV,download} from './extras.js'
import {makeTarget,letters,entries,examples,aim,antennaPreset,radarPreset,convert,snapshot,restore,replace} from './scenes.js'
import {library} from './library.js'

const $=id=>document.getElementById(id)
icons()
const a=antennaPreset(),r=radarPreset()
const shapeMode=()=>mode==='shape'
const solidMode=()=>mode==='solid'
const targetMode=()=>solidMode()||shapeMode()
const currentLab=()=>solidMode()?3:shapeMode()?2:+radar
const lab=()=>routeFor(mode)
const playKey=()=>targetMode()?mode:radar?'radar':mode
const modes=['waves','scope'],run={solid:!reduced,shape:false,'3d':false,polar:false,waves:!reduced,radar:!reduced}
let radar=false,mode='waves',rates=[1,1],sync,signature='',elapsed=0,wt=0,focusMode=false,peak,resetting=false
const undo=[],redo=[]
const ant=A.createAntenna($('antenna-view'))
const rad=R.createRadar($('radar-view'),canvasChange,before)
const wave=createWaves($('waves'),canvasChange,before)
const trace=makeTrace($('plot'),choose,steer)
const board=createShape($('shape-view'),refresh,before)
const solidView=createSolidView($('solid-view'),refresh,()=>{pause();before()})
let solidTime=0,surfaceFrame
const graphs=shapeGraphs($('profile'),$('aspect'),{before,change:value=>{pause();(solidMode()?r.solid:r.outline).angle=value;refresh()}})
const controller=()=>solidMode()?solidView:shapeMode()?board:radar?rad:mode==='waves'?wave:ant
const source=()=>$(solidMode()?'solid-view':shapeMode()?'shape-view':radar?'radar-view':mode==='waves'?'waves':'antenna-view')
const running=()=>run[playKey()]
const active=()=>radar?r:a
const sceneData=()=>snapshot(a,r,mode,rates)
const json=()=>JSON.stringify(sceneData())
const embedded=document.documentElement.dataset.embedded==='true'
const kit=createKitView({
  read:sceneData,playing:running,canvas:source,palette:()=>theme,
  backend:()=>mode==='waves'?wave.backend:'Canvas 2D',
  apply:next=>{
    if(r.solid&&next.radar.solid)next.radar.solid.heat=r.solid.heat
    before()
    load(next,true)
  }
})
const menus=installMenus(kit,embedded)
const pcb=installPCB((antenna,port)=>{
  before()
  replace(a,antenna)
  resetView(false)
  modes[0]='polar'
  showLab(false)
  notice('Butler input '+port+' · 8 equivalent dipoles at 5.8 GHz')
})
let toastTimer
function notice(msg){
  clearTimeout(toastTimer);$('toast').textContent=msg;$('toast').hidden=false
  toastTimer=setTimeout(()=>{$('toast').hidden=true},2500)
}
function before(){
  undo.push(sceneData())
  if(undo.length>60)undo.shift()
  redo.length=0
  historyButtons()
}
function historyButtons(){
  $('undo').disabled=!undo.length
  $('redo').disabled=!redo.length
}
function replay(from,to){
  if(!from.length)return
  to.push(sceneData())
  load(from.pop())
  historyButtons()
}
$('undo').onclick=()=>replay(undo,redo)
$('redo').onclick=()=>replay(redo,undo)

function load(data,resetCamera=false){
  replace(a,data.antenna)
  replace(r,data.radar)
  rates=data.rates.slice()
  run.radar=run.shape=run.solid=false
  run['3d']=false
  const toRadar=radarModes.includes(data.mode)
  modes[+toRadar]=data.mode
  if(resetCamera){resetView(true);resetView(false)}
  showLab(toRadar)
}
function resetView(forRadar=radar){
  resetting=true
  if(forRadar){elapsed=solidTime=0;rad.reset();board.reset();solidView.reset()}
  else{wt=0;ant.reset();wave.reset()}
  resetting=false
}
function choose(i){
  if(!r.targets[i])return
  r.selected=i
  refresh()
}
function steer(degrees){
  if(radar||a.type!=='custom'||!a.sources.length)return
  before();aim(a,degrees);refresh()
  notice('Phases set for '+degrees+'°')
}
function canAim(){
  return a.type==='custom'&&a.sources.filter(x=>x.amp>0).length>1
}
function aimTarget(){
  const t=r.targets[r.selected]
  if(!t||!canAim())return
  before()
  aim(a,t.bearing)
  modes[0]='waves'
  refresh()
  notice('Array aimed at '+letters[r.selected]+' · '+t.bearing.toFixed(1)+'°')
}
function draw(){
  const t0=performance.now()
  if(solidMode()){
    const s=r.solid,mesh=meshFor(s)
    const key=[s.angle,s.elevation,s.bandwidth].join('/')
    if(surfaceFrame?.mesh!==mesh||surfaceFrame.key!==key){
      surfaceFrame={mesh,key,response:prepareSurface(mesh,s.angle,s.elevation,s.bandwidth)}
    }
    solidView.draw(s,mesh,surfaceFrame.response,theme,solidTime)
  }
  else if(shapeMode())board.draw(r.outline,theme)
  else if(radar)rad.draw(r,mode,elapsed,theme)
  else if(mode==='waves')wave.draw(a,wt,theme)
  else ant.draw({...a,wire:$('wire').checked},mode,theme)
  kit.frame(performance.now()-t0)
}
const solidGraphState=()=>({...r.solid,radius:extent(surfaceFrame.mesh)})
function measurements(){
  let rows
  peak=null
  if(solidMode())rows=graphs(solidGraphState(),theme,surfaceFrame.response)
  else if(shapeMode())rows=graphs(r.outline,theme)
  else if(radar){
    const m=R.metrics(r),target=r.targets[r.selected],label=target?' · '+letters[r.selected]:''
    rows=[['Echo delay'+label,target?m.delay.toFixed(3)+' µs':'—'],
      ['Doppler shift'+label,target?(m.doppler>0?'+':'')+m.doppler.toFixed(1)+' Hz':'—'],
      ['Range resolution',m.rangeResolution.toFixed(2)+' m'],['Speed resolution',m.velocityResolution.toFixed(3)+' m/s']]
  }else{
    const m=A.metrics(a),cm=29.9792458/a.frequency,isArray=a.type==='array'
    if(a.type==='custom'){
      peak=m.peakAzimuth
      rows=[['Active elements',a.sources.filter(s=>s.amp>0).length+' / '+a.sources.length],
        ['Peak azimuth',peak==null?'—':peak.toFixed(1)+'°'],
        ['Peak in cut',m.peakPower>0?(10*Math.log10(m.peakPower)).toFixed(2)+' dB':'—'],
        ['Wavelength',cm.toFixed(2)+' cm']]
    }else rows=[['Directivity',m.directivity.toFixed(2)+' dBi'],['Beamwidth',m.beamwidth==null?'—':m.beamwidth.toFixed(1)+'°'],['Wavelength',cm.toFixed(2)+' cm'],
      isArray?['Phase step',m.phase.toFixed(1)+'°']:a.type==='dipole'?['Dipole length',(cm/2).toFixed(2)+' cm']:['Element axis','Vertical (z)']]
  }
  const list=$('measures')
  for(const [i,[name,value]] of rows.entries()){
    let row=list.children[i]
    if(!row){row=document.createElement('div');row.innerHTML='<dt></dt><dd></dd>';list.append(row)}
    if(row.firstChild.textContent!==name)row.firstChild.textContent=name
    const display=value.replace('-','−')
    if(row.lastChild.textContent!==display)row.lastChild.textContent=display
  }
}
function pause(){
  if(running()){run[playKey()]=false;playback()}
}
$('shape-view').addEventListener('pointerdown',pause,true)
$('shape-view').addEventListener('keydown',pause,true)
function editShape(){
  const t=r.targets[r.selected]
  if(!t?.shape){
    if(t?.solid){
      before()
      r.solid=structuredClone(t.solid)
      signature=''
      run.solid=false
    }
    view('solid');return
  }
  if(t?.shape){
    before()
    r.outline={...makeShape(),bandwidth:r.outline?.bandwidth??600,...structuredClone(t.shape)}
  }
  run.shape=false
  view('shape')
}
function buildSolid(){
  const {points,closed,angle,bandwidth}=r.outline
  if(points.length<2)return
  before()
  const prev=r.solid?.name==='sketch'?r.solid:null
  const width=Math.max(...points.map(p=>Math.hypot(...p)))
  r.solid={...makeSolid('sketch'),angle,bandwidth,elevation:prev?.elevation??24,
    height:prev?.height??Math.max(1,Math.min(12,Math.round(width*6)/10)),taper:prev?.taper??85,
    sketch:structuredClone({points,closed,angle})}
  run.solid=false;view('solid')
}
function sketch(){
  if(r.solid.name==='sketch'){
    before()
    r.outline={...makeShape(),...structuredClone(r.solid.sketch),angle:r.solid.angle,bandwidth:r.solid.bandwidth}
  }else if(!r.outline){
    before()
    r.outline={...makeShape('empty'),bandwidth:r.solid.bandwidth}
  }
  run.shape=false
  view('shape')
}
function attach(index){
  if(shapeMode()&&r.outline.points.length<2)return
  before()
  if(index===-1)index=r.targets.push(makeTarget())-1
  const target=r.targets[index]
  delete target.solid;delete target.shape
  if(solidMode())target.solid=structuredClone(r.solid)
  else{
    const {points,closed,angle}=r.outline
    target.shape=structuredClone({points,closed,angle})
  }
  r.selected=index;r.tool='move'
  run.radar=run.shape=run.solid=false
  view('scope')
  notice('Shape applied to '+letters[index]+' at the scope bandwidth of '+r.bandwidth+' MHz')
}
function refresh(){
  if(resetting)return
  const s=active(),items=entries(s)
  const key=[currentLab(),s.type,s.selected,items.length,items[s.selected]?.motion,!!items[s.selected]?.shape,items[s.selected]?.solid?.name,solidMode()?r.solid.name:''].join('/')
  if(signature!==key){
    sync=solidMode()?solidControls($('controls'),r,{before,refresh,preset,attach,pause,sketch}):
      shapeMode()?shapeControls($('controls'),r,{before,refresh,preset,attach,pause,fit:()=>board.reset(),extrude:buildSolid}):
      makeControls($('controls'),s,radar,{refresh,rebuild,before,selectTool,changeKind,aimTarget,canAim,editShape})
    tagModelControls($('controls'),lab())
    signature=key
  }
  r.gain=r.linked?bearing=>A.power(a,bearing):null
  toolbar()
  sync(theme);draw();measurements()
  if(!targetMode())trace(radar,s,peak,theme)
}
function canvasChange(){
  if(resetting)return
  const s=active(),list=entries(s)
  if(list.length===(radar?12:16)&&s.tool==='add'){
    s.tool='move'
    notice(radar?'All 12 targets placed':'All 16 elements placed')
  }
  if(!list.length&&s.tool==='erase')s.tool='add'
  refresh()
}
function rebuild(){signature='';refresh()}
function playback(){
  const b=$('play'),rolling=running(),spin=mode==='3d'
  b.hidden=mode==='polar'
  b.innerHTML=icon(rolling?'pause':spin||targetMode()?'rotate':'play')
  b.title=targetMode()?(rolling?'Pause radar rotation':'Rotate radar around target'):spin?(rolling?'Stop rotation':'Auto-rotate'):(rolling?'Pause':'Play')
  b.setAttribute('aria-label',b.title)
  b.ariaPressed=rolling
  $('rate').parentElement.hidden=spin||mode==='polar'
  $('rate').value=rates[+radar]
}
function changeKind(k){
  if(k===a.type)return
  before()
  if(k==='custom'&&!a.sources.length){
    if(!convert(a)){undo.pop();historyButtons();rebuild();notice('Reduce the line length to 8 λ or less first.');return}
  }
  a.type=k;a.tool='move';a.backed=false
  resetView()
  view(k==='custom'?'waves':'3d')
}
function selectTool(tool){
  if(shapeMode()){r.outline.tool=tool;pause();refresh();return}
  const s=active()
  if(tool==='convert'){
    before()
    if(!convert(a)){undo.pop();historyButtons();notice('Reduce the line length to 8 λ or less first.');return}
    view('waves');return
  }
  if(tool==='snap'){s.snap=!s.snap;refresh();return}
  s.tool=tool
  if((radar&&mode!=='scope')||(!radar&&mode!=='waves'))view(radar?'scope':'waves')
  else refresh()
}
$('heat').onclick=()=>{r.solid.heat=!r.solid.heat;refresh()}
$('wire').onchange=draw
$('pose').onchange=e=>{solidView.setPose(e.target.value);e.target.value=''}
$('model').onchange=e=>preset(e.target.value)
$('model').innerHTML=Object.entries(solidNames).map(([name,label])=>'<option value="'+name+'">'+label+'</option>').join('')+'<option value="sketch" disabled>My sketch</option>'
let toolKey=''
const compact=matchMedia('(max-width: 730px), (min-width: 1000px) and (max-width: 1110px)')
const picker=$('preset').parentElement
function placePicker(){
  const inline=!compact.matches&&!solidMode()
  $('compact-preset').hidden=inline||solidMode()
  const parent=inline?$('edit-tools'):$('compact-preset')
  if(picker.parentElement!==parent)parent.append(picker)
}
compact.addEventListener?.('change',placePicker)
$('preset').onchange=e=>{const k=e.target.value;e.target.value='';if(k==='pcb')pcb.open();else preset(k)}
function toolbar(){
  $('solid-tools').hidden=!solidMode()
  $('clear').hidden=$('edit-tools').hidden=solidMode()
  if(solidMode()){
    placePicker()
    $('heat').ariaPressed=r.solid.heat
    $('model').value=r.solid.name
    $('instruction').textContent='Drag to orbit'
    document.querySelector('.chart-key').textContent='Power (dB)'
    return
  }
  const s=shapeMode()?r.outline:active(),list=shapeMode()?s.points:entries(s),sandbox=radar||a.type==='custom'
  const editView=shapeMode()||mode==='waves'||mode==='scope'
  const max=radar?12:16
  const key=[mode,a.type,list.length===0,list.length>=max].join('/')
  if(key!==toolKey){
    toolKey=key
    let tools=sandbox?[['move','Move'],['add','Add','plus'],[radar?'path':'probe',radar?'Path':'Probe'],['erase','Erase']]:[['convert','Edit as array','layers']]
    if(shapeMode())tools=[['draw','Draw','pen'],['edit','Edit','move'],['erase','Erase']]
    if(!radar&&sandbox)tools.push(['snap','Snap','grid'])
    const disabled=k=>(!list.length&&['path','erase'].includes(k))||(k==='add'&&list.length>=max)
    $('edit-tools').innerHTML=tools.map(([k,label,shape])=>'<button data-tool="'+k+'" aria-label="'+label+'" title="'+(k==='snap'?'Snap to quarter wavelengths':label)+'" '+(disabled(k)?'disabled':'')+'>'+icon(shape||k)+'<span>'+label+'</span></button>').join('')
    $('edit-tools').querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>selectTool(b.dataset.tool))
    picker.querySelector('select').innerHTML='<option value="" disabled selected>Examples</option>'+
      (radar?'':'<option value="pcb">PCB antennas…</option>')+
      Object.entries(examples[currentLab()]).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')
    $('clear').disabled=sandbox&&!list.length
  }
  placePicker()
  for(const b of $('edit-tools').querySelectorAll('[data-tool]')){
    const k=b.dataset.tool
    const value=k==='snap'?s.snap:editView&&s.tool===k
    if(b.ariaPressed!==String(value))b.ariaPressed=!!value
  }
  const hints=shapeMode()?{edit:'Move a vertex or the radar',draw:'Drag to sketch or tap to add corners',erase:'Tap a vertex to erase'}:radar?{move:'Drag a target',erase:'Tap a target to erase',add:'Tap the scope to add',path:'Draw a path for '+letters[s.selected]}:
    {move:'Drag an element',erase:'Tap an element to erase',add:'Tap to add an element',probe:'Tap to place the probe'}
  const text=editView&&sandbox?hints[s.tool]:stages[mode].hint
  if($('instruction').textContent!==text)$('instruction').textContent=text
  const chart=shapeMode()?'Power (dB)':radar?'Echo power (dB)':sandbox?'Tap to aim · dB':'Relative power (dB)'
  const el=document.querySelector('.chart-key')
  if(el.textContent!==chart)el.textContent=chart
}
function view(next){
  mode=next;modes[+radar]=mode
  if(solidMode())r.solid??=makeSolid()
  if(shapeMode())r.outline??={...makeShape(),bandwidth:600}
  const title=titleFor(mode)
  menus.update(mode)
  $('open-pcb').hidden=radar
  const fragment='#'+lab()
  if(location.hash!==fragment){
    const url=new URL(location.href)
    // A switch to another lab must not bring along an unrelated settings URL.
    if(location.hash&&location.hash.split('?')[0]!==fragment){
      for(const k of [...url.searchParams.keys()])if(k==='state'||k.startsWith('p.'))url.searchParams.delete(k)
    }
    url.hash=fragment
    history.replaceState(null,'',url)
  }
  for(const link of document.querySelectorAll('a[data-lab]')){
    if(link.dataset.lab===lab())link.setAttribute('aria-current','page')
    else link.removeAttribute('aria-current')
  }
  document.title='EMKit Labs · '+title
  $('view-title').textContent=title
  $('intro').textContent=labs[lab()].intro
  $('model-note').textContent=labs[lab()].note
  $('chart-title').textContent=targetMode()?'Range offset (m)':radar?'Echo profile':'Azimuth cut'
  $('plot').hidden=targetMode()
  $('profile').hidden=$('aspect-panel').hidden=!targetMode()
  document.querySelector('.scene').dataset.mode=mode
  for(const el of document.querySelectorAll('#stage canvas'))el.hidden=el!==source()
  for(const b of $('modes').children)b.ariaPressed=b.dataset.mode===mode
  const fixed=['polar','doppler'].includes(mode)
  $('legend').hidden=mode!=='3d'
  $('centre').hidden=fixed
  document.querySelector('.joined').hidden=fixed
  playback();refresh()
}
function showLab(isRadar){
  radar=isRadar
  const allowed=radar?radarModes:labs.antenna.modes
  $('modes').replaceChildren(...allowed.map(k=>{
    const b=document.createElement('button')
    b.textContent=stages[k].label;b.dataset.mode=k;b.onclick=()=>view(k)
    return b
  }))
  $('chart-title').textContent=radar?'Echo profile':'Azimuth cut'
  $('plot').setAttribute('aria-label',radar?'Echo power by range in metres':'Relative power by azimuth in degrees. Use arrow keys to inspect and Enter to aim a custom array.')
  signature='';toolKey=''
  view(modes[+radar])
}
function start(){
  $('bad-settings')?.remove()
  if(pcb.visit(location.hash,()=>showLab(false)))return
  const [lab,query]=(location.hash.slice(1)||document.documentElement.dataset.start||'antenna').split('?')
  const u=new URL(location.href)
  if(u.searchParams.get('state')==='1'&&!query){
    try{
      const next=kit.fromURL(u.href)
      document.documentElement.dataset.settingsRestored='true'
      load(next,true)
      return
    }catch(error){
      document.documentElement.dataset.settingsRestored='false'
      const message=document.createElement('p')
      message.setAttribute('role','alert')
      message.id='bad-settings'
      message.textContent='Could not restore settings. '+error.message
      document.querySelector('main').before(message)
    }
  }
  if(query){
    try{
      const data=restore(JSON.parse(new URLSearchParams(query).get('setup')))
      if(lab==='radar'&&!radarModes.includes(data.mode))data.mode='scope'
      load(data,true)
      return
    }catch{notice('Could not load the scene')}
  }
  const isRadar=Object.hasOwn(labs,lab)&&lab!=='antenna'
  if(isRadar)modes[1]=labs[lab].modes[0]
  showLab(isRadar)
}
window.addEventListener('hashchange',start)
// On the hosted site this is a link to the front page.
if($('all').matches('button'))$('all').onclick=()=>$('labs').showModal()
document.querySelectorAll('a[data-lab]').forEach(link=>link.onclick=e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)return
  e.preventDefault()
  if($('labs').open)$('labs').close()
  window.scrollTo?.(0,0)
  if(link.getAttribute('aria-current'))return
  const dest=new URL(location.href)
  for(const k of [...dest.searchParams.keys()])if(k==='state'||k.startsWith('p.'))dest.searchParams.delete(k)
  dest.hash=link.hash
  history.pushState(null,'',dest)
  start()
})
function preset(k,reset=false){
  before()
  if(solidMode()){
    r.solid=reset?makeSolid():{...r.solid,name:k}
    delete r.solid.sketch
    if(reset){run.solid=!reduced;rates[1]=1;solidTime=0}
    signature='';resetting=true;solidView.reset();resetting=false
    view('solid');return
  }
  if(shapeMode()){
    run.shape=false
    Object.assign(r.outline,{...makeShape(k),bandwidth:reset?600:r.outline.bandwidth})
    board.reset();view('shape');return
  }
  let next=radar?'scope':'waves'
  if(radar){
    const draft=r.outline,solidDraft=r.solid
    replace(r,radarPreset(k==='link'?'start':k))
    if(draft)r.outline=draft
    if(solidDraft)r.solid=solidDraft
    run.radar=!reduced&&!['pair','link','close','empty'].includes(k)
    if(k==='pair')next='doppler'
    if(k==='link'){replace(a,antennaPreset());r.linked=true;modes[0]='waves'}
  }else{
    const uniform=['steer','lobes'].includes(k)
    replace(a,antennaPreset(uniform?'array':k))
    if(k==='steer'){a.steering=0;a.elements=8}
    if(k==='lobes'){a.spacing=1.15;a.steering=25;next='polar'}
    if(k==='dipole')next='3d'
    run['3d']=false;run.waves=!reduced
  }
  if(reset)rates[+radar]=1
  resetView();signature='';view(next)
}
$('reset').onclick=()=>preset(solidMode()?'plane':shapeMode()?'car':radar?'start':'arc',true)
$('clear').onclick=()=>{
  if(shapeMode()){preset('empty');return}
  before()
  const s=active()
  if(!radar){s.type='custom';s.backed=false}
  entries(s).length=0
  s.selected=0;s.tool='add'
  resetView();view(radar?'scope':'waves')
}
$('rate').onchange=e=>{rates[+radar]=+e.target.value}
$('play').onclick=()=>{run[playKey()]=!running();playback()}
$('antenna-view').addEventListener('pointerdown',()=>{if(run['3d']){run['3d']=false;playback()}})
$('antenna-view').addEventListener('keydown',e=>{
  if(mode!=='3d')return
  if(['ArrowLeft','ArrowRight','-','+','='].includes(e.key)){
    e.preventDefault()
    if(e.key.startsWith('Arrow'))ant.rotate(e.key==='ArrowLeft'?-.1:.1)
    else ant.zoom(e.key==='-'?1/1.15:1.15)
  }
})
function zoom(k){controller().zoom(k);if(radar)draw()}
$('minus').onclick=()=>zoom(1/1.2)
$('plus').onclick=()=>zoom(1.2)
$('centre').onclick=()=>{controller().reset();if(radar)draw()}
function focusScene(on){
  focusMode=on
  document.body.classList.toggle('expanded',on)
  const b=$('expand');b.innerHTML=icon(focusMode?'shrink':'expand')
  b.title=focusMode?'Exit expanded view':'Expand view';b.setAttribute('aria-label',b.title)
  document.querySelectorAll('header,footer,.pilot-intro, main > :not(.scene)').forEach(el=>el.inert=focusMode)
}
const scene=document.querySelector('.scene')
$('expand').onclick=()=>{
  if(focusMode){
    if(document.fullscreenElement===scene)document.exitFullscreen().catch(()=>focusScene(false))
    else focusScene(false)
    return
  }
  focusScene(true)
  // Keep the in-window view on platforms that decline native full screen.
  if(document.fullscreenEnabled&&scene.requestFullscreen)scene.requestFullscreen().catch(()=>{})
}
document.addEventListener('fullscreenchange',()=>focusScene(document.fullscreenElement===scene))
function showGuide(measure=false){
  const dialog=$('help')
  $('help-title').textContent=(radar?'Radar':'Antenna')+' lab guide'
  const article=dialog.querySelector('article')
  article.innerHTML=guide(radar,shapeMode(),solidMode())
  article.querySelectorAll('[data-demo]').forEach(b=>b.onclick=()=>{dialog.close();preset(b.dataset.demo)})
  dialog.showModal()
  dialog.scrollTop=0
  if(measure)dialog.scrollTop=article.querySelector('h3.measure').offsetTop-65
}
$('guide').onclick=()=>showGuide()
$('explain').onclick=()=>showGuide(true)
for(const d of document.querySelectorAll('dialog'))d.onclick=e=>{
  if(e.target!==d)return
  const {left,right,top,bottom}=d.getBoundingClientRect()
  if(e.clientX<left||e.clientX>right||e.clientY<top||e.clientY>bottom)d.close()
}
document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||document.querySelector('dialog[open],.lab-actions > details[open]'))return
  if(e.key==='Escape'){
    if(focusMode)$('expand').click()
    else if(document.documentElement.dataset.panel==='hidden')$('hide').click()
    else if(solidMode())pause()
    else if(shapeMode())selectTool('edit')
    else if(radar||a.type==='custom')selectTool('move')
  }
  if(e.target.closest('input,select,textarea'))return
  if(!e.ctrlKey&&!e.metaKey&&!e.altKey){
    if(e.key.toLowerCase()==='s'&&!focusMode&&!matchMedia('(max-width: 999.98px)').matches)$('hide').click()
    if(e.key.toLowerCase()==='f')$('expand').click()
  }
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){
    e.preventDefault();$(e.shiftKey?'redo':'undo').click()
  }else if(e.code==='Space'&&!e.target.closest('button,a,summary')&&mode!=='polar'){
    e.preventDefault();$('play').click()
  }
})
$('snapshot').onclick=()=>saveImage(source(),$(targetMode()?'profile':'plot'),$('view-title').textContent,mode,a,r,$('measures'),theme,targetMode()?graphs.snapshot():null)
$('data').onclick=()=>solidMode()?exportResponse(solidGraphState(),surfaceFrame.response):shapeMode()?exportResponse(r.outline):saveCSV(radar,a,r)
$('json').onclick=()=>download(new Blob([json()],{type:'application/json'}),'scene.json')
const setup=()=>sceneLink(location.href,lab(),json())
$('copy').onclick=async()=>{
  const url=setup()
  try{await navigator.clipboard.writeText(url);notice('Setup link copied')}
  catch{window.prompt('Copy this setup link',url)}
}
// On the hosted site the bar over the lab copies this link and hides the controls: labs/tools/pages/lab.js
dispatchEvent(new CustomEvent('lab-ready',{detail:{url:setup,side:()=>$('hide').click(),keys:'sf'}}))
if(!embedded)library({getData:sceneData,currentLab,preset,apply:data=>{before();load(data,true)},notice})
start()
appearance(()=>{
  if(reduced)for(const key of Object.keys(run))run[key]=false
  playback();refresh()
})
function stageFit(){
  const root=document.documentElement,head=document.querySelector('.head')
  const height=Math.ceil(head.getBoundingClientRect().height)
  root.style.setProperty('--head',height+'px')
  const top=Math.ceil(document.querySelector('main').getBoundingClientRect().top+window.scrollY)
  root.style.setProperty('--stage-fit','max(458px, calc(100svh - '+(Math.max(0,top)+2)+'px))')
  menus.reposition()
}
const fitObserver=new ResizeObserver(stageFit)
fitObserver.observe(document.querySelector('.head'))
fitObserver.observe(document.querySelector('.pilot-intro'))
if($('bad-settings'))fitObserver.observe($('bad-settings'))
stageFit()
new ResizeObserver(refresh).observe($('stage'))
new ResizeObserver(refresh).observe($('trace'))
document.fonts.ready.then(refresh)
let last=performance.now()
function tick(now){
  requestAnimationFrame(tick)
  if(now-last<30)return
  const dt=Math.min(.15,(now-last)/1000)*rates[+radar];last=now
  if(!running()||document.hidden||document.querySelector('dialog[open]'))return
  if(mode==='3d')ant.rotate(dt*.32)
  else if(mode==='waves'){wt+=dt;draw()}
  else if(solidMode()){
    solidTime+=dt
    r.solid.angle=(r.solid.angle+dt*16)%360
    draw();sync(theme);measurements()
  }
  else if(shapeMode()){
    r.outline.angle=(r.outline.angle+dt*24)%360
    draw();sync();measurements()
  }
  else if(radar){
    elapsed+=dt
    R.advance(r,dt)
    draw();sync();measurements();trace(true,r,null,theme)
  }
}
requestAnimationFrame(tick)

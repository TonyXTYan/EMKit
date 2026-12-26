import {icon} from './icons.js'
import {syncTarget} from './radar.js'
import {entries,letters,duplicate,remove,excite,clamp,makeSource,makeTarget} from './scenes.js'
export {validateSetup} from './scenes.js'
export const choices={custom:'Free placement',array:'Uniform phased array',dipole:'Half-wave dipole',short:'Short dipole'}
const defs={
 frequency:['Frequency',.3,15,.1,'GHz',1],elements:['Elements',2,16,1,'',0],
 spacing:['Element spacing',.1,1.5,.01,'λ',2],steering:['Steering angle',-90,90,1,'°',0],
 bandwidth:['Bandwidth',1,100,1,'MHz',0],dwell:['Dwell time',10,200,1,'ms',0],
 speed:['Radial speed',-40,40,1,'m/s',0],drift:['Orbit speed',-40,40,1,'m/s',0],
 range:['Range',0,1000,1,'m',0],bearing:['Bearing',0,359,1,'°',0],
 x:['X',-4,4,.01,'λ',2],y:['Y',-4,4,.01,'λ',2],amp:['Amplitude',0,1,.01,'',2],
 phase:['Phase',-180,180,.01,'°',2],strength:['Echo strength',-20,0,1,'dB',0]
}
const objectKeys=['speed','range','bearing','drift','strength','x','y','amp','phase']
const opt=(label,val)=>'<option value="'+val+'">'+label+'</option>'
function select(id,items,label,placeholder){
  return '<div class="select"><select aria-label="'+label+'" id="'+id+'">'+
    (placeholder?'<option disabled value="" selected>'+placeholder+'</option>':'')+
    Object.entries(items).map(([k,v])=>opt(v,k)).join('')+'</select>'+icon('chevron')+'</div>'
}
function toggle(key,label){
  return '<label class="switch">'+label+'<input type="checkbox" id="'+key+'" role="switch"></label>'
}
function action(id,label,shape,caption=''){
  return '<button id="'+id+'" title="'+label+'" aria-label="'+label+'" class="action">'+icon(shape)+caption+'</button>'
}
export function row(key,kind='slider',custom=null){
  const [label,min,max,step,unit]=custom||defs[key]
  const opts='min="'+min+'" max="'+max+'" step="'+step+'"'
  const suffix=unit?' '+unit:''
  return '<div class="'+(kind==='slider'?'control slide':'coordinate')+'" data-field="'+key+'">'+(kind==='slider'?'':'<div class="line">')+'<label for="n-'+key+'">'+label+'</label>'+
    '<div class="field exact"><input id="n-'+key+'" type="number" '+opts+' aria-label="'+label+suffix+'" '+(kind==='read'?'readonly':'')+'><span>'+unit+'</span></div>'+(kind==='slider'?'':'</div>')+
    (kind!=='slider'?'':'<input type="range" '+opts+' aria-label="'+label+' slider'+suffix+'">')+'</div>'
}
function selector(s,radar){
  const list=entries(s),noun=radar?'Target':'Element'
  const options=list.map((_,i)=>noun+' '+(radar?letters[i]:i+1)+'  /  '+list.length)
  if(!list.length)return '<div class="empty-setup"><span>'+ (radar?'No targets':'No elements')+'</span>'+action('first','Add '+noun.toLowerCase(),'plus','Add '+noun.toLowerCase())+'</div>'
  return '<div class="object-row">'+select('pick',options,'Selected '+noun.toLowerCase())+
    action('duplicate','Duplicate '+noun.toLowerCase(),'duplicate')+
    action('delete','Remove '+noun.toLowerCase(),'bin')+'</div>'
}
function antennaControls(s){
  let blocks=select('kind',choices,'Antenna type')
  if(s.type==='custom'){
    blocks+='<section class="group">'+selector(s,false)
    if(s.sources.length){
      blocks+='<div class="coords">'+row('x','coord')+row('y','coord')+'</div>'+row('amp')+row('phase')
    }
    blocks+='</section>'
    if(s.sources.length)blocks+=select('excite',{inphase:'Set phases to zero',alternate:'Alternate 0° and 180°',step:'One full phase turn',random:'Randomise phases',uniform:'Equal amplitudes',taper:'Taper amplitudes'},'Apply to all elements','Edit all elements')
    blocks+=row('frequency')
  }else if(s.type==='array'){
    blocks+=row('frequency')+row('elements')+row('spacing')+row('steering')+toggle('backed','Forward hemisphere only')
  }else{
    blocks+=row('frequency')+'<p class="note">'+(s.type==='dipole'?'The dipole is half a wavelength long. Its current peaks at the centre and falls to zero at the ends.':'This ideal dipole is much shorter than a wavelength. It carries the same current along its length.')+'<br><br>Rotate the 3D pattern to look along the vertical axis. Switch to free placement to build your own array.</p>'
  }
  return blocks
}
function radarControls(s){
  const t=s.targets[s.selected]
  let blocks='<section class="group">'+selector(s,true)
  if(t){
    const motion=t.motion, path=motion==='path'
    const options={radial:'Radial motion',orbit:'Circular orbit',path:path?'Drawn path':'Draw a path…'}
    blocks+=select('motion-type',options,'Target motion')
    blocks+='<div class="coords">'+row('range',path?'read':'coord')+row('bearing',path?'read':'coord')+'</div>'
    blocks+=path?row('drift','slider',['Path speed',0,40,1,'m/s']):row(motion==='orbit'?'drift':'speed')
    blocks+=row('strength')
    const geometry=t.shape??t.solid
    blocks+='<div class="shape-action">'+action('edit-shape',t.solid?'Edit 3D target':t.shape?'Edit outline':'Choose target shape','shape',t.solid?'Edit 3D target':t.shape?'Edit outline':'Choose target shape')+
      (geometry?action('point','Use a point target','reset','Use point'):'')+'</div>'
    if(geometry)blocks+='<small>'+(t.solid?'3D target':'Outline')+' fixed at '+geometry.angle.toFixed(1)+'°. The scope uses its own bandwidth.</small>'
  }
  return blocks+'</section>'+row('frequency')+row('bandwidth')+row('dwell')+toggle('linked','Use antenna pattern')+(t?'<button type="button" id="aim-target" class="action" hidden>'+icon('probe')+'Aim array at '+letters[s.selected]+'</button>':'')
}
export function makeControls(root,s,radar,api){
  const {refresh,before,rebuild,selectTool,changeKind}=api
  const list=entries(s)
  const lookup=id=>root.querySelector('#'+id)
  root.dataset.style=radar?'radar':s.type
  root.innerHTML=radar?radarControls(s):antennaControls(s)
  if(lookup('kind')){
    const el=lookup('kind');el.value=s.type
    el.onchange=()=>changeKind(el.value)
  }
  if(lookup('pick')){
    const el=lookup('pick');el.value=s.selected
    el.onchange=()=>{s.selected=Number(el.value);s.tool='move';rebuild()}
    lookup('duplicate').disabled=list.length>=(radar?12:16)
    lookup('duplicate').onclick=()=>{before();duplicate(s);rebuild()}
    lookup('delete').onclick=()=>{before();remove(s);rebuild()}
  }
  if(lookup('first'))lookup('first').onclick=()=>{
    before();list.push(radar?makeTarget():makeSource());s.selected=0;selectTool('add');rebuild()
  }
  const group=lookup('excite')
  if(group)group.onchange=()=>{before();excite(s,group.value);group.value='';refresh()}
  const motion=lookup('motion-type')
  if(motion){
    const t=list[s.selected]
    motion.value=t.motion
    motion.onchange=()=>{
      if(motion.value==='path'){motion.value=t.motion;selectTool('path');return}
      before()
      s.tool='move'
      t.motion=motion.value
      delete t.path;delete t.offset
      if(t.motion==='radial')t.speed=Math.round(t.drift??0)
      syncTarget(t)
      rebuild()
    }
  }
  if(lookup('edit-shape'))lookup('edit-shape').onclick=api.editShape
  if(lookup('point'))lookup('point').onclick=()=>{before();delete list[s.selected].shape;delete list[s.selected].solid;rebuild()}
  const targetButton=lookup('aim-target')
  if(targetButton)targetButton.onclick=()=>api.aimTarget()
  const check=root.querySelector('[type=checkbox]')
  if(check){
    check.checked=!!s[check.id]
    check.onchange=()=>{before();s[check.id]=check.checked;refresh()}
  }
  const fields=Array.from(root.querySelectorAll('[data-field]'),item=>{
    const k=item.dataset.field
    const digits=defs[k][5],unit=defs[k][4]
    const obj=()=>objectKeys.includes(k)?list[s.selected]:s
    const box=item.querySelector('[type=number]'), slider=item.querySelector('[type=range]')
    function write(n){
      obj()[k]=n
      if(radar&&k==='drift')syncTarget(obj())
      refresh()
    }
    if(slider){
      // Treat a drag as one edit even though the field updates continuously.
      let editing=false
      slider.oninput=()=>{if(!editing)before();editing=true;write(+slider.value)}
      slider.onchange=slider.onblur=slider.onpointerup=()=>{editing=false}
    }
    box.onchange=()=>{
      if(box.value!==''&&!box.readOnly){
        const step=+box.step
        const n=+(Math.round(clamp(+box.value,+box.min,+box.max)/step)*step).toFixed(digits)
        if(n!==obj()[k]){before();write(n)}
      }
      box.value=obj()[k].toFixed(digits)
    }
    box.onkeydown=e=>{if(e.key==='Enter')box.blur()}
    box.onfocus=()=>box.select()
    return ()=>{
      const value=obj()[k]
      let text=value.toFixed(digits)
      if(k==='bearing'&&text==='360')text='0'
      if((document.activeElement!==box||box.readOnly)&&box.value!==text)box.value=text
      if(slider&&slider.dataset.last!==text){
        slider.dataset.last=text;slider.value=value
        slider.setAttribute('aria-valuetext',text+' '+unit)
        slider.style.setProperty('--pos',((value-slider.min)/(slider.max-slider.min)*100)+'%')
      }
    }
  })
  return ()=>{
    if(targetButton)targetButton.hidden=!s.linked||!api.canAim()
    fields.forEach(f=>f())
  }
}

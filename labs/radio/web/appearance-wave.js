import {themes,themeOf} from './kit/style.js'
import {appearanceThemes,dress,normalizeLayout,normalizeTheme,observeSystemTheme,palette} from './ui/design.mjs'
import {fontChoices} from './ui/font-preview.mjs'

const root=document.documentElement
const query=new URLSearchParams(location.search)
const embedded=root.dataset.embedded==='true'||query.get('embed')==='1'
if(embedded)root.dataset.embedded='true'

// V23 shares page, font and panel preferences between kits. Canvas choice is
// local to EMKit, since SRKit's sky scenes have a different default policy.
const shared={
  layout:'physics-ui-layout',theme:'physics-ui-theme',font:'physics-ui-font-preview-v2',
  panel:'physics-ui-lab-panel',dock:'physics-ui-lab-dock',largeText:'physics-ui-lab-largeText'
}
const key='emkit.appearance'
function read(key){
  if(!embedded&&key)try{return window.localStorage.getItem(key)}catch{}
  return null
}
function stored(){
  try{
    const data=JSON.parse(read(key))
    if(data&&typeof data==='object'&&!Array.isArray(data))return data
  }catch{}
  return {}
}
const choices={
  layout:['workbench','plain','native','editorial','blueprint'],
  theme:appearanceThemes,canvas:['auto','light','dark','contrast'],
  panel:['auto','left','right','hidden'],dock:['auto','left','right'],
  font:fontChoices.map(([id])=>id),largeText:['0','1'],
  contrast:['auto','normal','more'],motion:['auto','full','reduce']
}
// Wave pages opt in through their View controls. Preserve legacy radio and embed defaults.
const waves=!embedded && !!root.dataset.wave && !!document.getElementById('pref-size')
const waveDebug=waves&&query.get('debug')==='1'
const readingKey='physics-doc-reading-v1'
function reading(){
  try{return JSON.parse(read(readingKey))||{}}catch{return {}}
}
if(waves){
  choices.size=['100','90','120','140','160']
  choices.panel.push('float')
  choices.dock.push('float')
}
const retiredLayout=value=>value==='editorial'||value==='blueprint'
let legacyLayout=false
function canonical(name,value){
  if(name==='theme'&&value==='auto')return 'system'
  if(name==='canvas'&&['kit','match','system'].includes(value))return 'auto'
  return choices[name].includes(value)?value:undefined
}
function initial(){
  const previous=stored(),prefs={}
  for(const name of Object.keys(choices)){
    prefs[name]=canonical(name,query.get(name))??canonical(name,read(shared[name]))??
      canonical(name,previous[name])??choices[name][0]
  }
  if(waves){
    if(!waveDebug)prefs.font='default'
    const saved=reading()
    if(query.get('layout')==='academic')prefs.layout='plain'
    if(!query.has('panel') && read('emkit.wave.float')==='1')prefs.panel='float'
    prefs.size=canonical('size',query.get('readingSize'))??
      (query.has('largeText')?undefined:canonical('size',String(saved.size)))??
      (prefs.largeText==='1'?'120':'100')
    const motion=query.get('readingMotion')??query.get('motion')??saved.motion
    prefs.motion=canonical('motion',motion==='system'?'auto':motion)??prefs.motion
  }
  // Retired layout links also selected a colour scheme. A fresh explicit
  // theme URL should still beat a retired layout from local storage.
  const layout=prefs.layout
  legacyLayout=retiredLayout(layout)
  prefs.layout=normalizeLayout(layout,'lab')
  prefs.theme=normalizeTheme(prefs.theme,query.has('theme')&&!query.has('layout')?prefs.layout:layout)
  if(prefs.panel!=='hidden')prefs.dock=prefs.panel
  return prefs
}
const options=initial()
if(waves)updateURL({})

// Only persist deliberate edits. Loading a shared URL or reacting to a
// media query must not replace another kit's saved choices.
function persist(changes){
  if(embedded)return
  try{
    const local={...changes}
    if(waves){
      const patch={}
      if('size' in changes)patch.size=changes.size
      if('motion' in changes)patch.motion=changes.motion==='auto'?'system':changes.motion
      if('theme' in changes)patch.theme=changes.theme
      if('layout' in changes)patch.layout=changes.layout==='plain'?'academic':'modern'
      if(Object.keys(patch).length)window.localStorage.setItem(readingKey,JSON.stringify({...reading(),...patch}))
      delete local.size
      delete local.motion
      if(local.panel==='float')delete local.panel
      if(local.dock==='float')delete local.dock
    }
    if('panel' in changes)window.localStorage.setItem('emkit.wave.float',changes.panel==='float'?'1':'0')
    if(Object.keys(local).length)window.localStorage.setItem(key,JSON.stringify({...stored(),...local}))
    for(const [k,v] of Object.entries(changes)){
      if(shared[k]&&v!=='float')window.localStorage.setItem(shared[k],k==='layout'?normalizeLayout(v,'home'):v)
    }
  }catch{}
  updateURL(changes)
}

// The shared navigation reads the URL even when storage is unavailable.
// Project the resolved wave controls, keeping System independent of the OS.
function updateURL(changes){
  const url=new URL(location.href)
  for(const [k,v] of Object.entries(changes)){
    if(waves&&(k==='size'||k==='motion'))continue
    if(k==='dock'&&options.panel!=='hidden')url.searchParams.delete(k)
    else url.searchParams.set(k,v)
  }
  if(waves){
    if(!waveDebug)url.searchParams.delete('font')
    url.searchParams.delete('largeText')
    url.searchParams.delete('motion')
    url.searchParams.set('readingSize',options.size)
    url.searchParams.set('readingMotion',options.motion==='auto'?'system':options.motion)
  }
  if(url.href!==location.href)history.replaceState(history.state,'',url)
}

const contrastTheme=Object.freeze({...themeOf(palette('workbench','contrast')),name:'contrast'})
const os=query=>typeof matchMedia==='function'?matchMedia(query):null
const contrast=os('(prefers-contrast: more)')
const motion=os('(prefers-reduced-motion: reduce)')
const follows=(value,yes,media)=>value===yes||(value==='auto'&&!!media?.matches)
export let theme,reduced

function apply(){
  const page=follows(options.contrast,'more',contrast)?'contrast':options.theme
  dress(options.layout,page)
  root.dataset.previewFont=options.font
  root.dataset.panel=options.panel
  root.dataset.largeText=String(waves?options.size!=='100':options.largeText==='1')
  if(waves){
    root.dataset.fontSize=options.size
    root.style.fontSize=options.size+'%'
  }
  reduced=follows(options.motion,'reduce',motion)
  root.dataset.motion=reduced?'reduce':'full'
  const resolved=page==='contrast'?'contrast':root.dataset.theme
  const canvas=options.canvas==='auto'?resolved:options.canvas
  root.dataset.canvasTheme=canvas
  theme=canvas==='contrast'?contrastTheme:themes[canvas]
  const meta=document.querySelector('meta[name="theme-color"]')
  if(meta)meta.content=themes[root.dataset.theme].paper
}
// Playback defaults and the very first frame need these live exports
// before the controls are installed by main.js.
apply()

export function appearance(onUpdate){
  const byId=id=>document.getElementById(id)
  const controls=Object.keys(choices).filter(k=>byId('pref-'+k)&&(!waves||waveDebug||k!=='font'))
  const debugTypeface=byId('debug-typeface')
  if(debugTypeface)debugTypeface.hidden=!waveDebug
  const look=byId('look'),hide=byId('hide'),font=byId('pref-font')
  font?.replaceChildren(...fontChoices.map(([value,textContent])=>
    Object.assign(document.createElement('option'),{value,textContent})))
  function update(){
    apply()
    for(const k of controls){
      const input=byId('pref-'+k)
      if(k==='largeText')input.checked=options[k]==='1'
      else input.value=options[k]
    }
    // The explicit high-contrast theme already enforces the contrast
    // setting. Restore the separate preference when returning to a colour.
    const strength=byId('pref-contrast')
    if(strength){
      strength.disabled=options.theme==='contrast'
      if(strength.disabled)strength.value='more'
    }
    look.title=root.dataset.theme==='light'?'Use dark theme':'Use light theme'
    look.setAttribute('aria-label',look.title)
    const hidden=options.panel==='hidden'
    hide.setAttribute('aria-pressed',String(hidden))
    hide.title=(hidden?'Show':'Hide')+' settings (S)'
    hide.setAttribute('aria-label',hide.title)
    onUpdate()
  }
  function set(k,v){
    const value=canonical(k,v)
    if(value===undefined)return
    const changes={[k]:value}
    if(k==='panel')changes.dock=value==='hidden'?options.dock:value
    // V23's high contrast palette is black. A deliberate switch to light
    // must leave that palette even when the OS still requests more contrast.
    if(k==='theme'&&value==='light'&&follows(options.contrast,'more',contrast))changes.contrast='normal'
    if(legacyLayout&&(k==='theme'||k==='layout')){
      changes.layout??=options.layout
      changes.theme??=options.theme
      legacyLayout=false
    }
    Object.assign(options,changes)
    persist(changes)
    update()
  }
  for(const k of controls){
    byId('pref-'+k).onchange=({target})=>set(k,k==='largeText'?String(+target.checked):target.value)
  }
  observeSystemTheme(()=>{if(options.theme==='system')update()})
  for(const [k,media] of [['contrast',contrast],['motion',motion]]){
    const refresh=()=>{if(options[k]==='auto')update()}
    if(media?.addEventListener)media.addEventListener('change',refresh)
    else media?.addListener?.(refresh)
  }
  look.onclick=()=>set('theme',root.dataset.theme==='light'?'dark':'light')
  hide.onclick=()=>set('panel',options.panel==='hidden'?options.dock:'hidden')
  update()
}

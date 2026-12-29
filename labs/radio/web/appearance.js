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

// Only persist deliberate edits. Loading a shared URL or reacting to a
// media query must not replace another kit's saved choices.
function persist(changes){
  if(embedded)return
  try{
    window.localStorage.setItem(key,JSON.stringify({...stored(),...changes}))
    for(const [k,v] of Object.entries(changes)){
      if(shared[k])window.localStorage.setItem(shared[k],k==='layout'?normalizeLayout(v,'home'):v)
    }
  }catch{}
  const url=new URL(location.href)
  for(const [k,v] of Object.entries(changes)){
    if(k==='dock'&&options.panel!=='hidden')url.searchParams.delete(k)
    else url.searchParams.set(k,v)
  }
  history.replaceState(history.state,'',url)
}

const contrastTheme=Object.freeze({...themeOf(palette('workbench','contrast')),name:'contrast'})
const os=query=>typeof matchMedia==='function'?matchMedia(query):null
const contrast=os('(prefers-contrast: more)')
const motion=os('(prefers-reduced-motion: reduce)')
const follows=(value,yes,media)=>value===yes||(value==='auto'&&!!media?.matches)
export let theme,reduced

function apply(){
  const page=follows(options.contrast,'more',contrast)?'contrast':options.theme
  // Academic is a look of the same workbench: labs/tools/pages/academic.css has what it changes, and nothing moves.
  dress('workbench',page)
  root.dataset.look=options.layout==='plain'?'academic':'modern'
  root.dataset.previewFont=options.font
  root.dataset.panel=options.panel
  root.dataset.largeText=String(options.largeText==='1')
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
  const controls=Object.keys(choices).filter(k=>byId('pref-'+k))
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
  // The menu behind the circle, where the page has it: labs/tools/pages/view.js
  globalThis.viewChoices={
    get:name=>name==='look'?root.dataset.look:options.theme,
    set:(name,value)=>name==='look'?set('layout',value==='academic'?'plain':'workbench'):set('theme',value)
  }
  look.onclick=()=>set('theme',root.dataset.theme==='light'?'dark':'light')
  hide.onclick=()=>set('panel',options.panel==='hidden'?options.dock:'hidden')
  update()
}

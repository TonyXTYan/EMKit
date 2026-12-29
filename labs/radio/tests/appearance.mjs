import assert from 'node:assert/strict'

let sequence=0
async function mount({search='',saved={},dark=false,more=false,reduce=false,blocked=false,legacy=false}={}){
  const store=new Map(Object.entries(saved))
  const counts={accesses:0,writes:0,updates:0,urls:0}
  const storage={
    getItem:k=>store.get(k)??null,
    setItem(k,v){counts.writes++;store.set(k,v)}
  }
  globalThis.window={
    get localStorage(){
      counts.accesses++
      if(blocked)throw new Error('Storage unavailable')
      return storage
    }
  }
  globalThis.location=new URL('https://example.org/EMKit/'+search+'#solid')
  globalThis.history={state:{route:true},replaceState(state,title,url){
    assert.equal(state,this.state)
    counts.urls++
    globalThis.location=new URL(url)
  }}
  const media={}
  function preference(name,value){
    const listeners=[]
    media[name]={matches:value,change(matches){
      this.matches=matches
      for(const fn of listeners)fn(this)
    }}
    if(legacy)media[name].addListener=fn=>listeners.push(fn)
    else media[name].addEventListener=(type,fn)=>{
      assert.equal(type,'change')
      listeners.push(fn)
    }
    return media[name]
  }
  const mode=preference('(prefers-color-scheme: dark)',dark)
  const contrast=preference('(prefers-contrast: more)',more)
  const motion=preference('(prefers-reduced-motion: reduce)',reduce)
  globalThis.matchMedia=q=>media[q]
  const ids={},dataset={},meta={}
  for(const name of ['look','hide','settings','layout','panel','theme','canvas','contrast','motion','font','largeText']){
    const id=['look','hide','settings'].includes(name)?name:'pref-'+name
    ids[id]={setAttribute(k,v){this[k]=v},replaceChildren(...children){this.children=children}}
  }
  globalThis.document={documentElement:{dataset},getElementById:id=>ids[id],
    createElement:()=>({}),querySelector:q=>q==='meta[name="theme-color"]'?meta:null}
  const api=await import('../web/appearance.js?test='+sequence++)
  const firstFrame={name:api.theme.name,reduced:api.reduced}
  api.appearance(()=>counts.updates++)
  assert.equal(ids.settings.onclick,undefined)
  function choose(key,value){
    const target=ids['pref-'+key]
    if(key==='largeText')target.checked=value
    else target.value=value
    target.onchange({target})
  }
  return {api,ids,store,counts,dataset,firstFrame,meta,mode,contrast,motion,choose}
}

// Follow the OS across repeated changes without persisting those transitions.
{
  const {api,ids,counts,dataset,mode,contrast,motion,choose,meta}=await mount({search:'?theme=system'})
  assert.equal(ids['pref-theme'].value,'system')
  for(const dark of [true,false,true]){
    mode.change(dark)
    assert.equal(dataset.theme,dark?'dark':'light')
    assert.equal(dataset.canvasTheme,dataset.theme)
    assert.equal(api.theme.name,dataset.theme)
  }
  assert.equal(counts.updates,4)
  assert.equal(counts.writes,0)
  assert.equal(counts.urls,0)
  choose('canvas','dark')
  mode.change(false)
  assert.equal(dataset.theme,'light')
  assert.equal(meta.content,'#ffffff')
  assert.equal(api.theme.name,'dark')
  contrast.change(true)
  assert.equal(dataset.contrast,'true')
  assert.equal(api.theme.name,'dark')
  choose('canvas','auto')
  assert.equal(api.theme.name,'contrast')
  assert.equal(api.theme.ink,'#ffffff')
  assert.equal(typeof api.theme.veil,'function')
  choose('contrast','normal')
  assert.equal(dataset.contrast,'false')
  assert.equal(api.theme.name,'light')
  choose('canvas','contrast')
  assert.equal(dataset.contrast,'false')
  assert.equal(dataset.canvasTheme,'contrast')
  assert.equal(api.theme.name,'contrast')
  motion.change(true)
  assert.equal(api.reduced,true)
  assert.equal(dataset.motion,'reduce')
  choose('motion','full')
  motion.change(false)
  motion.change(true)
  assert.equal(api.reduced,false)
  choose('motion','auto')
  assert.equal(api.reduced,true)
}

// Explicit page and canvas choices stay independent of system colour changes.
for(const page of ['light','dark','contrast']){
  for(const canvas of ['auto','light','dark','contrast']){
    const {api,mode,dataset,firstFrame}=await mount({search:'?theme='+page+'&canvas='+canvas,reduce:true})
    const expected=canvas==='auto'?page:canvas
    assert.deepEqual(firstFrame,{name:expected,reduced:true})
    mode.change(true)
    mode.change(false)
    assert.equal(dataset.theme,page==='contrast'?'dark':page)
    assert.equal(dataset.contrast,String(page==='contrast'))
    assert.equal(api.theme.name,expected)
    assert.equal(dataset.canvasTheme,expected)
  }
}

// V23 storage wins over the original JSON. URL choices apply only for this
// visit unless the visitor actually changes the corresponding field.
{
  const saved={'physics-ui-layout':'plain','physics-ui-theme':'dark','physics-ui-lab-panel':'hidden',
    'physics-ui-lab-dock':'right','physics-ui-lab-largeText':'1','physics-ui-font-preview-v2':'optima',
    'emkit.appearance':JSON.stringify({layout:'workbench',panel:'left',theme:'light',canvas:'match',motion:'reduce'})}
  const {store,dataset,ids,api,choose}=await mount({search:'?theme=auto&state=1&p.count=4',saved})
  assert.equal(dataset.theme,'light')
  assert.equal(dataset.look,'academic')
  assert.equal(dataset.layout,'workbench','the controls stay where they are')
  assert.equal(dataset.canvasTheme,'light')
  assert.equal(dataset.previewFont,'optima')
  assert.equal(dataset.largeText,'true')
  assert.equal(dataset.panel,'hidden')
  assert.equal(api.reduced,true)
  ids.hide.onclick()
  assert.equal(dataset.panel,'right')
  assert.equal(ids.hide['aria-pressed'],'false')
  assert.equal(store.get('physics-ui-lab-panel'),'right')
  assert.equal(store.get('physics-ui-theme'),'dark')
  choose('panel','left')
  ids.hide.onclick()
  assert.equal(store.get('physics-ui-lab-dock'),'left')
  assert.equal(location.searchParams.get('dock'),'left')
  ids.hide.onclick()
  assert.equal(dataset.panel,'left')
  assert.equal(location.searchParams.has('dock'),false)
  choose('layout','workbench')
  assert.equal(store.get('physics-ui-layout'),'native')
  assert.equal(dataset.look,'modern')
  choose('font','cmu-sans')
  assert.equal(store.get('physics-ui-font-preview-v2'),'cmu-sans')
  choose('largeText',false)
  assert.equal(store.get('physics-ui-lab-largeText'),'0')
  ids.look.onclick()
  assert.equal(dataset.theme,'dark')
  assert.equal(location.searchParams.get('theme'),'dark')
  assert.equal(location.searchParams.get('p.count'),'4')
  assert.equal(location.hash,'#solid')
}

{
  const saved={'emkit.appearance':JSON.stringify({layout:'native',theme:'auto',font:'stix',panel:'left',canvas:'kit'})}
  const {mode,dataset,ids}=await mount({saved,legacy:true})
  assert.equal(dataset.previewFont,'stix')
  assert.equal(dataset.layout,'workbench')
  assert.equal(dataset.panel,'left')
  assert.equal(ids['pref-theme'].value,'system')
  mode.change(true)
  assert.equal(dataset.canvasTheme,'dark')
}
for(const layout of ['editorial','blueprint']){
  const {ids,dataset}=await mount({search:'?layout='+layout})
  assert.equal(dataset.layout,'workbench')
  assert.equal(dataset.theme,layout==='editorial'?'light':'dark')
  ids.look.onclick()
  assert.equal(location.searchParams.get('layout'),'workbench')
  assert.equal(location.searchParams.get('theme'),dataset.theme)
}

// Blocked or malformed storage should still leave the controls usable.
for(const blocked of [false,true]){
  const {ids,dataset,choose}=await mount({blocked,saved:{'emkit.appearance':'{bad'},more:true})
  assert.equal(dataset.contrast,'true')
  ids.look.onclick()
  assert.equal(dataset.theme,'light')
  assert.equal(dataset.contrast,'false')
  choose('contrast','more')
  assert.equal(dataset.contrast,'true')
}
{
  const {ids,api,mode,counts,choose,dataset}=await mount({search:'?embed=1&canvas=light&theme=system',
    saved:{'physics-ui-theme':'dark','physics-ui-lab-panel':'hidden','emkit.appearance':'{"motion":"reduce"}'}})
  assert.equal(dataset.embedded,'true')
  assert.equal(dataset.panel,'auto')
  assert.equal(api.reduced,false)
  assert.equal(dataset.theme,'light')
  mode.change(true)
  assert.equal(dataset.theme,'dark')
  assert.equal(api.theme.name,'light')
  ids.hide.onclick()
  choose('canvas','contrast')
  choose('font','plex')
  assert.equal(api.theme.name,'contrast')
  assert.equal(counts.accesses,0)
  assert.equal(counts.urls,0)
}
console.log('System appearance, canvas overrides, storage and embed isolation passed')

import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {createKitView,sceneLink} from '../web/kit-adapter.js'
import {labs,stages,routeFor,renderingRoles,explicitlyKept} from '../web/labs.js'
import {parse,sceneFor,demo} from '../web/settings.js'
import {restore} from '../web/scenes.js'
import {asURL} from '../web/embed.js'
import {popupPlacement} from '../web/ui/lab-popovers.mjs'
import {readingRole} from '../web/ui/reading-roles.mjs'

// Verify the vendored prototype files in either a checkout or a source ZIP.
const root=new URL('../',import.meta.url)
const lock=JSON.parse(readFileSync(new URL('labs-shared.lock',root),'utf8'))
function objectId(kind,data){
  return createHash('sha1').update(kind+' '+data.length+'\0').update(data).digest()
}
const blob=path=>objectId('blob',readFileSync(path))
function tree(url){
  const entries=readdirSync(url,{withFileTypes:true}).map(ent=>{
    const dir=ent.isDirectory()
    const key=ent.name+(dir?'/':'')
    const target=new URL(key,url)
    return {key,data:Buffer.concat([Buffer.from((dir?'40000':'100644')+' '+ent.name+'\0'),dir?tree(target):blob(target)])}
  })
  entries.sort((a,b)=>Buffer.compare(Buffer.from(a.key),Buffer.from(b.key)))
  return objectId('tree',Buffer.concat(entries.map(e=>e.data)))
}
for(const [path,pin] of Object.entries(lock.prototype.sources)){
  const digest=pin.tree?tree(new URL(path+'/',root)):blob(new URL(path,root))
  assert.equal(digest.toString('hex'),pin.tree??pin.blob,path)
}
for(const pin of Object.values(lock.baseline.sources)){
  if(pin.blob)assert.equal(blob(new URL(pin.path,root)).toString('hex'),pin.blob,pin.path)
}

const keys=Object.keys(demo.params)
const models=Object.values(labs).flatMap(lab=>lab.model)
assert.deepEqual(['mode',...models].sort(),keys.sort())
assert.deepEqual(Object.values(labs).flatMap(l=>l.modes).sort(),Object.keys(stages).sort())
for(const key of Object.keys(explicitlyKept))assert.ok(models.includes(key))
for(const [mode,fields] of Object.entries(renderingRoles)){
  assert.ok(routeFor(mode))
  for(const key of Object.keys(fields))assert.ok(!keys.includes(key))
}
let scene=sceneFor({}),updates=0,frames=0
const view=createKitView({
  read:()=>scene,apply:value=>{updates++;scene=value},playing:()=>false,
  canvas:()=>null,palette:()=>({name:'dark'})
})
const stop=view.on('frame',()=>frames++)
view.frame(6)
stop()
view.frame(8)
assert.equal(frames,1)
assert.equal(view.took,8)
globalThis.location={href:'https://example.org/sub/EMKit/?theme=dark&embed=1#antenna'}
for(const mode of Object.keys(stages)){
  view.set({mode})
  const link=asURL(view)
  assert.equal(view.fromURL(link).mode,mode)
  assert.equal(new URL(link).pathname,'/sub/EMKit/')
  assert.ok(!link.includes('theme=')&&!link.includes('embed='))
  assert.ok(view.demo.title)
}
view.set(parse('mode=solid, solid=car, solidAngle=32, elevation=15'))
const url=asURL(view)
assert.deepEqual(Object.fromEntries(new URL(url).searchParams),
  {state:'1','p.mode':'solid','p.solid':'car','p.solidAngle':'32','p.elevation':'15'})
const old=scene
assert.throws(()=>view.set(parse('solidAngle=0, elevation=400')))
assert.equal(updates,Object.keys(stages).length+1)
assert.equal(scene,old)
assert.equal(view.fromURL(url).radar.solid.name,'car')
assert.throws(()=>view.fromURL(url+'&p.mode=scope'))
assert.equal(view.fromURL(location.href),null)
const full=new URL(sceneLink(url,'solid',JSON.stringify(scene)))
assert.equal(full.search,'')
const saved=restore(JSON.parse(new URLSearchParams(full.hash.split('?')[1]).get('setup')))
assert.deepEqual(saved,scene)
delete globalThis.location
assert.equal(readingRole('−14 dB'),'number')
assert.equal(readingRole('Active'),'status')
for(const width of [320,390,768,1280,1920])for(const height of [480,720,1024]){
  for(const top of [4,height/2,height-60])for(const size of [410,530]){
    const box=popupPlacement({left:width-100,right:width-10,top,bottom:top+32},{width,height},size)
    assert.ok(box.left>=8&&box.width+box.left<=width-8)
    assert.ok((box.top??box.bottom)+box.maxHeight<=height-8)
  }
}
console.log('V23 source pins, declarations, settings, frame events and menu bounds passed')

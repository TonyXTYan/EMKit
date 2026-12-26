import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {asFrame,asPage,asURL} from '../web/embed.js'
import {readSettings} from '../web/ui/share-settings.mjs'

const title='RF & "light" <wave>\nApostrophe \' and </script> \u2028 \u2029'
const label='target + antenna #1 &x=2? 30° "波" </iframe>'
const demo={title,params:{mode:{value:'waves'},frequency:{value:2400},label:{value:''}}}
function settle(_,delta,base){
  const params={...base,...delta}
  params.frequency=Number(params.frequency)
  if(params.mode==='scope'&&!Object.hasOwn(delta,'frequency'))params.frequency=868
  return params
}
const params={mode:'scope',frequency:868,label}
const view={demo,params,settle,theme:{name:'light'}}
const restore=url=>readSettings(url,demo,settle)
const decode=attr=>attr.replaceAll('&gt;','>').replaceAll('&lt;','<').replaceAll('&quot;','"')
  .replaceAll('&#39;',"'").replaceAll('&#13;','\r').replaceAll('&#10;','\n').replaceAll('&amp;','&')

function checkScript(code,position){
  const frames=[]
  const script={after(el){assert.equal(position,'body');frames.push(el)}}
  const body={
    contains:el=>position==='body'&&el===script,
    append(el){assert.notEqual(position,'body');frames.push(el)}
  }
  let ready
  const document={
    currentScript:position==='module'?null:script,
    body:position==='head'?null:body,
    createElement(tag){assert.equal(tag,'iframe');return {style:{}}},
    addEventListener(event,fn,options){
      assert.equal(event,'DOMContentLoaded')
      assert.ok(options.once)
      ready=fn
    }
  }
  runInNewContext(code,{document})
  if(position==='head'){
    assert.equal(frames.length,0)
    document.body=body
    document.currentScript=null
    ready()
  }
  assert.equal(frames.length,1)
  return frames[0]
}

for(const base of ['https://example.org/','https://example.org/EMKit/labs/',
  'http://localhost:3000/demo%20site/index.html',"https://example.org/a&b/'folder/"]){
  globalThis.location={href:base+'?token=private&theme=contrast&foo=stale&p.old=old&embed=1#shape?setup=old'}
  const link=new URL(asURL(view))
  assert.equal(link.origin+link.pathname,base)
  assert.equal(link.hash,'')
  assert.deepEqual(Object.fromEntries(link.searchParams),{state:'1','p.mode':'scope','p.label':label})
  assert.deepEqual(restore(link),params)
  const raw=asFrame(view)
  assert.equal(raw.match(/<iframe/g).length,1)
  assert.equal(raw.match(/<\/iframe>/g).length,1)
  assert.match(raw,/&amp;/)
  assert.doesNotMatch(raw,/<script|<\/script>|<wave>|private|stale/)
  const src=decode(raw.match(/src="([^"]+)"/)[1])
  assert.equal(decode(raw.match(/title="([^"]+)"/)[1]),title)
  assert.deepEqual(restore(src),params)
  link.searchParams.set('embed','1')
  link.searchParams.set('theme','light')
  assert.equal(src,link.href)
  const code=asPage(view)
  assert.doesNotMatch(code,/[<>\u2028\u2029]|innerHTML|private|stale/)
  for(const placement of ['body','head','module']){
    const frame=checkScript(code,placement)
    assert.equal(frame.src,src)
    assert.equal(frame.title,title)
    assert.equal(frame.allowFullscreen,true)
    assert.equal(frame.loading,'lazy')
    assert.equal(frame.style.cssText,raw.match(/style="([^"]+)"/)[1])
  }
}

// An empty delta must override any saved settings. Theme metadata belongs
// only in the embed, even when the current location already has a theme.
globalThis.location={href:'https://name:secret@example.org/lab/?theme=dark#radar'}
const original={...view,params:{mode:'waves',frequency:2400,label:''}}
assert.equal(asURL(original),'https://example.org/lab/?state=1')
assert.deepEqual(restore(asURL(original)),original.params)
assert.match(asFrame({...original,theme:'dark'}),/theme=dark/)
assert.doesNotMatch(asFrame({...original,theme:'contrast'}),/theme=/)
assert.throws(()=>asURL({...view,params:{...params,frequency:'868'}}),/cannot be represented/)
globalThis.location={href:'data:text/plain,Not-a-web-location'}
assert.throws(()=>asPage(view),/HTTP/)
delete globalThis.location
console.log('Settings URL and embedded frame round trips passed')

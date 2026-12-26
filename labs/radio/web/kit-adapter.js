import {readSettings} from './ui/share-settings.mjs'
import {demo,sceneFor,settingsFor,settle} from './settings.js'
import {titleFor} from './labs.js'

// One bridge for the two linked models. The V23 host sees primitives and
// frame events. The sandbox continues to own geometry, history and playback.
export function createKitView({read,apply,playing,canvas,palette,backend}){
  const frames=new Set()
  return {
    get demo(){return {...demo,title:titleFor(read().mode)}},
    get params(){return settingsFor(read()).params},
    get theme(){return palette()},
    get playing(){return playing()},
    get main(){return {canvas:canvas()}},
    get using(){return {backend:backend?.()??'Canvas 2D'}},
    settle,
    set(delta){
      // Parse, settle and validate the entire proposal before changing history.
      const next=sceneFor(settle(demo,delta,this.params))
      apply(next)
    },
    fromURL(href){
      const params=readSettings(href,demo,settle)
      return params?sceneFor(params):null
    },
    on(type,fn){
      if(type!=='frame')throw Error('Unsupported lab event')
      frames.add(fn)
      return ()=>frames.delete(fn)
    },
    frame(ms){
      this.took=ms
      for(const fn of frames)fn()
    }
  }
}

export function sceneLink(href,lab,json){
  const u=new URL(href)
  u.username='';u.password='';u.search=''
  u.hash=lab+'?'+new URLSearchParams({setup:json})
  return u.href
}

import {installLabPopovers} from './ui/lab-popovers.mjs'
import {installLabExport} from './ui/lab-export.mjs'
import {installDebugPanel} from './ui/lab-debug.mjs'
import {installReadingRoles} from './ui/reading-roles.mjs'
import {asFrame,asPage,asURL} from './embed.js'
import {labs,renderingRoles,routeFor} from './labs.js'
import {parse} from './settings.js'
import {icon} from './icons.js'
import {download} from './extras.js'

const $=id=>document.getElementById(id)
function navigation(){
  const list=document.querySelector('.lab-list')
  for(const [id,lab] of Object.entries(labs)){
    const link=document.createElement('a')
    link.href='#'+id
    link.dataset.lab=id
    link.textContent=lab.title
    $('related').append(link)
    const item=link.cloneNode(false)
    item.innerHTML=icon(lab.icon)+'<div><h3>'+lab.title+'</h3><p>'+lab.summary+'</p></div>'
    list.append(item)
  }
}

// Keep native lab controls singletons. Only the stage determines which
// display fields are available. A change of menu never rebuilds a model.
export function installMenus(view,embedded){
  const root=document.documentElement
  navigation()
  installReadingRoles(document.querySelector('.demo'))
  const update=mode=>{
    document.body.dataset.demo=routeFor(mode)
    const roles=renderingRoles[mode]??{}
    root.dataset.renderingOptions=Object.keys(roles).join(',')
    $('rendering').hidden=!Object.keys(roles).length
    for(const [id,key] of [['pose-row','pose'],['heat','heat'],['wire-row','wire']]){
      const row=$(id)
      row.hidden=!Object.hasOwn(roles,key)
      if(!row.hidden){
        row.dataset.renderingRole=roles[key]
        row.dataset.renderingParam=key
      }
    }
    if(!embedded)$('save-angle').hidden=!['shape','solid'].includes(mode)
  }
  if(embedded){
    // Keep presentation controls accessible without the outside page chrome.
    $('simulation').append($('rendering'))
    return {update,reposition(){}}
  }
  const saving=document.querySelector('details.saving')
  const menu=installLabExport({
    view,saving,actions:document.querySelector('.lab-actions'),settle:view.settle,
    layout:$('pref-layout'),kit:'EMKit',name:'labs',embedded,
    advancedAPI:{parse,asFrame,asPage}
  })
  menu.querySelector('summary').id='export'
  const panel=menu.querySelector('.lab-export-panel')
  panel.id='menu'
  saving.hidden=false
  saving.querySelector('summary').textContent='Files and scenes'
  // The kit pilots can emit a complete vector figure. EMKit has raster fields
  // and one vector chart, so advertise only the actual supported exports.
  const quick=panel.querySelector('.lab-current-svg')
  const angular=document.createElement('button')
  angular.id='save-angle'
  angular.textContent='Save angular plot (SVG)'
  angular.onclick=()=>{
    const svg=$('aspect').cloneNode(true)
    svg.removeAttribute('tabindex')
    const [x,y,width,height]=svg.getAttribute('viewBox').split(/\s+/).map(Number)
    svg.setAttribute('width',String(width*3))
    svg.setAttribute('height',String(height*3))
    const bg=document.createElementNS('http://www.w3.org/2000/svg','rect')
    for(const [key,val] of Object.entries({x,y,width,height,fill:view.theme.paper}))bg.setAttribute(key,val)
    svg.prepend(bg)
    download(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}),'angular-response.svg')
  }
  saving.querySelector('.buttons').append(angular)
  quick.remove()

  const share=panel.querySelector('.lab-share-section')
  const button=share.querySelector('button'),output=share.querySelector('input'),status=share.querySelector('[role=status]')
  share.querySelector('p').textContent='Start a fresh run with the changed model parameters. Drawn paths begin at their first vertex.'
  button.onclick=async()=>{
    try{
      output.value=asURL(view)
      output.hidden=false
      try{await navigator.clipboard.writeText(output.value);status.textContent='Settings URL copied.'}
      catch{output.focus();output.select();status.textContent='Select and copy the URL.'}
    }catch(e){status.textContent=e.message}
  }
  const code=menu.querySelector('.lab-code-body')
  const hint=document.createElement('small')
  hint.textContent='Edit key=value pairs. Separate settings with commas or line breaks. Coordinates and target lists use JSON.'
  code.prepend(hint)
  // Build code from the active settings, never from unapplied edits.
  code.querySelector('p:last-child').textContent='Apply edits before copying code. Visitors need access to the hosting site.'
  const popovers=installLabPopovers(document)
  installDebugPanel(view,$('diagnostics'))
  return {update,reposition:popovers.schedule}
}

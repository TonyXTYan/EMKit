import {projects} from './pcb-projects.js'
import {beamAntenna,beams} from './pcb-beams.js'
import {boardSVG} from './pcb-drawings.js'
import {metrics} from './antenna.js'

const $=id=>document.getElementById(id)
const angle=n=>(n>0?'+':'')+String(n).replace('-','−')+'°'
const files={butler:'CST model',piggysat:'Altium board'}
const route=hash=>/^#pcb(?:\/|$)/.test(hash)

export function installPCB(load){
  const panel=$('pcb'),picker=$('pcb-picker'),index=$('pcb-index'),ports=$('pcb-ports')
  const sandbox=new URL($('pcb-sim').href)
  let current=projects[0],port=1,back='#antenna'
  function render(){
    const p=current,isArray=p.id==='butler'
    picker.value=p.id
    for(const b of index.children)b.setAttribute('aria-pressed',String(b.dataset.project===p.id))
    $('pcb-name').textContent=p.title
    $('pcb-author').textContent=p.author
    const design=({cubesat:'cubesat',patch:'patch',vivaldi:'vivaldi',ifa:'meander'})[p.id]
    const url=new URL(sandbox)
    if(design)url.searchParams.set('design',design)
    $('pcb-sim').href=url.href
    $('pcb-sim').textContent=design?'Try a simplified layout in the full-wave sandbox':'Open full-wave PCB sandbox'
    $('pcb-band').textContent=p.band
    $('pcb-evidence').textContent=p.evidence
    $('pcb-summary').textContent=p.summary
    $('pcb-file').href=p.design
    $('pcb-file').textContent=(files[p.id]||'KiCad board')
    $('pcb-repo').href=p.repo
    $('pcb-data').href=p.data
    $('pcb-license').href=p.licenseUrl
    $('pcb-license').textContent=p.license
    $('pcb-board').innerHTML=boardSVG(p.id,port)
    panel.querySelector('figcaption').textContent=isArray?'Illustration · colour shows column phase, with amber at 0°':'Illustration · use the original files for dimensions'
    $('pcb-beams').hidden=!isArray
    if(isArray){
      for(const b of ports.children)b.setAttribute('aria-pressed',String(+b.value===port))
      const peak=metrics(beamAntenna(port)).peakAzimuth
      $('pcb-comparison').textContent='EMKit '+angle(+peak.toFixed(1))+' · CST '+angle(beams[port-1].peak)
      $('pcb-load').textContent='Load input '+port+' in Antenna'
    }
    history.replaceState(history.state,'','#pcb/'+p.id+(isArray?'/'+port:''))
  }
  function choose(project){
    current=project
    render()
    panel.scrollTop=0
  }
  for(const p of projects){
    const b=document.createElement('button')
    b.dataset.project=p.id
    b.textContent=p.title
    const band=document.createElement('small')
    band.textContent=p.band
    b.append(band)
    b.onclick=()=>choose(p)
    index.append(b)
    const opt=document.createElement('option')
    opt.value=p.id
    opt.textContent=p.title+' · '+p.band
    picker.append(opt)
  }
  picker.onchange=()=>choose(projects[picker.selectedIndex])
  beams.forEach(({peak},i)=>{
    const b=document.createElement('button')
    b.value=i+1
    b.textContent=i+1
    b.title='Input '+(i+1)+' · CST '+angle(peak)
    b.onclick=()=>{port=i+1;render()}
    ports.append(b)
  })
  function open(){
    if(!panel.open){
      back=location.hash||'#antenna'
      panel.showModal()
    }
    choose(current)
  }
  panel.addEventListener('close',()=>{
    if(route(location.hash))history.replaceState(history.state,'',back)
  })
  $('pcb-load').onclick=()=>{
    panel.close()
    load(beamAntenna(port),port)
  }
  for(const a of document.querySelectorAll('[data-pcb]'))a.onclick=e=>{
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
    e.preventDefault()
    a.closest('dialog')?.close()
    open()
  }
  // The catalogue is a disclosure over a lab. It never creates a new
  // simulation mode or replaces the scene until a beam is explicitly loaded.
  return {
    open,
    visit(hash,initialise){
      if(!route(hash)){
        if(panel.open)panel.close()
        return false
      }
      const [,id,n]=hash.split('/')
      current=projects.find(p=>p.id===id)??projects[0]
      port=/^[1-8]$/.test(n)?+n:1
      initialise()
      open()
      return true
    }
  }
}

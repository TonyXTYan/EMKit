import {examples,restore} from './scenes.js'
import {icon} from './icons.js'
const key='emkit.saved-scenes.v2'
const $=id=>document.getElementById(id)

export function library({getData,currentLab,preset,apply,notice}){
  const dialog=$('library'),errors=$('file-error')
  let saved=[]
  function openScene(data){
    try{
      const scene=restore(data)
      apply(scene);dialog.close()
      notice('Scene loaded')
    }catch{errors.textContent='Could not open that scene. Choose an EMKit JSON file.'}
  }
  function persist(list){
    try{
      window.localStorage.setItem(key,JSON.stringify(list))
      saved=list
      errors.textContent=''
      paint()
      return true
    }catch{
      errors.textContent='Browser storage is unavailable or full. Use Export to save a JSON file.'
      return false
    }
  }
  function paint(){
    const container=$('saves')
    container.replaceChildren(...saved.map(({name,data},i)=>{
      const row=document.createElement('div'),open=document.createElement('button'),del=document.createElement('button')
      open.className='saved-name'
      open.textContent=name
      open.onclick=()=>openScene(data)
      del.innerHTML=icon('bin')
      del.title='Delete '+name
      del.setAttribute('aria-label',del.title)
      del.onclick=()=>{
        if(del.dataset.pending==='yes')persist(saved.filter((_,j)=>i!==j))
        else{
          del.textContent='Confirm delete';del.dataset.pending='yes'
          del.onblur=()=>{del.innerHTML=icon('bin');delete del.dataset.pending}
        }
      }
      row.append(open,del)
      return row
    }))
  }
  $('scenes').onclick=()=>{
    errors.textContent=''
    $('scene-name').value=''
    $('examples-heading').textContent=['Antenna starting points','Radar starting points','Target outlines','3D targets'][+currentLab()]
    $('examples').replaceChildren(...Object.entries(examples[+currentLab()]).map(([k,label])=>{
      const b=document.createElement('button')
      b.textContent=label
      b.onclick=()=>{dialog.close();preset(k)}
      return b
    }))
    try{
      const values=JSON.parse(window.localStorage.getItem(key)||'[]')
      if(Array.isArray(values))saved=values.filter(x=>typeof x?.name==='string'&&x.data)
    }catch{errors.textContent='Local storage unavailable. Export scenes as JSON to keep a copy.'}
    paint()
    dialog.showModal()
    dialog.scrollTop=0
  }
  $('save-form').onsubmit=e=>{
    e.preventDefault()
    const name=$('scene-name').value.trim()
    if(!name){errors.textContent='Enter a name for this scene.';return}
    if(persist([{name,data:getData()},...saved])){
      $('scene-name').value=''
      errors.textContent='Saved both labs in this browser.'
    }
  }
  $('import').onclick=()=>$('import-file').click()
  $('import-file').onchange=async e=>{
    const file=e.target.files[0]
    if(!file)return
    e.target.value=''
    if(file.size>500000){errors.textContent='Choose an EMKit JSON file under 500 KB.';return}
    try{openScene(JSON.parse(await file.text()))}catch{errors.textContent='This file could not be read as JSON.'}
  }
}

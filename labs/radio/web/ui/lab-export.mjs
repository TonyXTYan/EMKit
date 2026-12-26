import {settingsDelta,settingsURL} from './share-settings.mjs';
export function installLabExport({view,saving,actions,settle,layout,kit,name,embedded,advancedAPI}){
 if(!saving||!actions||embedded)return null;
 const doc=actions.ownerDocument;
 const make=(tag,text,parent)=>{const el=doc.createElement(tag);if(text)el.textContent=text;parent?.append(el);return el};
 const details=make('details','',actions);details.className='lab-export-options';
 const summary=make('summary','Export',details);
 const panel=make('div','',details);panel.className='lab-export-panel';
 const share=make('section','',panel);share.className='lab-share-section';
 make('h3','Share settings',share);
 make('p','Copy a link containing only changed parameters. It starts a fresh run with these settings; it is not a replay or a snapshot of the current time.',share);
 const shareBtn=make('button','Copy lab URL',share);shareBtn.type='button';
 const output=make('input','',share);output.type='text';output.readOnly=true;output.hidden=true;output.setAttribute('aria-label','Generated settings URL');
 const shareStatus=make('p','',share);shareStatus.setAttribute('role','status');
 shareBtn.onclick=async()=>{
  try{
   const url=settingsURL(location.href,settingsDelta(view.demo,view.params,settle));
   output.value=url;output.hidden=false;
   try{await navigator.clipboard.writeText(url);shareStatus.textContent='Copied settings URL.'}
   catch{output.focus();output.select();shareStatus.textContent='Select and copy this URL.'}
  }catch(e){shareStatus.textContent='Could not create a settings link: '+e.message}
 };
 const quick=make('section','',panel);quick.className='lab-current-svg';
 make('h3','Current view',quick);
 const svg=make('button','Save current view as SVG',quick);svg.type='button';
 make('p','Vector snapshot in the active simulation palette. The other export formats below offer their own background and size settings.',quick);
 const svgStatus=make('p','',quick);svgStatus.setAttribute('role','status');
 svg.onclick=()=>{
  try{
   const canvas=view.main?.canvas;
   const width=Math.max(1,canvas?.width??960),height=Math.max(1,canvas?.height??600);
   const scale=960/Math.max(width,height);
   const s=view.still({theme:view.theme,width:Math.round(width*scale)||1,height:Math.round(height*scale)||1});
   const blob=new Blob([s],{type:'image/svg+xml'}),url=URL.createObjectURL(blob),a=doc.createElement('a');a.href=url;a.download=kit+'-'+name+'-'+layout.value+'.svg';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
   svgStatus.textContent='Saved an SVG drawn in the active canvas palette.'
  }catch(e){svgStatus.textContent='SVG could not be exported: '+e.message}
 };
 saving.querySelector('summary').textContent='Picture, film, frames and readings';
 panel.append(saving);
 // Preserve native settings parsing and serializers in the export surface.
 const code=make('details','',panel);code.className='lab-code-export';
 make('summary','Settings as text & embed code',code);
 const codeBody=make('div','',code);codeBody.className='lab-code-body';
 const text=make('textarea','',codeBody);text.rows=4;text.spellcheck=false;text.setAttribute('aria-label','Settings as text');
 let edited=false;
 const format=()=>Object.entries(view.params).map(([k,v])=>k+'='+String(v)).join(', ');
 function updateText(){if(code.open&&!edited&&doc.activeElement!==text){const value=format();if(text.value!==value)text.value=value}}
 text.addEventListener('input',()=>{edited=true});
 code.addEventListener('toggle',()=>{if(code.open&&!edited)text.value=format()});
 view.on('frame',()=>{if(details.open)updateText()});
 const row=make('div','',codeBody);row.className='code-actions';
 const makeButton=(label,fn)=>{const b=make('button',label,row);b.type='button';b.onclick=fn;return b};
 const result=make('pre','',codeBody);result.hidden=true;result.tabIndex=0;result.setAttribute('aria-label','Generated export code');
 const status=make('p','',codeBody);status.setAttribute('role','status');
 async function copyText(value){
  result.textContent=value;result.hidden=false;
  try{await navigator.clipboard.writeText(value);status.textContent='Copied.'}
  catch{status.textContent='Select and copy the generated text below.'}
 }
 makeButton('Copy settings text',()=>copyText(text.value||format()));
 makeButton('Apply settings',()=>{try{view.set(advancedAPI.parse(text.value));edited=false;text.value=format();status.textContent='Applied.'}catch(e){status.textContent=e.message}});
 makeButton('Refresh text',()=>{edited=false;text.value=format();status.textContent='Current settings loaded.'});
 makeButton('Copy as a frame',()=>copyText(advancedAPI.asFrame(view)));
 makeButton('Copy as JavaScript',()=>copyText(advancedAPI.asPage(view)));
 if(kit==='QMKit'&&typeof advancedAPI.asSlide==='function')makeButton('Copy for a TeXCast slide',()=>copyText(advancedAPI.asSlide(view)));
 make('p','Portable frame and JavaScript exports retain native black/white themes, not preview-only layout or colour styling.',codeBody);
 const done=make('button','Done',panel);done.type='button';done.className='export-done';
 return details;
}

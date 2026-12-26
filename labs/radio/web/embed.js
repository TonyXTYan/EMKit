import {settingsDelta,settingsURL} from './ui/share-settings.mjs'

// Preserve the deployed pathname, including a subdirectory or index.html.
// The model parameters identify the lab and view, independent of the hash.
export function asURL(view){
  const page=new URL(location.href)
  if(page.protocol!=='https:'&&page.protocol!=='http:')throw Error('A lab link needs an HTTP or HTTPS address.')
  page.username=''
  page.password=''
  page.search=''
  page.hash=''
  return settingsURL(page.href,settingsDelta(view.demo,view.params,view.settle))
}

function frameSettings(view){
  const url=new URL(asURL(view))
  url.searchParams.set('embed','1')
  const palette=view.theme
  const theme=typeof palette==='string'?palette:palette?.name
  if(theme==='light'||theme==='dark')url.searchParams.set('theme',theme)
  return {src:url.href,title:String(view.demo.title||'EMKit lab')}
}

const style='display: block; width: 100%; height: 720px; border: 0'
const entities={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','\r':'&#13;','\n':'&#10;'}
const attribute=value=>value.replace(/[&<>"'\r\n]/g,ch=>entities[ch])

export function asFrame(view){
  const {src,title}=frameSettings(view)
  return `<iframe src="${attribute(src)}" title="${attribute(title)}"
  style="${style}" loading="lazy" allowfullscreen></iframe>`
}

// JSON quoting handles JavaScript strings. Escape HTML delimiters separately
// so the generated snippet can also be pasted inside an inline script.
const literal=value=>JSON.stringify(value).replace(/[<>&\u2028\u2029]/g,
  ch=>'\\u'+ch.charCodeAt(0).toString(16).padStart(4,'0'))

export function asPage(view){
  const {src,title}=frameSettings(view)
  return `;(function () {
  const script = document.currentScript;
  const frame = document.createElement('iframe');
  frame.title = ${literal(title)};
  frame.style.cssText = '${style}';
  frame.loading = 'lazy';
  frame.allowFullscreen = true;
  frame.src = ${literal(src)};
  function place() {
    if (script && document.body.contains(script)) script.after(frame);
    else document.body.append(frame);
  }
  if (document.body) place();
  else document.addEventListener('DOMContentLoaded', place, {once: true});
})();`
}

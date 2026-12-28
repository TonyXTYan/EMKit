// Hosted pages are built from native declarations. The portable NMR file,
// embedded routes and specialised radio interfaces are kept independent.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { labs as radioLabs } from '../radio/web/labs.js';
import { waveLabs } from './waves.mjs';
import { demos, manifest, still } from '../index.js';
import { sheet } from './look.mjs';
const labs=fileURLToPath(new URL('..',import.meta.url));
const site=join(labs,'site');
const baseline='8bab870d70080de9ea2fb27e123c3f4cf722bed5';
const repo='https://github.com/TonyXTYan/EMKit';
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const assetFiles=['home-refinement.css','unified-kit.css','em-motion.mjs','unified-kit.mjs','reading.css','unified-home-actions.css','unified-footer.css','showcase-info.css'];
export const hostedCards=()=>[
 ...manifest(demos).map(x=>({id:x.name,title:x.title,description:x.purpose,scope:x.model,doc:x.name==='nmr'?'docs/labs.html':'docs/nmr.html',shared:true,poster:true})),
 ...Object.entries(waveLabs).map(([id,x])=>({id,title:x.title,description:x.summary,scope:x.limit,doc:`docs/${id}.html`,shared:true,poster:id!=='metasurface'})),
 ...Object.entries(radioLabs).map(([id,x])=>({id,title:x.title,description:x.summary,scope:x.note,doc:'docs/radio.html',shared:false,poster:false})),
 {id:'pcb',title:'PCB antenna sandbox',description:'Explore a printed circuit board with the native workbench.',doc:'docs/pcb.html',shared:false,poster:false}
];
// Only excerpts whose exact source line is present on the known revision.
const evidence=JSON.parse(readFileSync(join(site,'evidence.json'),'utf8'));
function evidenceFor(card){
 const e=evidence.find(x=>x.id===card.id);
 if(!e)return {code:'',url:'',guide:card.doc};
 const lines=readFileSync(join(labs,'..',e.source),'utf8').split('\n');
 // The immutable source URL points to the audited base line; later drawing-only
 // changes may move it. The excerpt must still be present in the native source.
 if(!lines.some(line=>line.includes(e.code)))throw Error(`Source excerpt no longer verified: ${e.source}:${e.line}`);
 return {code:e.code,url:`${repo}/blob/${baseline}/${e.source}#L${e.line}`,guide:e.guide};
}
function pictures(card){
 if(!card.poster)return '<span class="picture native-only-preview">Native experiment<br><small>Open the workbench</small></span>';
 return `<span class="picture"${card.id==='spin-echo'?' data-em-motion':''}><img class="when-light" src="lab/stills/${card.id}-light.svg" alt="" decoding="async"><img class="when-dark" src="lab/stills/${card.id}-dark.svg" alt="" decoding="async"></span>`;
}
function card(x){
 const e=evidenceFor(x);
 return `<li><a class="card" data-kit-destination="lab" href="lab/${x.id}/" data-example="${esc(e.code)}" data-example-language="JavaScript" data-example-source="${esc(e.url)}" data-example-doc="${esc(e.guide)}">${pictures(x)}<h3>${esc(x.title)}</h3><p>${esc(x.description)}</p><span class="pilot-tag">${x.shared?'Shared workbench':'Original interface'}</span></a></li>`;
}
export function verifySharedUI(){
 const lock=JSON.parse(readFileSync(join(labs,'../labs-shared.lock'),'utf8'));
 if(!/^[a-f0-9]{40}$/.test(lock.revision)) throw Error('Shared UI pin must be immutable');
 const vendor=join(labs,'..',lock.vendor),bytes=readFileSync(join(vendor,'core-manifest.json'));
 if(createHash('sha256').update(bytes).digest('hex')!==lock.manifest_sha256)throw Error('Shared UI manifest changed');
 const manifest=JSON.parse(bytes);
 for(const [file,digest] of Object.entries(manifest.files)) {
  if(!/^[a-z0-9.-]+$/.test(file)||createHash('sha256').update(readFileSync(join(vendor,file))).digest('hex')!==digest)throw Error('Shared UI file changed: '+file);
 }
}
export function writeHosted(out){
 verifySharedUI();
 cpSync(join(site,'shared-ui'),join(out,'shared-ui'),{recursive:true});
 for(const f of assetFiles)cpSync(join(site,f),join(out,f));
 writeFileSync(join(out,'site.css'),sheet(join(labs,'style.css'))+readFileSync(join(site,'site-presentation.css'),'utf8'));
 const stills=join(out,'lab/stills');mkdirSync(stills,{recursive:true});
 // Scientific SVG stills for the two reviewed wave labs were rendered from the pinned native revision.
 for(const id of ['slab','poling'])for(const theme of ['light','dark'])cpSync(join(site,'stills',`${id}-${theme}.svg`),join(stills,`${id}-${theme}.svg`));
 // Magnetic resonance previews are freshly rendered by the native headless API.
 for(const theme of ['light','dark']){
  writeFileSync(join(stills,`nmr-${theme}.svg`),still('nmr',{theme,width:510,height:314,seed:7}));
  for(let i=0;i<12;i++){
   const svg=still('spin-echo',{theme,width:510,height:314,seed:7,time:20*i});
   writeFileSync(join(stills,`echo-${theme}-${i}.svg`),svg);
   if(i===0)writeFileSync(join(stills,`spin-echo-${theme}.svg`),svg);
  }
 }
 const cards=hostedCards(); if(cards.length!==10||new Set(cards.map(x=>x.id)).size!==10)throw Error('Unexpected native catalogue');
 // Preserve the former hosted root as a real offline-capable file, plus explicit old hash links.
 cpSync(join(out,'index.html'),join(out,'original.html'));
 const css=['site.css','shared-ui/v85/typography.css','shared-ui/v85/site-nav.css','shared-ui/v85/home.css','shared-ui/v85/compact-home.css','shared-ui/v85/catalogue.css','reading.css','showcase-info.css','unified-kit.css','unified-home-actions.css','unified-footer.css','home-refinement.css'];
 const redirect=`<script>{const q=new URLSearchParams(location.search),id=location.hash.slice(1);if(['nmr','spin-echo'].includes(id)){const u=new URL('lab/'+id+'/',location.href);u.search=location.search;location.replace(u.href)}else if(!id&&['seed','ratio','mhz','time','tau','echo','play'].some(k=>q.has(k))){const u=new URL('original.html',location.href);u.search=location.search;location.replace(u.href)}}</script>`;
 const page=`<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Electromagnetic physics · EMKit</title><meta name="description" content="Interactive electromagnetic experiments, models and verification"><meta name="theme-color" content="#000000"><link rel="icon" href="radio/signal.svg">${css.map(x=>`<link rel="stylesheet" href="${x}">`).join('')}${redirect}</head>
<body class="catalogue-page kit-home kit-home-v45 kit-home-v49 kit-unified" data-kit-page="showcase" data-kit-unified="EMKit"><a class="skip" href="#main">Skip to content</a><nav class="kit-site-nav" aria-label="Kit navigation"><a href="#main" class="kit-nav-name">EMKit</a><a href="#catalogue">Simulations</a><a href="#library">Library</a><a data-kit-destination="docs" href="docs/">Documentation</a><a href="${repo}">GitHub</a></nav>
<main id="main" class="compact-home-content"><header class="compact-intro"><div><h1>Electromagnetic physics</h1><p>Explore waves, fields, materials and magnetic resonance through native simulations. Model descriptions and independent checks identify each experiment's limits.</p></div><figure class="em-hero">${pictures(cards.find(x=>x.id==='spin-echo'))}<figcaption>Spin echo · native ensemble model <button id="play-intro" type="button">Play with it</button></figcaption></figure></header><div id="intro-live" class="em-live-intro"></div>
<section id="labs" class="unified-catalogue" aria-labelledby="labs-title"><h2 id="labs-title">Simulations</h2><p>Five shared workbenches and five specialised native interfaces.</p><div id="catalogue"></div><div class="shared-ui-choices"><label for="catalogueLayout">Theme <select id="catalogueLayout"><option value="native">Modern</option><option value="plain">Academic</option></select></label><label for="catalogueTheme">Appearance <select id="catalogueTheme"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option><option value="contrast">High contrast</option></select></label></div><ul class="native-lab-grid grid">${cards.map(card).join('')}</ul></section>
<section class="unified-library" id="library" aria-labelledby="library-title"><h2 id="library-title">Library and examples</h2><section><h3>Models and conventions</h3><p><a data-kit-destination="docs" href="docs/conventions.html">Units and conventions</a> · <a data-kit-destination="docs" href="docs/field-api.html">Field API</a> · <a data-kit-destination="docs" href="docs/worked-examples.html">Worked examples</a></p></section><section><h3>Verification and evidence</h3><p><a data-kit-destination="docs" href="docs/physics-checks.html">Physics checks</a> · <a data-kit-destination="docs" href="docs/shared-evidence.html">NMR evidence</a> · <a href="docs/sources.json">Source manifest</a></p></section></section>
<footer class="compact-footer"><a data-kit-destination="docs" href="docs/">Documentation</a><a href="original.html">Portable NMR file</a><a href="${repo}/tree/${baseline}">Evidence revision</a></footer></main>
<script type="module" src="shared-ui/v85/catalogue-v50.mjs"></script><script type="module" src="shared-ui/v85/site-nav.mjs"></script><script type="module" src="em-motion.mjs"></script><script type="module" src="unified-kit.mjs"></script></body></html>`;
 writeFileSync(join(out,'index.html'),page+'\n');
 // Preserve historic navigation names and URL parameters, even in nested project mounts.
 for(const [name,hash] of [['showcase','catalogue'],['library','library']]){
  const folder=join(out,name);mkdirSync(folder,{recursive:true});
  writeFileSync(join(folder,'index.html'),`<!doctype html><html lang="en-GB"><meta charset="utf-8"><title>EMKit · ${name}</title><link rel="canonical" href="../#${hash}"><a href="../#${hash}">Open EMKit ${name}</a><script>{const u=new URL('../',location.href);u.search=location.search;u.hash=location.hash||'#${hash}';location.replace(u.href)}</script></html>`);
 }
 const hashes=Object.fromEntries(['slab','poling'].flatMap(id=>['light','dark'].map(theme=>`${id}-${theme}.svg`)).map(f=>[f,createHash('sha256').update(readFileSync(join(stills,f))).digest('hex')]));
 writeFileSync(join(out,'showcase-evidence.json'),JSON.stringify({kit:'EMKit',revision:baseline,records:cards.map(x=>({...x,evidence:evidenceFor(x)})),reviewedStillSha256:hashes},null,2)+'\n');
}

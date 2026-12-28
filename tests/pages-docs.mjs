// Run against the complete Pages build. The portable lab test suite can
// still run without Pandoc or a dist directory.
import test from "node:test";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { runInNewContext } from "node:vm";

const base = new URL("https://example.org/EMKit/");
const read = path => readFileSync("dist/" + path, "utf8");

test("Pages includes the guides, equations and links from the lab catalogue", () => {
  const index = read("docs/index.html");
  assert.match(index, /<h1>EMKit documentation<\/h1>/);
  assert.match(read("docs/maxwell.html"), /<math /);
  assert.match(read("docs/pcb.html"), /<iframe .*src="\.\.\/embed\/pcb\//);
  for (const file of readdirSync("docs").filter(f => f.endsWith(".md"))) {
    assert.ok(index.includes('href="' + file.replace(/\.md$/, ".html") + '"'), file);
  }
  for (const name of ["slab", "metasurface", "poling"]) {
    const guide = read("docs/" + name + ".html");
    assert.ok(guide.includes('src="../embed/' + name + '/"'));
    const lab = read("lab/" + name + "/index.html");
    assert.ok(lab.includes('href="../../docs/' + name + '.html"'));
  }
  for (const route of ["lab/slab/", "lab/metasurface/", "lab/poling/", "", "lab/pcb/", "lab/antenna/", "lab/radar/", "lab/nmr/", "lab/spin-echo/"]) {
    const page = read(route + "index.html");
    const url = new URL(route, base);
    assert.ok([...page.matchAll(/href="([^"]*docs\/)"/g)].some(m =>
      new URL(m[1], url).href === base.href + "docs/"), route);
  }
});

test("Every local documentation link, fragment and embed resolves under a project prefix", () => {
  for (const file of readdirSync("dist/docs").filter(f => f.endsWith(".html"))) {
    const path = "docs/" + file;
    const page = read(path);
    for (const [, link] of page.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const url = new URL(link.replaceAll("&amp;", "&"), new URL(path, base));
      if (url.origin !== base.origin) continue;
      const context = path + " → " + link;
      assert.ok(url.pathname.startsWith(base.pathname), context);
      const target = url.pathname.slice(base.pathname.length).replace(/(^|\/)$/, "$1index.html");
      assert.ok(existsSync("dist/" + target), context);
      if (url.hash && target.startsWith("docs/")) {
        assert.ok(read(target).includes('id="' + decodeURIComponent(url.hash.slice(1)) + '"'), context);
      }
    }
  }
});

test("The source index covers each native and solver guide once with its own anchors and hash", () => {
  const {repo, revision, guides} = JSON.parse(read("docs/sources.json"));
  assert.equal(repo, "https://github.com/TonyXTYan/EMKit");
  assert.equal(revision, /^[0-9a-f]{40}$/.test(process.env.GITHUB_SHA ?? "") ? process.env.GITHUB_SHA : null);
  const expected = ["js/README.md", "labs/radio/README.md"];
  for (const folder of ["docs", "js/docs"]) {
    for (const file of readdirSync(folder)) if (file.endsWith(".md")) expected.push(folder + "/" + file);
  }
  assert.deepEqual(guides.map(g => g.source).sort(), expected.sort());
  assert.equal(new Set(guides.map(g => g.route)).size, guides.length);
  const actual = readdirSync("dist/docs").filter(name => name.endsWith(".html"));
  assert.deepEqual(actual.sort(), ["index.html", ...guides.map(g => g.route)].sort(),
    "Unexpected guide files in dist/docs. Check for stale output after moving a page.");
  const index = read("docs/index.html");
  for (const {source,route,title,group,sha256,headings,lab} of guides) {
    const page = read("docs/" + route);
    assert.equal(sha256, createHash("sha256").update(readFileSync(source)).digest("hex"), source);
    assert.ok(index.includes('href="' + route + '">' + title + '</a>') && index.includes(group), source);
    assert.ok(page.includes('href="' + repo + '/blob/' + (revision ?? "main") + "/" + source + '"'), source);
    assert.ok(page.includes('href="sources.json"'), source);
    assert.ok(headings.length && headings[0].level === 1, source);
    assert.equal(new Set(headings.map(h => h.anchor)).size, headings.length, source);
    for (const {level,anchor} of headings)
      assert.ok(page.includes('<h' + level + ' id="' + anchor + '"'), source + "#" + anchor);
    if (lab) assert.ok(page.includes('href="' + lab.replaceAll("&", "&amp;") + '"'), source);
  }
  assert.match(read("docs/solver-inverse.html"), /<math /);
  assert.match(read("docs/worked-examples.html"), /href="solver-ports.html"/);
});

test("Hash destinations and board links resolve in static site checks", () => {
  for (const path of ["original.html", "lab/nmr/index.html", "lab/spin-echo/index.html"]) {
    const html = read(path);
    for (const name of ["nmr", "spin-echo"]) {
      assert.ok(html.includes('href="#' + name + '"'));
      assert.equal(html.split('id="' + name + '"').length, 2);
    }
  }
  for (const id of ["antenna", "radar", "solid", "shape"]) {
    assert.ok(read("radio/board/index.html").includes('href="../../lab/' + id + '/"'));
    assert.ok(existsSync("dist/lab/" + id + "/index.html"));
  }
});


test("Hosted catalogue uses the complete native inventory and immutable evidence under a project mount", () => {
  const html=read("index.html");
  const expected=["nmr","spin-echo","slab","metasurface","poling","antenna","pcb","radar","shape","solid"].sort();
  const cards=[...html.matchAll(/<a class="card" data-kit-destination="lab" href="lab\/([a-z-]+)\/"([^>]+)>/g)];
  assert.deepEqual(cards.map(x=>x[1]).sort(),expected);
  assert.equal((html.match(/>Shared workbench</g)||[]).length,5);
  assert.equal((html.match(/>Original interface</g)||[]).length,5);
  for(const [,id,attrs] of cards) {
    assert.ok(existsSync(`dist/lab/${id}/index.html`));
    const path=attrs.match(/data-example-doc="([^"]+)"/)[1];
    assert.ok(existsSync(`dist/${path}`),id);
    const url=attrs.match(/data-example-source="([^"]*)"/)[1];
    if(url)assert.match(url,/github\.com\/TonyXTYan\/EMKit\/blob\/[a-f0-9]{40}\/.+#L[0-9]+$/);
  }
  for(const [,href] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const url=new URL(href.replaceAll("&amp;","&"),base);
    if(url.origin!==base.origin||!['http:','https:'].includes(url.protocol))continue;
    assert.ok(url.pathname.startsWith(base.pathname),href);
    const path=url.pathname.slice(base.pathname.length).replace(/(^|\/)$/, "$1index.html");
    assert.ok(existsSync(`dist/${path}`),href);
  }
  const inventory=JSON.parse(read("showcase-evidence.json"));
  assert.deepEqual(inventory.records.map(x=>x.id).sort(),expected);
  assert.equal(Object.keys(inventory.reviewedStillSha256).length,4);
  for(const [file,digest] of Object.entries(inventory.reviewedStillSha256))
    assert.equal(createHash("sha256").update(readFileSync(`dist/lab/stills/${file}`)).digest("hex"),digest);
  assert.doesNotMatch(html,/private preview|chatgpt\.site|\/review\/|ThermoKit/i);
});

test("Legacy root hash and showcase/library alias preserve settings and a project prefix",()=>{
  function resolve(path,input){
    let next;
    const url=new URL(input,base);
    const page=read(path);
    const script=page.match(/<script>(.*?)<\/script>/s)[1];
    runInNewContext(script,{URL,URLSearchParams,location:{href:url.href,search:url.search,hash:url.hash,replace:v=>{next=v}}});
    return next;
  }
  assert.equal(resolve("index.html","?seed=42#nmr"),base.href+"lab/nmr/?seed=42");
  assert.equal(resolve("index.html","?time=150#spin-echo"),base.href+"lab/spin-echo/?time=150");
  assert.equal(resolve("index.html","?seed=42"),base.href+"original.html?seed=42");
  assert.equal(resolve("index.html","?layout=plain"),undefined);
  assert.equal(resolve("showcase/index.html","showcase/?size=160&theme=light#featured-labs"),base.href+"?size=160&theme=light#featured-labs");
  assert.equal(resolve("library/index.html","library/?theme=dark"),base.href+"?theme=dark#library");
});

test("Hosted wave workbenches retain original routes and a single native model mount",()=>{
  for(const id of ["slab","metasurface","poling"]){
    const page=read(`lab/${id}/index.html`),original=read(`lab/${id}/original.html`),embed=read(`embed/${id}/index.html`);
    assert.equal((page.match(/id="field"/g)||[]).length,1);
    assert.equal((page.match(/id="controls"/g)||[]).length,1);
    for(const control of ["pop-controls","redock","pref-size","pref-motion","settings","diagnostics"]) assert.ok(page.includes(`id="${control}"`),id+":"+control);
    assert.ok(page.includes('src="../../labs/wave-hosted/workbench.js"'));
    for(const native of [original,embed]){
      assert.ok(native.includes('src="../../labs/waves/workbench.js"'));
      assert.doesNotMatch(native,/wave-hosted|id="pop-controls"/);
    }
  }
  const adapter=read("labs/wave-hosted/workbench.js");
  assert.match(adapter,/mount\(ui\);/);
  assert.equal((adapter.match(/mount\(ui\);/g)||[]).length,1);
});

test("Agent docs index binds the actual generated guide bytes to native Markdown",()=>{
  const a=JSON.parse(read("docs/agent-index.json"));
  const source=JSON.parse(read("docs/sources.json"));
  assert.equal(a.kit,"EMKit");assert.equal(a.pages.length,source.guides.length);
  assert.equal(a.source_manifest_sha256,createHash("sha256").update(readFileSync("dist/docs/sources.json")).digest("hex"));
  for(const entry of a.pages){
    assert.equal(entry.html_sha256,createHash("sha256").update(readFileSync("dist/docs/"+entry.human_route)).digest("hex"));
    assert.equal(entry.source_sha256,createHash("sha256").update(readFileSync(entry.source_path)).digest("hex"));
  }
  assert.match(read("docs/index.html"),/guide-index\.js/);
  assert.match(read("docs/index.html"),/data-kit-view/);
});

test("Hosted homepage uses the compact hero and waves keep typeface controls debug-only",()=>{
  const home=read("index.html");
  assert.match(home, /class="[^"]*kit-home-v45[^"]*"[^>]*data-kit-page="showcase"/);
  const css=read("home-refinement.css");
  assert.match(css,/\.kit-home-v49 \.compact-intro\{align-items:center;grid-template-columns:/);
  assert.match(css,/\.em-hero \.picture img\{position:absolute;inset:0;/);
  assert.match(css,/\.native-topic-bin\.pinned-row\{padding:6px 0 8px\}/);
  assert.match(css,/\.em-hero figcaption\{flex-wrap:wrap;/);
  for(const id of ["slab","metasurface","poling"]){
    const page=read(`lab/${id}/index.html`),original=read(`lab/${id}/original.html`);
    assert.match(page,/<h2 id="view-title">View<\/h2>/);
    assert.match(page,/<label id="debug-typeface" hidden>Typeface<select id="pref-font">/);
    assert.doesNotMatch(original,/id="debug-typeface"/);
  }
  // Exercise the actual emitted appearance module's initialization in a small
  // document shim; native rendering and interaction are checked separately.
  const module=read("radio/appearance-wave.js").replace(/^import .*$/gm,"")
    .replace(/^export /gm,"");
  function initialFont(search,storedFont){
    const url=new URL("lab/slab/"+search,base);
    const root={dataset:{wave:"slab"},style:{}};
    let changed;
    const storage={getItem:k=>k==="physics-ui-font-preview-v2"?storedFont:null};
    runInNewContext(module,{
      URL,URLSearchParams,location:{href:url.href,search:url.search},
      document:{documentElement:root,getElementById:id=>id==="pref-size"?{}:null,querySelector:()=>null},
      window:{localStorage:storage},history:{replaceState:(_a,_b,next)=>changed=next.href},
      appearanceThemes:["system","light","dark","contrast"],
      fontChoices:[["default","Default"],["stix","STIX"],["optima","Optima"]],
      normalizeLayout:()=>"workbench",normalizeTheme:()=> "light",
      dress:()=>{root.dataset.theme="light"},palette:()=>({}),themeOf:()=>({}),
      themes:{light:{paper:"#fff"},dark:{paper:"#000"}}
    });
    return {font:root.dataset.previewFont,url:new URL(changed??url.href)};
  }
  for(const search of ["","?font=stix","?debug=0&font=stix"]){
    const result=initialFont(search,"stix");
    assert.equal(result.font,"default");
    assert.equal(result.url.searchParams.has("font"),false);
  }
  assert.equal(initialFont("?debug=1&font=stix","default").font,"stix");
});

test("Hosted NMR pages distinguish canonical related routes from portable hash navigation",()=>{
  for(const name of ["nmr","spin-echo"]){
    const page=read(`lab/${name}/index.html`);
    assert.match(page,/data-hosted-lab="true"/);
    assert.match(page,/<link rel="stylesheet" href="..\/..\/shared-ui\/v85\/typography.css">/);
    assert.match(page,/related\.href="\.\.\/"\+next\.name\+"\/"/);
    assert.match(page,/else related.href=next.routes.standalone/);
    assert.match(page,/#related\[data-kit-destination\]/);
    const other=name==="nmr"?"spin-echo":"nmr";
    assert.equal(new URL("../"+other+"/",new URL("lab/"+name+"/",base)).href,base.href+"lab/"+other+"/");
  }
  assert.doesNotMatch(read("original.html"),/<body[^>]*data-hosted-lab=/);
});

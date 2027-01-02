// Run against the complete Pages build. The portable lab test suite can
// still run without Pandoc or a dist directory.
import test from "node:test";
import vm from "node:vm";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { PICTURES, reading } from "../labs/tools/front.mjs";
import { native } from "../labs/tools/native.mjs";
import { held } from "../labs/tools/pages/kept.mjs";
import { about, known } from "../labs/tools/pages/parts.mjs";
import { changed } from "../labs/tools/pages/take.mjs";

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
  for (const path of ["lab/nmr/", "lab/spin-echo/"]) {
    const html = read(path + "index.html");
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

test("The front page has every lab with a picture, and each lab has one way back to it", () => {
  const front = read("index.html");
  const names = [...front.matchAll(/<li data-name="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual([...names].sort(), readdirSync("dist/lab").filter(name => name !== "index.html").sort());
  assert.deepEqual([...known("EMKit")].sort(), [...names].sort(), "every lab has its area, level, tags and related labs, in kit.json");
  for (const [, name, title] of front.matchAll(/<li data-name="([^"]+)"[\s\S]*?<h3>([^<]+)<\/h3>/g)) assert.equal(about("EMKit", name).title, title, "a lab has the same title in kit.json as in its own code");
  const local = (route, page) => {
    for (const [, link] of page.replace(/<script>[\s\S]*?<\/script>/g, "").matchAll(/(?:href|src)="([^"#][^"]*)"/g)) {
      const url = new URL(link.replaceAll("&amp;", "&"), new URL(route, base));
      if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) continue;
      const target = url.pathname.slice(base.pathname.length).replace(/(^|\/)$/, "$1index.html");
      assert.ok(existsSync("dist/" + target), route + " → " + link);
    }
  };
  local("", front);
  for (const name of names) {
    const page = read("lab/" + name + "/index.html");
    if (Object.hasOwn(native, name)) { // made with the bar of all kits from the start, and with a page that explains it
      const {docs, lean} = reading(name, "../../"), [file, id] = docs.to.replace("../../", "").split("#");
      assert.equal(page.split('<div class="head labbar">').length, 2, name);
      const [, bar] = /<div class="head labbar">([\s\S]*?)<\/div>/.exec(page);
      const places = ['class="all" href="../../"', 'class="read" href="explained/"', 'class="tool link"', 'class="tool side"', 'class="tool full"', 'class="look"'].map((it) => bar.indexOf(it));
      assert.ok(!places.includes(-1), name);
      assert.deepEqual(places, [...places].sort((a, b) => a - b), name);
      assert.equal(page.split('id="related-labs"').length, 2, name);
      assert.ok(read(file).includes(`id="${id}"`), `${name} → ${docs.to}`);
      const words = read("lab/" + name + "/explained/index.html");
      assert.ok(page.includes(`href="${docs.to}"`) && words.includes(`href="../${docs.to}"`), `${name}: both of its pages lead to its documentation`);
      for (const {to} of lean) assert.ok(page.includes(`href="${to}"`), `${name}: what Lean has proved is under the lab`);
      local("lab/" + name + "/", page);
      local("lab/" + name + "/explained/", words);
      continue;
    }
    assert.equal(page.split('class="all" id="all" href="../../"').length, 2, name);
    // The bar is the one of every kit: the way back, where to read more, what only this lab has, always in one order, and then the tools.
    const [, bar] = /<header id="lab-bar"[^>]*>([\s\S]*?)<\/header>/.exec(page);
    assert.equal(page.split("<header").length, 2, `${name}: one bar`);
    const own = [...bar.replace(/<div class="lab-view-panel">[\s\S]*?<\/details>/, "").matchAll(/(?:class="tool word"[^>]*|<summary[^>]*)>([^<]+)</g)].map(([, words]) => words);
    assert.ok(own.includes("Guide"), name);
    const order = ["Scenes", "Designs", "Import", "Simulation", "Guide", "View", "Export"];
    assert.deepEqual(own, order.filter((it) => own.includes(it)), name);
    const places = ['class="all"', 'class="read"', 'class="own"', 'class="tool link"', 'class="tool side"', 'class="tool full"', 'class="look"'].map((it) => bar.indexOf(it));
    assert.ok(!places.includes(-1), name);
    assert.deepEqual(places, [...places].sort((a, b) => a - b), name);
    assert.ok(!/<button\b[^>]*id="all(-labs)?"/.test(page), name);
    assert.equal(page.split('id="related-labs"').length, 2, name);
    const {docs, lean} = reading(name, "../../");
    const [file, id] = docs.to.replace("../../", "").split("#");
    assert.ok(!id || read(file).includes(`id="${id}"`), `${name} → ${docs.to}`);
    assert.ok(page.includes(`class="read" href="${docs.to}"`), `${name}: the bar leads to its documentation`);
    assert.ok(!/class="read[^>]*\.lean/.test(bar), `${name}: no theorem in the bar`);
    for (const {to} of lean) assert.ok(page.includes(`href="${to}"`), `${name}: what Lean has proved is under the lab`);
    local("lab/" + name + "/", page);
  }
  // The embeds are for frames on other pages, and have none of this.
  for (const name of names) assert.ok(!read("embed/" + name + "/index.html").includes('class="below"'), name);
});

test("The pictures come from one commit of assets-only, which has no others, and none is in the source", () => {
  const commit = readFileSync("assets-only.lock", "utf8").trim();
  assert.match(commit, /^[0-9a-f]{40}$/);
  const git = (...what) => execFileSync("git", what, { encoding: "utf8" }).split("\n").filter(Boolean).sort();
  assert.deepEqual(git("ls-tree", "-r", "--name-only", commit, "pictures/", "thumbs/"), PICTURES.map(([it]) => it).sort());
  assert.deepEqual(git("ls-files", "labs/pictures"), []);
  for (const [from, to = from] of PICTURES) assert.ok(existsSync("dist/" + to), to);
});

// A picture's address ends in a mark of what the file holds, from labs/tools/pages/lasting.mjs.
const MARK = /\?c=([0-9a-f]{10})(?=")/g;

test("Every picture on the front page has an address that changes only with it, and the site has the worker that holds them", async () => {
  const front = read("index.html"), its = [...front.matchAll(/ src="(pictures\/[^"?]+)\?c=([0-9a-f]{10})"/g)];
  assert.ok(its.length > known("EMKit").length);
  for (const [, file, mark] of its) assert.equal(mark, createHash("sha256").update(readFileSync("dist/" + file)).digest("hex").slice(0, 10), file);
  for (const page of ["index.html", "lab/radar/index.html"]) assert.match(read(page), /<script data-up="[./]*">[\s\S]*serviceWorker/, page);
  assert.ok(existsSync("dist/sw.js"));
  const {all, wrong} = await held("dist");
  assert.ok(all.length > its.length);
  assert.deepEqual(wrong, [], "the worker gives each of them again without the network, a clip in ranges too");
});

test("Every lab's picture moves on the front page, over a still of it, and in the style that the page has", () => {
  const front = read("index.html").replace(MARK, "");
  for (const name of known("EMKit")) {
    const [card] = new RegExp('<li data-name="' + name + '"[\\s\\S]*?</li>').exec(front);
    const its = kind => [...card.matchAll(new RegExp("<" + kind + '( class="[^"]+")? src="([^"]+)\\.\\w+"', "g"))].map(([, when, file]) => [when, file]);
    assert.ok(its("video").length, name);
    assert.deepEqual(its("video"), its("img"), name);
  }
  assert.ok(!read("lab/pcb/index.html").includes("<video"), "the related labs under a lab stand still");
});

test("The film beside the name is there, with its still and the lab that it is of", () => {
  const [film] = /<figure id="intro">[\s\S]*?<\/figure>/.exec(read("index.html").replace(MARK, ""));
  for (const [, to] of film.matchAll(/(?:src|poster|href)="([^"]+)"/g)) assert.ok(existsSync("dist/" + to.replace(/\/$/, "/index.html")), to);
});

test("The folder of the labs leads to the list of them on the front page", () => {
  const html = read("lab/index.html");
  for (const way of [/<meta http-equiv="refresh" content="0;url=([^"]+)"/, /<a href="([^"]+)"/]) assert.equal(way.exec(html)[1], "../#labs");
  assert.match(read("index.html"), / id="labs"/);
});

test("Old addresses of the front page lead to the lab that they meant", () => {
  const script = /<script>\((function forward[\s\S]*?)\)\(\);<\/script>/.exec(read("index.html"))[1];
  const lands = (search, hash) => {
    let to = null;
    new Function("location", "(" + script + ")()")({ search, hash, replace: url => { to = url; } });
    return to;
  };
  assert.equal(lands("", ""), null);
  assert.equal(lands("?q=radar&filter=game", ""), null);
  assert.equal(lands("", "#nmr"), "lab/nmr/");
  assert.equal(lands("?tau=120", "#spin-echo"), "lab/spin-echo/?tau=120");
  assert.equal(lands("?mode=ratio&seed=5", ""), "lab/nmr/?mode=ratio&seed=5");
  assert.equal(lands("?p.mode=mixture&seed=17", "#nmr"), "lab/nmr/?p.mode=mixture&seed=17");
});

test("The shared pages are as they were taken", () => {
  assert.deepEqual(changed(), []);
});

test("A lab opens in the style chosen last, also where that was in another kit", () => {
  const script = read("lab/radar/index.html").match(/<head>\n<script>(\(function agree[\s\S]*?)\n\(function share/)[1];
  const opens = kept => {
    const store = new Map(Object.entries(kept));
    vm.runInNewContext(script, { document: { documentElement: { dataset: {} } }, addEventListener() {}, localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } });
    return [store.get("physics-ui-theme"), store.get("emkit-appearance")];
  };
  assert.deepEqual(opens({}), [undefined, undefined], "with no choice yet, the labs go by the device, as the front page does");
  assert.deepEqual(opens({ "qmkit-theme": "light" }), ["light", "light"]);
  assert.deepEqual(opens({ "qmkit-theme": "dark", "physics-ui-theme": "light", "emkit-appearance": "light" }), ["dark", "dark"]);
  assert.deepEqual(opens({ "qmkit-theme": "light", "physics-ui-theme": "contrast", "emkit-appearance": "dark" }), ["contrast", "light"]);
  assert.deepEqual(opens({ "physics-ui-theme": "light", "emkit-appearance": "light" }), ["light", "light"]);
});

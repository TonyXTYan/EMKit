// Run against the complete Pages build. The portable lab test suite can
// still run without Pandoc or a dist directory.
import test from "node:test";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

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
  for (const path of ["", "lab/nmr/", "lab/spin-echo/"]) {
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

// Run against the complete Pages build. The portable lab test suite can
// still run without Pandoc or a dist directory.
import test from "node:test";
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

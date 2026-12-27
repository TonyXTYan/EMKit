import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("radio links resolve from each hosted NMR page and stay inert in offline files", t => {
  const out = mkdtempSync(join(tmpdir(), "emkit-links-"));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  execFileSync(process.execPath, ["labs/tools/pages.mjs", out], { cwd: new URL("../", import.meta.url) });
  const read = path => readFileSync(join(out, path, "index.html"), "utf8");
  const root = "https://example.org/teaching/EMKit/";
  const routes = ["antenna/", "radar/", "solid/", "shape/", "antenna/#pcb", "pcb/", "slab/", "metasurface/", "poling/"];
  for (const path of ["", "lab/nmr/", "lab/spin-echo/"]) {
    const page = read(path);
    const cards = page.match(/<template id="radio-links">([\s\S]*?)<\/template>/);
    assert.ok(cards, path);
    assert.doesNotMatch(page.replace(cards[0], ""), /class="card radio-card"/);
    const links = Array.from(cards[1].matchAll(/href="([^"]+)"/g), m => m[1]);
    assert.deepEqual(links.map(href => new URL(href, root + path).href), routes.map(r => root + "lab/" + r));
    assert.ok(links.every(href => !href.startsWith("/") && !href.includes(":")));
  }
  for (const name of ["antenna", "radar", "solid", "shape"]) {
    for (const kind of ["lab", "embed"]) {
      const path = kind + "/" + name + "/";
      const page = read(path);
      assert.ok(page.includes(`data-start="${name}"`), path);
      assert.equal(page.includes('data-embedded="true"'), kind === "embed");
      assert.equal(page.includes('href="../../lab/nmr/"'), kind === "lab");
      assert.equal(page.includes('href="../../lab/spin-echo/"'), kind === "lab");
      assert.match(page, /src="\.\.\/\.\.\/radio\/main\.js"/);
      for (const [, asset] of page.matchAll(/(?:href|src)="([^"#]+)"/g)) {
        const url = new URL(asset, root + path).href;
        assert.ok(url.startsWith(root), asset);
        assert.ok(existsSync(join(out, url.slice(root.length))), asset);
      }
    }
  }
  for (const kind of ["lab", "embed"]) {
    const path = kind + "/pcb/";
    const page = read(path);
    assert.equal(page.includes('data-embedded="true"'), kind === "embed");
    assert.ok(page.includes('href="../../lab/antenna/#pcb"'));
    assert.ok(page.includes('src="../../radio/board/app.js"'));
    for (const [, asset] of page.matchAll(/(?:href|src)="([^"#]+)(?:#[^"]*)?"/g)) {
      const url = new URL(asset, root + path).href;
      assert.ok(url.startsWith(root), asset);
      assert.ok(existsSync(join(out, url.slice(root.length))), asset);
    }
  }
  for (const name of ["slab", "metasurface", "poling"]) {
    for (const kind of ["lab", "embed"]) {
      const path = kind + "/" + name + "/";
      const page = read(path);
      assert.ok(page.includes('data-wave="' + name + '"'), path);
      assert.equal(page.includes('data-embedded="true"'), kind === "embed");
      assert.ok(page.includes('src="../../labs/waves/workbench.js"'));
      assert.doesNotMatch(page, /{{|undefined/);
      for (const [, asset] of page.matchAll(/(?:href|src)="([^"#]+)"/g)) {
        if (asset.startsWith("https://github.com/TonyXTYan/EMKit/")) continue;
        const url = new URL(asset, root + path).href;
        assert.ok(url.startsWith(root), asset);
        assert.ok(existsSync(join(out, url.slice(root.length))), asset);
      }
    }
    assert.ok(existsSync(join(out, "js", name + ".js")));
    assert.ok(existsSync(join(out, "labs/waves", name + ".js")));
  }
  for (const name of ["waves", "crystals"]) assert.ok(existsSync(join(out, "js", name + ".js")));
  for (const file of ["board/worker.js", "board/gpu.js", "board/fdtd.js", "wasm-radio.wasm",
    "board/analysis.js", "board/port-worker.js", "board/port.js", "board/sweep.js",
    "board/far-worker.js", "board/far-view.js", "board/import.js"]) {
    assert.ok(existsSync(join(out, "radio", file)), file);
  }
  for (const path of ["embed/nmr/", "embed/spin-echo/"]) {
    assert.doesNotMatch(read(path), /<template id="radio-links">/);
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Script } from "node:vm";
import { nmr, spectrum } from "@tonyxtyan/emkit";
import { address } from "../labs/export.js";
import { demos, manifest, run } from "@tonyxtyan/emkit/labs";

const root = fileURLToPath(new URL("../", import.meta.url));
const tool = (name, ...args) =>
  execFileSync(process.execPath, [`labs/tools/${name}.mjs`, ...args], { cwd: root });

test("the package exposes both models and a playable first lab", () => {
  const game = run(demos[0].name, {}, { seed: 42 });
  assert.equal(game.frame.options.length, 4);
  assert.ok(spectrum.lines(game.frame.groups).length > 0);
  assert.ok(nmr.larmorMHz(3) > 127);
  tool("from_qmkit", "--sums");
});

test("every lab page is self-contained with a valid inline bundle", t => {
  const out = mkdtempSync(join(tmpdir(), "emkit-"));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  tool("pages", out);
  assert.deepEqual(JSON.parse(readFileSync(join(out, "labs.json"), "utf8")), manifest(demos));
  function check(path, name) {
    const page = readFileSync(join(out, path, "index.html"), "utf8");
    assert.ok(page.includes(`data-lab="${name}"`));
    assert.doesNotMatch(page, /<script[^>]*\bsrc=|<link[^>]*stylesheet|@import\s/i);
    const scripts = Array.from(page.matchAll(/<script>([\s\S]*?)<\/script>/g));
    assert.ok(scripts.length);
    for (const [, code] of scripts) new Script(code);
    const ids = Array.from(page.split("<body")[1].split("<script>")[0].matchAll(/\sid="([^"]+)"/g), m => m[1]);
    assert.equal(new Set(ids).size, ids.length, "unique controls");
    if (name === "nmr") assert.ok(ids.includes("choices") && ids.includes("submit"));
    if (!path.startsWith("embed/")) {
      for (const demo of demos) assert.ok(ids.includes(demo.name + "-tab"));
      for (const id of ["catalogue", "related", "view", "simulation", "physicist", "debug", "export", "apply"]) {
        assert.ok(ids.includes(id), id);
      }
      assert.doesNotMatch(page, /class="tabs"/);
    } else {
      assert.ok(!ids.includes("catalogue") && !ids.includes("export"));
      if (name === "nmr") assert.ok(ids.includes("field") && ids.includes("area"));
    }
  }
  check("", "nmr");
  for (const { name } of demos) {
    check("lab/" + name, name);
    check("embed/" + name, name);
  }
});

test("settings links work at a subpath, on direct routes and in a renamed offline file", () => {
  const site = "https://example.org/teaching/emkit/";
  const [game, echo] = manifest(demos);
  for (const path of ["", "index.html", "lab/nmr/", "lab/nmr/index.html", "lab/nmr/original.html", "original.html", "lab/spin-echo", "embed/spin-echo/"]) {
    const base = site + path + "?seed=2#nmr";
    assert.equal(address(base, echo, "time=48"), site + "lab/spin-echo/?time=48");
    assert.equal(address(base, game, "seed=17", true), site + "embed/nmr/?seed=17");
  }
  const local = "file:///class/Proton%20NMR.html";
  assert.equal(address(local + "#nmr", echo, "time=0"), local + "?time=0#spin-echo");
  assert.throws(() => address(local, game, "", true), /hosted lab/);
});

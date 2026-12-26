import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Script } from "node:vm";
import { nmr, spectrum } from "@tonyxtyan/emkit";
import { demos, run } from "@tonyxtyan/emkit/labs";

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
    }
  }
  check("", "nmr");
  for (const { name } of demos) {
    check("lab/" + name, name);
    check("embed/" + name, name);
  }
});

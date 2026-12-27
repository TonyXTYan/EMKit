import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as api from "@tonyxtyan/emkit";

test("the package and direct imports expose the same calculation modules", async () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  // The lab catalogue and the compiled Wasm asset have separate entry points.
  const modules = Object.entries(pkg.exports)
    .filter(([key, path]) => key !== "." && path.startsWith("./js/") && path.endsWith(".js"))
    .map(([key]) => key.slice(2));
  assert.deepEqual(Object.keys(api).sort(), modules.sort());
  for (const name of modules) {
    const direct = await import(`${pkg.name}/${name}`);
    assert.strictEqual(api[name], direct, name);
  }
});

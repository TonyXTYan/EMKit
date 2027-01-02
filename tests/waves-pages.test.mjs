import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { writeWaves } from "../labs/tools/waves.mjs";

test("the generated wave pages include every poling module dependency", async () => {
  const out = mkdtempSync(join(tmpdir(), "emkit-waves-"));
  try {
    writeWaves(out, [["poling", "Nonlinear crystal"]], false);
    // Exercise the published module graph, not the source checkout.
    await import(pathToFileURL(join(out, "js", "poling.js")).href);
    for (const route of ["lab", "embed"])
      assert.ok(existsSync(join(out, route, "poling", "index.html")));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

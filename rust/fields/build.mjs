// Build the independent headless backend with Rust 1.85.1 and SIMD128.
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";

const target = "wasm32-unknown-unknown";
execFileSync("cargo",["build","--locked","--offline","--release","--target",target,"--target-dir","target"],{
  cwd:fileURLToPath(new URL(".", import.meta.url)),stdio:"inherit",
  env:{...process.env,RUSTFLAGS:"-C target-feature=+simd128"}
});
const bytes = readFileSync(new URL("target/"+target+"/release/emkit_fields.wasm",import.meta.url));
const module = new WebAssembly.Module(bytes);
assert.deepEqual(WebAssembly.Module.imports(module),[]);
const asset = new URL("../../js/fields-simd.wasm",import.meta.url);
if (process.argv.includes("--check")) {
  assert.ok(readFileSync(asset).equals(bytes), "Rebuild fields-simd.wasm using the pinned toolchain");
} else writeFileSync(asset, bytes);
console.log("fields-simd.wasm",bytes.length,"bytes");

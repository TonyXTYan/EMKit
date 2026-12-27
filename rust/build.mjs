// The crates keep separate Cargo.lock files and target directories.
// Both shipped SIMD modules use the same release and verification steps.
import {execFileSync} from "node:child_process";
import {readFileSync,realpathSync,writeFileSync} from "node:fs";
import {basename} from "node:path";
import {fileURLToPath} from "node:url";

const target="wasm32-unknown-unknown", rust="1.85.1";
const modules={
  radio:{dir:"./",crate:"emkit_radio",asset:"../labs/radio/web/wasm-radio.wasm"},
  fields:{dir:"./fields/",crate:"emkit_fields",asset:"../js/fields-simd.wasm"}
};

function compile({dir,crate,asset},check) {
  const cwd=new URL(dir,import.meta.url);
  const env={...process.env,RUSTFLAGS:"-C target-feature=+simd128"};
  // Cargo gives this variable precedence over RUSTFLAGS, even when empty.
  delete env.CARGO_ENCODED_RUSTFLAGS;
  if (check) {
    const version=execFileSync(env.RUSTC||"rustc",["--version"],{cwd,env,encoding:"utf8"}).trim();
    if (version.split(" ")[1]!==rust)
      throw new Error(`Found ${version}. Use RUSTUP_TOOLCHAIN=${rust} for --check.`);
  }
  execFileSync("cargo",["build","--locked","--offline","--release","--target",target,
    "--target-dir","target"],{cwd,env,stdio:"inherit"});
  const bytes=readFileSync(new URL(`target/${target}/release/${crate}.wasm`,cwd));
  const module=new WebAssembly.Module(bytes);
  if (WebAssembly.Module.imports(module).length)
    throw new Error(`${crate} must be self-contained`);
  return {path:fileURLToPath(new URL(asset,import.meta.url)),bytes};
}

export function build(names) {
  const args=process.argv.slice(2);
  if (args.length>1 || (args.length===1 && args[0]!=="--check"))
    throw new Error(`Usage: node ${process.argv[1]} [--check]`);
  const check=args.length===1;
  // Finish all compilations before replacing either asset.
  const results=names.map(name=>compile(modules[name],check));
  for (const {path,bytes} of results) {
    if (check) {
      if (!bytes.equals(readFileSync(path)))
        throw new Error(`${basename(path)} differs. Rebuild with Rust ${rust} and review the change.`);
    } else writeFileSync(path,bytes);
    console.log(basename(path),bytes.length,"bytes");
  }
}

if (process.argv[1] && realpathSync(process.argv[1])===fileURLToPath(import.meta.url))
  build(["radio","fields"]);

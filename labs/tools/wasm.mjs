// Rebuild the precompiled radio module. Normal site builds only copy it.
import {execFileSync} from 'node:child_process'
import {readFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const root = new URL('../../rust/',import.meta.url)
const target = 'wasm32-unknown-unknown'
execFileSync('cargo',['build','--locked','--offline','--target',target,'--release','--target-dir','target'],{
  cwd:fileURLToPath(root),stdio:'inherit',env:{...process.env,RUSTFLAGS:'-C target-feature=+simd128'}
})
const bytes = readFileSync(new URL('target/'+target+'/release/emkit_radio.wasm',root))
const module = new WebAssembly.Module(bytes)
assert.deepEqual(WebAssembly.Module.imports(module),[])
const asset = new URL('../radio/web/wasm-radio.wasm',import.meta.url)
if(process.argv.includes('--check')){
  assert.ok(readFileSync(asset).equals(bytes),'Rebuild the checked-in binary with the documented Rust toolchain.')
}else writeFileSync(asset,bytes)
console.log('wasm-radio.wasm', bytes.length, 'bytes')

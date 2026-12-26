// Optional acceleration. Loading or compiling may fail on offline, CSP-
// restricted or non-SIMD clients. All callers retain their JavaScript path.
let loading, kernel, lastSine
export const wasmReady = () => !!kernel
export function initWasm(bytes) {
  if (loading) return loading
  const url = new URL('./wasm-radio.wasm', import.meta.url)
  if (!bytes && !/^https?:$/.test(url.protocol)) return Promise.resolve(false)
  loading = (async () => {
    try {
      if (!bytes) {
        const response = await fetch(url)
        if (!response.ok) return false
        bytes = await response.arrayBuffer()
      }
      const {instance,module} = await WebAssembly.instantiate(bytes)
      const w = instance.exports, memory = w.memory.buffer
      const f64 = (name,n) => new Float64Array(memory,w[name].value,n)
      const f32 = (name,n) => new Float32Array(memory,w[name].value,n)
      kernel = {
        w,module,src:f64('EMITTERS',64),table:f32('TABLE',65536),
        a:f32('A',524288),b:f32('B',524288),
        normals:f64('NORMALS',16384*4),x:f64('X',360),y:f64('Y',360),power:f64('POWER',360)
      }
      return true
    } catch {
      return false
    }
  })()
  return loading
}

// Sources are already normalised and delay is in cycles. The immutable JS
// display table supplies the same single-precision sine and cosine pairs.
export function waveGrid(sources,sine,width,height,w,extent,cx,cy,scale,contrast,levels,a,b) {
  const k = kernel, size = width*height
  if (!k || sources.length>16 || sine.length!==32768 || size>k.a.length ||
      width<=0 || height<=0 || !Number.isInteger(width) || !Number.isInteger(height) ||
      a.length<size || b.length<size || !(scale>0)) return false
  if (sine !== lastSine) {
    for (let i=0;i<sine.length;i++) {
      k.table[2*i] = sine[(i+8192)&32767]
      k.table[2*i+1] = sine[i]
    }
    lastSine = sine
  }
  for (let i=0;i<sources.length;i++) {
    const {x,y,weight,delay} = sources[i]
    k.src[4*i]=x; k.src[4*i+1]=y; k.src[4*i+2]=weight; k.src[4*i+3]=delay
  }
  if (!k.w.waves(sources.length,width,height,w,extent,cx,cy,scale,contrast,levels)) return false
  a.set(k.a.subarray(0,size))
  b.set(k.b.subarray(0,size))
  return true
}

const clean = x => Math.abs(x)<1e-15 ? 0 : x
const rad = Math.PI/180
export function angularSweep(normals,horizontal,z,values) {
  const k = kernel
  if (!k || normals.length>k.normals.length || normals.length%4 || values.length<360) return false
  k.normals.set(normals)
  for (let i=0;i<360;i++) {
    k.x[i] = horizontal*clean(Math.sin(i*rad))
    k.y[i] = horizontal*clean(Math.cos(i*rad))
  }
  if (!k.w.sweep(normals.length/4,z)) return false
  values.set(k.power)
  return true
}

// Each solver has independent state and reuses the compiled code. Only one
// side (Rust or JS) accesses the field buffers at any given time.
export function wasmLattice(volume,nx,ny,nz,courant) {
  if (!kernel || nx!==88 || ny!==72 || nz!==40) return null
  try {
    const w = new WebAssembly.Instance(kernel.module).exports
    const size = nx*ny*(volume ? nz : 1)
    const fields = Array.from({length:10},(_,i) =>
      new Float32Array(w.memory.buffer,w.LATTICE.value+4*i*size,size))
    const tick = volume ? w.tick3 : w.tick2
    return {fields,step:()=>tick(courant)}
  } catch {
    return null
  }
}

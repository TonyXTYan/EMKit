// Optional 3D backend for boardSolver. All material and edge coefficients
// come from the reference lattice. Start the GPU from its current time step.
import {S, cell, nx, ny, nz, stride, bottom, at, feedPoint} from './fdtd.js'

const size = stride*nz, planes = stride + nx*nz
const maxBatch = 16, outputBytes = 4*(planes + 2*maxBatch)
const shader = `
const nx = ${nx}u;
const ny = ${ny}u;
const nz = ${nz}u;
const slab = nx * ny;
const cells = slab * nz;

struct Step {
  feedX: u32, feedY: u32, top: u32, probe: u32,
  sample: u32, voltage: f32, imposed: f32,
}
// Three consecutive volumes of vec4f hold E, Z0 H and (ax,ay,az,damping).
@group(0) @binding(0) var<storage, read_write> v: array<vec4f>;
@group(0) @binding(1) var<storage, read_write> out: array<f32>;
@group(0) @binding(2) var<uniform> params: Step;

fn edge(q: vec3u) -> bool {
  return any(q == vec3u(0)) || any(q >= vec3u(nx, ny, nz) - vec3u(1));
}

// Each invocation reads neighbours of the opposite field only. Separate
// dispatches synchronise all workgroups between the two half steps.
@compute @workgroup_size(8, 4, 4)
fn magnetic(@builtin(global_invocation_id) q: vec3u) {
  if (edge(q)) { return; }
  let i = q.x + nx*q.y + slab*q.z;
  let e = v[i].xyz;
  let dx = v[i+1].xyz - e;
  let dy = v[i+nx].xyz - e;
  let dz = v[i+slab].xyz - e;
  let minusCurl = vec3f(dz.y-dy.z, dx.z-dz.x, dy.x-dx.y);
  let h = v[cells+i].xyz + ${S} * minusCurl;
  v[cells+i] = vec4f(v[2*cells+i].w * h, 0);
}

@compute @workgroup_size(8, 4, 4)
fn electric(@builtin(global_invocation_id) q: vec3u) {
  if (edge(q)) { return; }
  let i = q.x + nx*q.y + slab*q.z;
  let h = v[cells+i].xyz;
  let dx = h - v[cells+i-1].xyz;
  let dy = h - v[cells+i-nx].xyz;
  let dz = h - v[cells+i-slab].xyz;
  let curl = vec3f(dy.z-dz.y, dz.x-dx.z, dx.y-dy.x);
  let medium = v[2*cells+i];
  var e = medium.w * (v[i].xyz + medium.xyz * curl);
  if (q.x == params.feedX && q.y == params.feedY && q.z >= ${bottom}u && q.z < params.top) {
    e.z = params.imposed;
  }
  v[i] = vec4f(e, 0);
  if (i == params.probe) {
    out[params.sample] = params.voltage;
    out[params.sample+1] = e.z;
  }
}

@compute @workgroup_size(128)
fn slices(@builtin(global_invocation_id) q: vec3u) {
  let i = q.x;
  if (i < slab) {
    out[i] = v[(params.probe / slab)*slab + i].z;
  } else if (i < slab + nx*nz) {
    let y = params.probe / nx % ny;
    let z = (i - slab) / nx;
    out[i] = v[z*slab + y*nx + i%nx].z;
  }
}
`

async function setup(device, board, solver) {
  const {queue, limits} = device
  const {STORAGE, UNIFORM, COPY_SRC, COPY_DST, MAP_READ} = GPUBufferUsage
  const entries = ['storage', 'storage', 'uniform'].map((type, binding) => ({
    binding, visibility: GPUShaderStage.COMPUTE, buffer: {type, hasDynamicOffset: type==='uniform'}
  }))
  const bindings = device.createBindGroupLayout({entries})
  const layout = device.createPipelineLayout({bindGroupLayouts:[bindings]})
  const module = device.createShaderModule({code:shader})
  const [magnetic,electric,slices] = await Promise.all(['magnetic','electric','slices'].map(
    entryPoint => device.createComputePipelineAsync({layout, compute:{module,entryPoint}})))

  const grid = device.createBuffer({size:3*size*16, usage:STORAGE, mappedAtCreation:true})
  const packed = new Float32Array(grid.getMappedRange())
  const f = solver.fields
  for (const [channel, source] of [f.ex,f.ey,f.ez,null, f.hx,f.hy,f.hz,null,
    f.ax,f.ay,f.az,f.damping].entries()) {
    if (!source) continue
    const offset = (channel >> 2)*size*4 + (channel % 4)
    for (let i=0; i<size; i++) packed[offset+4*i] = source[i]
  }
  grid.unmap()
  // One upload per batch. A dynamic offset selects the voltage for each
  // step without submitting a separate GPU command buffer per time step.
  const spacing = Math.max(32,limits.minUniformBufferOffsetAlignment)
  const data = new ArrayBuffer(maxBatch*spacing)
  const ints = new Uint32Array(data), floats = new Float32Array(data)
  const params = device.createBuffer({size:data.byteLength, usage:UNIFORM|COPY_DST})
  const out = device.createBuffer({size:outputBytes, usage:STORAGE|COPY_SRC})
  const readback = device.createBuffer({size:outputBytes, usage:MAP_READ|COPY_DST})
  const group = device.createBindGroup({layout:bindings, entries:[
    {binding:0,resource:{buffer:grid}},
    {binding:1,resource:{buffer:out}},
    {binding:2,resource:{buffer:params,size:32}}
  ]})
  const [feedX,feedY] = feedPoint(board)
  const {top,voltage} = solver
  let steps = solver.steps, busy = false, failure
  device.lost.then(info => { failure = info.message || 'WebGPU device lost' })
  device.addEventListener('uncapturederror',event => { failure = event.error.message })

  async function batch(count,probe,level) {
    if (failure) throw Error(failure)
    if (busy) throw Error('Await the previous board batch first')
    if (!Number.isInteger(count) || count<0 || count>maxBatch) throw RangeError('Expected 0–16 steps')
    const [x,y] = probe
    if (![x,y,level].every(Number.isInteger) || x<1 || x>=nx-1 || y<1 || y>=ny-1 ||
        top+level<1 || top+level>=nz-1) throw RangeError('Probe outside lattice interior')
    busy = true
    try {
      const length = Math.max(1,count)
      for (let i=0;i<length;i++) {
        const k = i*spacing/4
        const v = count ? voltage(steps+i+1) : 0
        ints.set([feedX,feedY,top,at(x,y,top+level),planes+2*i],k)
        floats.set([v,v/(cell*(top-bottom))],k+5)
      }
      queue.writeBuffer(params,0,data,0,length*spacing)
      const encoder = device.createCommandEncoder()
      const pass = encoder.beginComputePass()
      for (let i=0;i<count;i++) {
        pass.setBindGroup(0,group,[i*spacing])
        for (const pipeline of [magnetic,electric]) {
          pass.setPipeline(pipeline)
          pass.dispatchWorkgroups(Math.ceil(nx/8), Math.ceil(ny/4), Math.ceil(nz/4))
        }
      }
      pass.setPipeline(slices)
      pass.setBindGroup(0,group,[0])
      pass.dispatchWorkgroups(Math.ceil(planes/128))
      pass.end()
      const bytes = 4*(planes + 2*count)
      encoder.copyBufferToBuffer(out,0,readback,0,bytes)
      queue.submit([encoder.finish()])
      await readback.mapAsync(GPUMapMode.READ,0,bytes)
      if (failure) throw Error(failure)
      const values = new Float32Array(readback.getMappedRange(0,bytes))
      steps += count
      return {xy:values.slice(0,stride), xz:values.slice(stride,planes), signals:values.slice(planes)}
    } finally {
      if (readback.mapState==='mapped') readback.unmap()
      busy = false
    }
  }
  return {
    batch, get steps(){return steps},
    destroy(){failure='WebGPU solver disposed';device.destroy()}
  }
}

// The worker can continue with its untouched CPU solver if setup fails.
// A runtime loss rejects batch() so the caller can explicitly restart.
export async function createBoardGPU(board,solver) {
  if (!board.volume) return null
  let device
  try {
    const adapter = await globalThis.navigator?.gpu?.requestAdapter()
    if (!adapter) return null
    device = await adapter.requestDevice()
    device.pushErrorScope('validation')
    const gpu = await setup(device,board,solver)
    const error = await device.popErrorScope()
    if (!error) return gpu
  } catch {
    // The CPU path also works when WebGPU initialisation is blocked.
  }
  device?.destroy()
  return null
}

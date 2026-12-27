// Opt-in real Yee batches. Device ownership stays with the caller. A batch
// only returns complete results, and never modifies the supplied arrays.
import {staticGrid,coefficients} from "./staticGrid.js";

const shader=`
override nx: u32;
override ny: u32;
override nz: u32;
override forward: bool;

@group(0) @binding(0) var<storage,read> src: array<f32>;
@group(0) @binding(1) var<storage,read_write> dst: array<f32>;
@group(0) @binding(2) var<storage,read> weight: array<f32>;

fn neighbour(i:u32, p:u32, stride:u32, count:u32) -> u32 {
  if (forward) {
    return select(i+stride,i-(count-1u)*stride,p+1u==count);
  }
  return select(i-stride,i+(count-1u)*stride,p==0u);
}

@compute @workgroup_size(128)
fn update(@builtin(global_invocation_id) id:vec3u) {
  let n=nx*ny*nz;
  let i=id.x;
  if (i>=n) { return; }
  let x=neighbour(i,i%nx,1u,nx);
  let y=neighbour(i,(i/nx)%ny,nx,ny);
  let z=neighbour(i,i/(nx*ny),nx*ny,nz);
  let j=i+n;
  let k=j+n;
  let s=select(-1.0,1.0,forward);
  let a=src[i];
  let b=src[j];
  let c=src[k];
  dst[i]+=s*weight[i]*((src[y+2u*n]-c)-(src[z+n]-b));
  dst[j]+=s*weight[j]*((src[z]-a)-(src[x+2u*n]-c));
  dst[k]+=s*weight[k]*((src[x+n]-b)-(src[y]-a));
}`;

function single(a) {
  const b=Float32Array.from(a);
  for (let i=0;i<a.length;i++) {
    if (!Number.isFinite(b[i]) || (a[i]!==0 && Math.abs(b[i])<2**-126))
      throw new RangeError("Input outside normal WebGPU f32 range");
  }
  return b;
}

async function gpu(device,{shape:[nx,ny,nz],e,h,dt,dtMax},ce,ch,steps) {
  const size=4*e.length, count=Math.ceil(nx*ny*nz/128), {limits}=device;
  if (size>limits.maxStorageBufferBindingSize || 2*size>limits.maxBufferSize ||
      count>limits.maxComputeWorkgroupsPerDimension || dt>dtMax*(1-1e-6))
    throw new RangeError("WebGPU needs a smaller grid or a larger CFL margin");
  const buffers=[];
  function buffer(size,usage) {
    const b=device.createBuffer({size,usage});
    buffers.push(b);
    return b;
  }
  const {COPY_SRC,COPY_DST,MAP_READ,STORAGE}=GPUBufferUsage;
  function upload(data) {
    const b=buffer(size,STORAGE|COPY_SRC|COPY_DST);
    device.queue.writeBuffer(b,0,single(data));
    return b;
  }
  device.pushErrorScope("out-of-memory");
  device.pushErrorScope("validation");
  let checks;
  try {
    const module=device.createShaderModule({code:shader});
    const E=upload(e), H=upload(h), read=buffer(2*size,MAP_READ|COPY_DST);
    const stages=[[E,H,upload(ch)],[H,E,upload(ce)]].map((bindings,index)=>{
      const pipeline=device.createComputePipeline({layout:"auto",
        compute:{module,entryPoint:"update",constants:{nx,ny,nz,forward:index===0?1:0}}});
      const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
        entries:bindings.map((buffer,binding)=>({binding,resource:{buffer}}))});
      return {pipeline,group};
    });
    // One dispatch per half-step supplies a grid-wide ordering boundary.
    // Chunk command buffers while retaining the fields on the device.
    for (let done=0;done<steps;done+=256) {
      const encoder=device.createCommandEncoder();
      const pass=encoder.beginComputePass();
      for (let t=done;t<Math.min(steps,done+256);t++) for (const {pipeline,group} of stages) {
        pass.setPipeline(pipeline);
        pass.setBindGroup(0,group);
        pass.dispatchWorkgroups(count);
      }
      pass.end();
      if (done+256>=steps) {
        encoder.copyBufferToBuffer(E,0,read,0,size);
        encoder.copyBufferToBuffer(H,0,read,size,size);
      }
      device.queue.submit([encoder.finish()]);
    }
    checks=Promise.all([device.popErrorScope(),device.popErrorScope()]);
    const error=(await checks).find(Boolean);
    if (error) throw new Error(error.message);
    await read.mapAsync(GPUMapMode.READ);
    const data=new Float32Array(read.getMappedRange());
    e.set(data.subarray(0,e.length));
    h.set(data.subarray(e.length));
    read.unmap();
  } finally {
    if (!checks) await Promise.all([device.popErrorScope(),device.popErrorScope()]);
    for (const b of buffers) b.destroy();
  }
}

/** Advance source-free steps from copied E and Z₀H fields. Pass either
 * a createKernels() instance or a WebGPU device. Omit both for JS. */
export async function evolve(volume,{steps,kernels,device}={}) {
  if (!Number.isSafeInteger(steps)||steps<1||steps>0xffffffff|| (device && kernels))
    throw new RangeError("Choose one backend and a positive step count");
  const grid=staticGrid(volume), {e,h,dt,shape}=grid;
  if (device || kernels) {
    const {ce,ch}=coefficients(grid);
    if (device) await gpu(device,grid,ce,ch,steps);
    else kernels.yeeVolume(shape,e,h,ce,ch,steps);
  } else for (let t=0;t<steps;t++) grid.step();
  if (!e.every(Number.isFinite)||!h.every(Number.isFinite))
    throw new RangeError("Non-finite field");
  return {e,h,dt,steps,backend:device?"webgpu-f32":kernels?"wasm-f64":"js-f64"};
}

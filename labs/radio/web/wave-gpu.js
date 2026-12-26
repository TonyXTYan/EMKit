// The wave canvas is a single horizontal cut. Distance and source position are
// in wavelengths. A positive delay (cycles) retards the cosine. Only changes
// to the geometry or excitation need this compute pass.
const compute = `
struct Scene {
  step: vec2f,
  centre: vec2f,
  size: vec2f,
  count: f32,
  contrast: f32,
  // x, y, normalised amplitude, delay
  sources: array<vec4f, 16>,
}
@group(0) @binding(0) var<uniform> scene: Scene;
@group(0) @binding(1) var<storage, read_write> field: array<vec2f>;

@compute @workgroup_size(8, 8)
fn prepare(@builtin(global_invocation_id) id: vec3u) {
  let size = vec2u(scene.size);
  if (any(id.xy >= size)) { return; }
  let xy = (vec2f(id.xy) + 0.5) * scene.step - scene.centre;
  var sum = vec2f(0);
  for (var n = 0u; n < u32(scene.count); n++) {
    let src = scene.sources[n];
    let r = distance(xy, src.xy);
    // Match the CPU display's phase grid. Reduce before evaluating sin/cos.
    let turns = floor((r + src.w) * 32768.0 + 0.5) / 32768.0;
    let angle = 6.28318530718 * fract(turns);
    sum += vec2f(cos(angle), sin(angle)) * (src.z / max(r, 0.15));
  }
  let amp = length(sum);
  var gain = 0.0;
  if (amp > 0.0) {
    gain = 1024.0 * (1.0 - exp(-scene.contrast * amp)) / amp;
  }
  field[id.y * size.x + id.x] = sum * gain;
}
`;

// One full-screen triangle. Both components stay on the device between
// frames. A palette entry holds the same four RGBA bytes as the CPU image.
const render = `
@group(0) @binding(0) var<uniform> frame: vec4f;
@group(0) @binding(1) var<storage, read> field: array<vec2f>;
@group(0) @binding(2) var<storage, read> colours: array<u32>;

@vertex fn vertex(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let points = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(points[i], 0, 1);
}
@fragment fn paint(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let pair = field[u32(p.y) * u32(frame.z) + u32(p.x)];
  let index = u32(clamp(1024.5 + dot(pair, frame.xy), 0.0, 2048.0));
  return unpack4x8unorm(colours[index]);
}
`;

async function renderer(device, context, format) {
  const fieldModule = device.createShaderModule({code: compute});
  const imageModule = device.createShaderModule({code: render});
  const [prepare, paint] = await Promise.all([
    device.createComputePipelineAsync({
      layout: 'auto', compute: {module: fieldModule, entryPoint: 'prepare'}
    }),
    device.createRenderPipelineAsync({
      layout: 'auto', vertex: {module: imageModule, entryPoint: 'vertex'},
      fragment: {module: imageModule, entryPoint: 'paint', targets: [{format}]}
    })
  ]);
  const {queue, limits} = device;
  const {STORAGE, UNIFORM, COPY_DST} = GPUBufferUsage;
  const params = new Float32Array(8 + 4 * 16);
  const clock = new Float32Array(4);
  const scene = device.createBuffer({size: params.byteLength, usage: UNIFORM | COPY_DST});
  const frame = device.createBuffer({size: clock.byteLength, usage: UNIFORM | COPY_DST});
  const palette = device.createBuffer({size: 2049 * 4, usage: STORAGE | COPY_DST});
  const canvas = context.canvas;
  context.configure({device, format, alphaMode: 'opaque'});
  const group = (pipeline, ...buffers) => device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: buffers.map((buffer, binding) => ({binding, resource: {buffer}}))
  });
  let field, computeGroup, paintGroup, lastKey, lastColours;

  return ({width, height, w, extent, cx, cy, scale, custom, key, sources, colours, phase}) => {
    const bytes = 8 * width * height;
    if (!(width > 0 && height > 0 && scale > 0) || !sources.length || sources.length > 16 ||
        Math.max(width, height) > limits.maxTextureDimension2D ||
        bytes > Math.min(limits.maxStorageBufferBindingSize, limits.maxBufferSize)) return null;
    const resized = canvas.width !== width || canvas.height !== height;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    if (!field || field.size < bytes) {
      field?.destroy();
      field = device.createBuffer({size: bytes, usage: STORAGE});
      computeGroup = group(prepare, scene, field);
      paintGroup = group(paint, frame, field, palette);
    }
    const encoder = device.createCommandEncoder();
    if (resized || key == null || key !== lastKey) {
      // The canvas points downwards. The lab's +y points upwards.
      params.set([w / width / scale, -extent / height / scale, cx / scale, -cy / scale,
        width, height, sources.length, custom ? 19 : 12]);
      for (let n = 0; n < sources.length; n++) {
        const {x, y, weight, delay} = sources[n];
        params.set([x, y, weight, delay], 8 + n * 4);
      }
      queue.writeBuffer(scene, 0, params);
      const pass = encoder.beginComputePass();
      pass.setPipeline(prepare);
      pass.setBindGroup(0, computeGroup);
      pass.dispatchWorkgroups(Math.ceil(width / 8), Math.ceil(height / 8));
      pass.end();
      lastKey = key;
    }
    if (colours !== lastColours) {
      queue.writeBuffer(palette, 0, colours);
      lastColours = colours;
    }
    clock.set([Math.cos(phase), Math.sin(phase), width]);
    queue.writeBuffer(frame, 0, clock);
    const pass = encoder.beginRenderPass({colorAttachments: [{
      view: context.getCurrentTexture().createView(),
      loadOp: 'clear', clearValue: [0, 0, 0, 1], storeOp: 'store'
    }]});
    pass.setPipeline(paint);
    pass.setBindGroup(0, paintGroup);
    pass.draw(3);
    pass.end();
    queue.submit([encoder.finish()]);
    return canvas;
  };
}

// draw() is synchronous. A null result always asks waves.js for a CPU frame.
// Copy a successful frame with drawImage in the same turn, before presentation.
export function createWaveGPU(onChange = () => {}) {
  let status = 'pending', reason = '', device, drawFrame;
  function stop(message, notify = true) {
    if (status === 'lost' || status === 'unavailable') return;
    const active = status === 'ready';
    status = active ? 'lost' : 'unavailable';
    reason = message;
    drawFrame = null;
    device?.destroy();
    if (active && notify) queueMicrotask(onChange);
  }
  async function start() {
    try {
      const gpu = globalThis.navigator?.gpu;
      const adapter = await gpu?.requestAdapter();
      if (!adapter || status !== 'pending') {
        stop('No WebGPU adapter');
        return false;
      }
      const context = document.createElement('canvas').getContext('webgpu');
      if (!context) {
        stop('No WebGPU canvas');
        return false;
      }
      device = await adapter.requestDevice();
      if (status !== 'pending') {
        device.destroy();
        return false;
      }
      device.lost.then(info => stop(info.message || 'Device lost'));
      device.addEventListener('uncapturederror', event => stop(event.error.message));
      const draw = await renderer(device, context, gpu.getPreferredCanvasFormat());
      if (status !== 'pending') return false;
      drawFrame = draw;
      status = 'ready';
      queueMicrotask(onChange);
      return true;
    } catch (error) {
      stop(error.message);
      return false;
    }
  }
  return {
    ready: start(),
    get status() { return status; },
    get reason() { return reason; },
    draw(view) {
      if (!drawFrame) return null;
      try {
        return drawFrame(view);
      } catch (error) {
        stop(error.message);
        return null;
      }
    },
    destroy() { stop('Disposed', false); }
  };
}

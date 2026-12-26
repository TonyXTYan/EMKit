// Optional integration check. Only this script requires Playwright and Chromium.
// All requests are fulfilled in memory using the checked-out modules.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createWaveGPU} from '../radio/web/wave-gpu.js';
import {createBoardGPU} from '../radio/web/board/gpu.js';

if (!globalThis.navigator?.gpu) {
  const cpu = createWaveGPU();
  assert.equal(cpu.draw({}), null);
  assert.equal(await cpu.ready, false);
  assert.equal(cpu.status, 'unavailable');
  assert.equal(await createBoardGPU({volume: true}), null);
}
const {chromium} = createRequire(import.meta.url)('playwright');
const software = process.argv.includes('--swiftshader');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: software ? ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader', '--use-vulkan=swiftshader', '--enable-features=Vulkan'] : []
});
try {
  const page = await browser.newPage();
  const modules = ['wave-gpu.js', 'waves.js', 'kit/style.js', 'wasm.js', 'wasm-radio.wasm',
    'board/fdtd.js', 'board/board.js', 'board/gpu.js', 'board/worker.js'];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const path = url.pathname.slice(1);
    if (!path) return route.fulfill({contentType: 'text/html', body: '<!doctype html>'});
    if (!modules.includes(path)) return route.abort();
    const body = readFileSync(new URL('../radio/web/' + path, import.meta.url));
    const contentType = path.endsWith('.wasm') ? 'application/wasm' : 'text/javascript';
    return route.fulfill({contentType, body});
  });
  await page.goto('http://localhost/');
  const report = await page.evaluate(async () => {
    const {createWaveGPU} = await import('/wave-gpu.js');
    const {fieldAt, createWaves} = await import('/waves.js');
    if (!navigator.gpu) throw Error('WebGPU unavailable. Try --swiftshader.');
    // Observe real dispatches and induce device loss without production hooks.
    let device, passes = 0, changes = 0;
    const request = GPUAdapter.prototype.requestDevice;
    GPUAdapter.prototype.requestDevice = async function (...args) {
      device = await request.apply(this, args);
      return device;
    };
    const begin = GPUCommandEncoder.prototype.beginComputePass;
    GPUCommandEncoder.prototype.beginComputePass = function (...args) {
      passes++;
      return begin.apply(this, args);
    };
    const gpu = createWaveGPU(() => changes++);
    if (gpu.draw({}) !== null) throw Error('Expected CPU while initialising');
    if (!await gpu.ready) throw Error(gpu.reason);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    // R and G encode the palette index from 0 to 2048 without loss.
    // B distinguishes theme changes, even on a field null.
    const colours = [17, 211].map(b =>
      Uint32Array.from({length: 2049}, (_, i) => 0xff000000 + b * 65536 + i));
    let count = 0, maxDisplay = 0, maxDirect = 0, squares = 0, worst;
    function check(key, raw, width, height, custom, phase, theme = 0) {
      const norm = raw.reduce((a, s) => a + (s.amp ?? 1), 0);
      const sources = raw.map(s => ({x: s.x, y: s.y ?? 0,
        weight: (s.amp ?? 1) / norm, delay: s.delay ?? -(s.phase ?? 0) / 360}));
      const w = 511, extent = custom ? 369 : 149;
      const cx = w / 2, cy = custom ? extent / 2 : extent, scale = custom ? 39.7 : 14.2;
      const field = gpu.draw({key, sources, w, extent, cx, cy, scale, custom,
        colours: colours[theme], phase, width, height});
      if (!field) throw Error(gpu.reason || 'No image');
      canvas.width = width;
      canvas.height = height;
      ctx.drawImage(field, 0, 0);
      const data = ctx.getImageData(0, 0, width, height).data;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] !== 255 || data[i + 2] !== (theme ? 211 : 17)) {
          throw Error('Incorrect palette or alpha');
        }
        const col = i / 4 % width, row = Math.floor(i / 4 / width);
        const x = ((col + .5) * w / width - cx) / scale;
        const y = (cy - (row + .5) * extent / height) / scale;
        const value = (data[i] + 256 * data[i + 1] - 1024) / 1024;
        const pair = [0, 0];
        function reference(display) {
          fieldAt(x, y, raw, pair, display);
          const r = Math.hypot(...pair);
          const gain = r ? -Math.expm1(-(custom ? 19 : 12) * r) / r : 0;
          return gain * (pair[0] * Math.cos(phase) + pair[1] * Math.sin(phase));
        }
        const direct = Math.abs(value - reference(false));
        const display = Math.abs(value - Math.round(reference(true) * 1024) / 1024);
        maxDisplay = Math.max(maxDisplay, display);
        if (direct > maxDirect) {
          maxDirect = direct;
          worst = {key, col, row, phase};
        }
        squares += direct ** 2;
        count++;
      }
    }
    check('centre', [{x: 0, phase: 90}], 65, 47, true, Math.PI / 2);
    check('null', [{x: 0}, {x: 0, phase: 180}], 65, 47, true, .91);
    const custom = [{x: 1, y: -2.1, amp: .3, phase: 90}, {x: .5, y: -.8, amp: .9, phase: -35},
      {x: -1.25, y: .7, amp: .1, phase: 160}];
    check('custom', custom, 173, 97, true, 0);
    check('custom', custom, 173, 97, true, 1.75, 1);
    check('custom', custom, 91, 67, true, 3);
    const array = Array.from({length: 16}, (_, n) => {
      const x = (n - 7.5) * 1.5;
      return {x, delay: x * Math.sin(-1.1)};
    });
    check('array', array, 191, 46, false, -1.4);
    check('array', array, 191, 46, false, 6.2);
    device.destroy();
    await device.lost;
    await Promise.resolve();
    if (gpu.status !== 'lost' || gpu.draw({}) !== null) throw Error('Device loss dropped CPU fallback');
    const stats = {count, passes, changes, maxDisplay, maxDirect, rms: Math.sqrt(squares / count), worst};

    // Compare complete mirrored images including the 2D annotations. A lost
    // device must allow a CPU redraw even when the geometry key is unchanged.
    const screen = document.body.appendChild(document.createElement('canvas'));
    screen.style.cssText = 'width:570px;height:400px';
    const state = {type:'array', elements:8, spacing:.5, steering:40, frequency:2.4, backed:false};
    let notify;
    const waves = createWaves(screen, () => notify());
    const nextChange = () => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Wave backend change timed out')), 15000);
      notify = () => { clearTimeout(timer); resolve(); };
    });
    function image(webgpu) {
      waves.draw(state, .39);
      if (waves.backend.includes('WebGPU') !== webgpu) throw Error('Unexpected wave backend');
      return screen.getContext('2d').getImageData(0, 0, screen.width, screen.height).data;
    }
    const ready = nextChange();
    const cpu = image(false);
    await ready;
    const accelerated = image(true);
    const lost = nextChange();
    device.destroy();
    await lost;
    const fallback = image(false);
    let maxChannel = 0;
    for (let i = 0; i < cpu.length; i++) {
      if (cpu[i] !== fallback[i]) throw Error('CPU image changed after device loss');
      maxChannel = Math.max(maxChannel, Math.abs(cpu[i] - accelerated[i]));
    }
    return {...stats, maxChannel};
  });
  console.log('Chromium', browser.version(), software ? '(SwiftShader requested)' : '', report);
  assert.equal(report.passes, 5);
  assert.equal(report.changes, 2);
  assert.ok(report.maxDisplay <= 2 / 1024);
  assert.ok(report.maxDirect < .002);
  assert.ok(report.rms < .0004);
  assert.ok(report.maxChannel <= 4);

  // A fresh page restores the uninstrumented WebGPU prototypes.
  await page.reload();
  page.on('console', message => {
    if (message.type() === 'error') console.error(message.text());
  });
  const boards = await page.evaluate(async () => {
    const {createBoardGPU} = await import('/board/gpu.js');
    const {boardSolver, feedPoint, nx, ny, nz} = await import('/board/fdtd.js');
    const {preset, layerMask} = await import('/board/board.js');
    if (await createBoardGPU({volume: false})) throw Error('Unexpected 2D GPU');
    const results = [];
    const stack = {...preset('patch'), ground:false, layers:4};
    layerMask(stack,'back').fill(1,15*56,27*56);
    layerMask(stack,'2').fill(1,18*56,22*56);
    layerMask(stack,'via')[stack.feed[0]+56*stack.feed[1]]=1;
    for (const board of [preset('array'), {...preset('vivaldi'), layers: 4, pulse: true}, stack]) {
      const cpu = boardSolver(board);
      // Warm-start the pulse case to exercise nonzero initial E and H.
      if (board.pulse) for (let k = 0; k < 44; k++) cpu.advance();
      const gpu = await createBoardGPU(board, cpu);
      if (!gpu) throw Error('Unable to initialise 3D WebGPU');
      let peak = 0, maxError = 0, maxProbe = 0, sum = 0, count = 0, worst;
      function compare(field, actual, expected) {
        if (actual.length !== expected.length) throw Error('Wrong slice size');
        for (let i = 0; i < expected.length; i++) {
          const error = Math.abs(actual[i] - expected[i]);
          if (!Number.isFinite(error)) throw Error('Non-finite field');
          peak = Math.max(peak, Math.abs(expected[i]));
          if (error > maxError) {
            maxError = error;
            worst = {step: cpu.steps, field, i};
          }
          sum += error ** 2;
          count++;
        }
      }
      const [u, v] = feedPoint(board);
      for (const n of [0, 1, 7, 16, 16, 16, 16, 16, 0]) {
        const probe = n === 16 ? [u+3, v] : board.probe;
        const level = n === 16 ? 0 : board.level;
        const {xy, xz, signals} = await gpu.batch(n, probe, level);
        if (xy.length !== nx*ny || xz.length !== nx*nz || signals.length !== 2*n)
          throw Error('Incorrect output length');
        for (let k = 0; k < n; k++) {
          if (signals[k*2] !== Math.fround(cpu.advance())) throw Error('Incorrect source voltage');
          maxProbe = Math.max(maxProbe, Math.abs(signals[k*2+1] - cpu.read(probe,level)));
        }
        if (cpu.steps !== gpu.steps) throw Error('Incorrect clock');
        const expected = cpu.planes(probe, level);
        compare('xy', xy, expected.xy);
        compare('xz', xz, expected.xz);
      }
      results.push({name: board.id, count, peak, maxError, maxProbe, rms: Math.sqrt(sum/count), worst});
      gpu.destroy();
    }
    return results;
  });
  for (const result of boards) {
    console.log('3D FDTD', result);
    assert.ok(result.peak > 1);
    assert.ok(result.maxError < .001);
    assert.ok(result.maxProbe < .001);
    assert.ok(result.rms < .00005);
  }

  const testWorker = await page.evaluate(async () => {
    const {preset} = await import('/board/board.js');
    const {boardSolver, feedPoint, nx, bottom} = await import('/board/fdtd.js');
    const board = preset('cubesat');
    const cpu = boardSolver(board);
    const probe = feedPoint(board);
    const worker = new Worker('/board/worker.js', {type:'module'});
    function request(data) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('Worker timed out')), 15000);
        worker.onerror = e => reject(Error(e.message));
        worker.onmessage = e => {
          clearTimeout(timer);
          if (e.data.error) reject(Error(e.data.error));
          else resolve(e.data);
        };
        worker.postMessage({id:1, probe, level:0, ...data});
      });
    }
    try {
      const first = await request({board, count:4});
      for (let n = 0; n < 4; n++) cpu.advance();
      const paused = await request({count:0, level:1});
      const pin = probe[0] + nx*bottom;
      if (first.xz[pin] !== cpu.planes(probe,0).xz[pin] || paused.xz[pin] !== first.xz[pin])
        throw Error('Worker did not retain the imposed field');
      return [first.backend, first.steps, paused.steps, first.signals.length, paused.signals.length];
    } finally {
      worker.terminate();
    }
  });
  assert.deepEqual(testWorker, ['WebGPU', 4, 4, 8, 0]);
  console.log('Worker playback and paused slice passed');
} finally {
  await browser.close();
}

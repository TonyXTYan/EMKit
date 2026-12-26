// Horizontal cut of z-directed dipoles. All coordinates are in wavelengths.
import {initWasm, waveGrid} from './wasm.js';
import {createWaveGPU} from './wave-gpu.js';
import {SANS, themes} from './kit/style.js';

const tau = 2 * Math.PI;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const levels = 1024;
// Quantise only the display phase, to at most π/32768 rad error per source.
const steps = 32768;
const sine = Float32Array.from({length: steps}, (_, i) => Math.sin(tau * i / steps));

// A diverging signed-field scale. Zero matches the paper in both styles,
// with turquoise positive and blue negative.
const palettes = new WeakMap();
function palette(theme) {
  if (palettes.has(theme)) return palettes.get(theme);
  const background = theme.look.back.map(c => 255*c);
  const positive = theme.light ? [0, 133, 117] : [56, 234, 214];
  const negative = theme.light ? [26, 75, 190] : [49, 130, 255];
  const bytes = new Uint8ClampedArray((2 * levels + 1) * 4);
  for (let i = -levels; i <= levels; i++) {
    const colour = i > 0 ? positive : negative;
    const v = Math.abs(i) / levels;
    const t = .6 * v ** 1.28 + .4 * v ** 14;
    const k = (i + levels) * 4;
    for (let c = 0; c < 3; c++) bytes[k+c] = background[c] + t * (colour[c] - background[c]);
    bytes[k+3] = 255;
  }
  const table = new Uint32Array(bytes.buffer);
  palettes.set(theme, table);
  return table;
}

// A delay is measured in cycles. In an array it's xₙ sin(θ₀), whereas the
// sandbox specifies a phase advance in degrees. Muted elements emit no field.
function emitters(sources) {
  const sum = sources.reduce((v, s) => v + (s.amp ?? 1), 0);
  if (!sum) return [];
  return sources.filter(s => s.amp !== 0).map(s => ({
    x: s.x, y: s.y ?? 0, weight: (s.amp ?? 1) / sum,
    delay: s.delay ?? -(s.phase ?? 0) / 360
  }));
}

export function fieldAt(x, y, sources, out, display = false) {
  sampleAt(x, y, emitters(sources), out, display);
}

// Re(E) = a cos(ωt) + b sin(ωt). Only the radiation term is shown,
// with the point singularity capped at a distance of 0.15 wavelengths.
function sampleAt(x, y, sources, out, display) {
  let a = 0, b = 0;
  for (let n = 0; n < sources.length; n++) {
    const source = sources[n];
    const dx = x - source.x, dy = y - source.y;
    const r = Math.sqrt(dx * dx + dy * dy);
    const turns = r + source.delay;
    const weight = source.weight / Math.max(r, .15);
    if (display) {
      const i = Math.floor(turns * steps + .5);
      a += sine[(i + steps/4) & (steps-1)] * weight;
      b += sine[i & (steps-1)] * weight;
    } else {
      a += Math.cos(tau * turns) * weight;
      b += Math.sin(tau * turns) * weight;
    }
  }
  out[0] = a;
  out[1] = b;
}

export function createWaves(canvas, onChange, onBeforeEdit = () => {}) {
  const ctx = canvas.getContext('2d', {alpha: false});
  const layer = document.createElement('canvas');
  const off = layer.getContext('2d', {alpha: false});
  let theme = themes.dark;
  let key, sources, image, pixels, a, b;
  let w, h, cx, cy, scale, backed, magnification = 1;
  let state, custom, extent, compact, markerSize, focus;
  let probe, drag, label, lastReading;
  const sample = [0, 0];
  let gpu, cpuKey, width, height, contrast, backend='Canvas 2D';
  // The same module also supplies 3D radar sweeps.
  void initWasm();

  // Only linear arrays are mirror symmetric. Cache both quadratures across
  // the full sandbox, with fewer samples while dragging a source.
  function prepare(fast) {
    if (!sources.length) return;
    const budget = fast ? clamp(650000 / sources.length, 42000, 98000)
      : custom ? 420000 : clamp(1350000 / sources.length, 96000, 260000);
    const density = Math.min(1.5, 60 / scale, Math.sqrt(budget / (w * extent)));
    contrast = custom ? 19 : 12;
    width = Math.ceil(w * density);
    height = Math.ceil(extent * density);
  }

  function prepareCPU() {
    if (!image || image.width !== width || image.height !== height) {
      layer.width = width;
      layer.height = height;
      image = off.createImageData(width, height);
      pixels = new Uint32Array(image.data.buffer);
      a = new Float32Array(pixels.length);
      b = new Float32Array(pixels.length);
    }
    if (waveGrid(sources, sine, width, height, w, extent, cx, cy, scale, contrast, levels, a, b)) {
      backend='Wasm SIMD · Canvas 2D';
      return;
    }
    backend='JavaScript · Canvas 2D';
    for (let row = 0, k = 0; row < height; row++) {
      const y = (cy - (row + .5) * extent / height) / scale;
      for (let col = 0; col < width; col++, k++) {
        const x = ((col + .5) * w / width - cx) / scale;
        sampleAt(x, y, sources, sample, true);
        const amp = Math.sqrt(sample[0] ** 2 + sample[1] ** 2);
        const gain = levels * (1 - Math.exp(-contrast * amp)) / (amp || 1);
        a[k] = sample[0] * gain;
        b[k] = sample[1] * gain;
      }
    }
  }

  function paintField(phase) {
    ctx.fillStyle = theme.paper;
    ctx.fillRect(0, 0, w, h);
    if (!sources.length) return;
    const colours = palette(theme);
    gpu ??= createWaveGPU(() => onChange());
    const field = gpu.draw({key, sources, w, extent, cx, cy, scale, custom, colours, phase, width, height});
    if (field) {
      backend='WebGPU · Canvas 2D';
      cpuKey=undefined;
    } else {
      if (cpuKey !== key) {
        prepareCPU();
        cpuKey=key;
      }
      const cos = Math.cos(phase), sin = Math.sin(phase);
      for (let i = 0; i < pixels.length; i++) {
        pixels[i] = colours[Math.floor(levels + .5 + a[i] * cos + b[i] * sin)];
      }
      off.putImageData(image, 0, 0);
    }
    ctx.drawImage(field || layer, 0, 0, w, extent);
    if (custom) return;
    if (!backed) {
      ctx.save();
      ctx.translate(0, h);
      ctx.scale(1, -1);
      ctx.drawImage(field || layer, 0, 0, w, cy);
      ctx.restore();
    }
    const radius = sources.length === 1 ? 3.6 :
      clamp((sources[1].x - sources[0].x) * scale / 4, 1.2, 3.3);
    ctx.fillStyle = theme.strong;
    ctx.strokeStyle = theme.paper;
    ctx.lineWidth = 1.6;
    for (const source of sources) {
      ctx.beginPath();
      ctx.arc(cx + source.x * scale, cy, radius, 0, tau);
      ctx.fill();
      ctx.stroke();
    }
  }

  function grid() {
    const span = 4 * scale;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = theme.veil(.17);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-span, 0); ctx.lineTo(span, 0);
    ctx.moveTo(0, -span); ctx.lineTo(0, span);
    ctx.stroke();
    ctx.setLineDash([3, 5]);
    ctx.strokeRect(-span, -span, span*2, span*2);
    ctx.setLineDash([]);
    const step = state.snap && scale >= 24 ? .25 : .5;
    ctx.fillStyle = theme.veil(.34);
    for (let x = -4; x <= 4; x += step) {
      for (let y = -4; y <= 4; y += step) {
        const size = x % 1 || y % 1 ? 1.15 : 2.3;
        ctx.fillRect(x*scale - size/2, y*scale - size/2, size, size);
      }
    }
    ctx.strokeStyle = theme.veil(.6);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const x of [-1, 1]) for (const y of [-1, 1]) {
      ctx.moveTo((span-10)*x, span*y);
      ctx.lineTo(span*x, span*y);
      ctx.lineTo(span*x, (span-10)*y);
    }
    ctx.stroke();
    if (!state.sources.length) {
      ctx.textAlign = 'center';
      ctx.fillStyle = theme.sheer(.92);
      ctx.fillRect(-116, -29, 232, 58);
      ctx.font = '600 15px ' + SANS;
      ctx.fillStyle = theme.ink;
      ctx.fillText('Place your first element', 0, -4);
      ctx.font = '12px ' + SANS;
      ctx.fillStyle = theme.soft;
      ctx.fillText(state.tool === 'add' ? 'Tap anywhere on the grid' : 'Choose Add and tap the grid', 0, 16);
    }
    ctx.restore();
  }

  function marker(index) {
    const s = state.sources[index];
    if (!s) return;
    const x = cx + s.x * scale, y = cy - s.y * scale;
    const selected = index === state.selected;
    const colour = s.amp ? theme.ink : theme.soft;
    ctx.save();
    if (selected) {
      ctx.beginPath();
      ctx.arc(x, y, markerSize + 4, 0, tau);
      ctx.lineWidth = 4;
      ctx.strokeStyle = theme.paper;
      ctx.stroke();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = theme.strong;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(x, y, markerSize, 0, tau);
    ctx.fillStyle = selected ? theme.ink : theme.well;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = selected ? theme.paper : colour;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = selected ? theme.paper : colour;
    ctx.font = '700 ' + Math.min(12, markerSize + (index < 9 ? 3 : 1)) + 'px ' + SANS;
    ctx.fillText(String(index + 1), x, y + .5);
    if (selected && drag?.source === s && drag.changed) {
      const left = clamp(x - 57, 5, w - 119);
      const top = y < 85 ? y + 20 : y - 45;
      ctx.beginPath();
      ctx.roundRect(left, top, 114, 25, 6);
      ctx.fillStyle = theme.sheer(.95);
      ctx.fill();
      ctx.fillStyle = theme.ink;
      ctx.font = '500 12px ' + SANS;
      ctx.fillText('(' + s.x.toFixed(2) + ', ' + s.y.toFixed(2) + ') λ', left + 57, top + 13);
    }
    ctx.restore();
  }

  function ruler(frequency) {
    const n = scale > 100 ? .5 : scale < 24 ? Math.ceil(40 / scale) : 1;
    const x = w < 480 ? 16 : 23;
    const cm = n * 29.9792458 / frequency;
    const length = cm >= 100 ? (cm/100).toFixed(2) + ' m' : cm.toFixed(1) + ' cm';
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x - 8, 11, Math.max(105, n*scale + 16), 37, 6);
    ctx.fillStyle = theme.sheer(.85);
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = theme.ink;
    ctx.font = '500 12px ' + SANS;
    ctx.fillText(n + 'λ  ·  ' + length, x, 28);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 34); ctx.lineTo(x, 42);
    ctx.moveTo(x, 38); ctx.lineTo(x + n*scale, 38);
    ctx.moveTo(x + n*scale, 34); ctx.lineTo(x + n*scale, 42);
    ctx.stroke();
    ctx.restore();
  }

  function paintProbe() {
    const x = clamp(cx + probe.x * scale, 12, w - 12);
    const y = clamp(cy - probe.y * scale, custom ? 55 : 12,
      Math.min(h - (custom && compact ? 14 : 61), backed ? cy : h));
    probe.x = (x - cx) / scale;
    probe.y = (cy - y) / scale;
    sampleAt(probe.x, probe.y, sources, sample, false);
    const amplitude = Math.hypot(...sample).toFixed(3);
    const distance = Math.hypot(probe.x, probe.y).toFixed(2);
    const editable = custom && state.tool !== 'probe';
    const status = editable ? state.sources.length + (state.sources.length === 1 ? ' element. ' : ' elements. ') +
      (state.sources.length ? 'Element ' + (state.selected+1) + ' selected. Use arrows to move it. ' : '') : '';
    const reading = status + 'Wave field probe, ' + distance + ' wavelengths from centre, relative amplitude ' + amplitude + '.' +
      (editable ? '' : ' Use arrow keys to move.');
    if (reading !== lastReading) {
      canvas.setAttribute('aria-label', reading);
      lastReading = reading;
    }
    const left = x + 142 <= w ? x + 18 : x - 130;
    const top = clamp(y - 24, left < 122 ? 52 : 9, h - 104);
    label = {left, top, width:112, height:48};
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, tau);
    for (let i = 0; i < 4; i++) {
      const dx = Math.cos(i*tau/4), dy = Math.sin(i*tau/4);
      ctx.moveTo(x + 5*dx, y + 5*dy);
      ctx.lineTo(x + 12*dx, y + 12*dy);
    }
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = theme.sheer(.9);
    ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = theme.strong;
    ctx.stroke();
    if (custom) {
      // Keep the readout clear of the editable grid.
      const width = w < 360 ? 145 : 182;
      label = {left:w-width-14, top:12, width, height:31};
      ctx.beginPath();
      ctx.roundRect(label.left, label.top, width, 31, 7);
      ctx.fillStyle = theme.sheer(.94);
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = theme.veil(.25);
      ctx.stroke();
      ctx.font = '500 12px ' + SANS;
      ctx.fillStyle = theme.text;
      ctx.fillText((w < 360 ? '' : 'Probe   ') + distance + ' λ', label.left + 11, 32);
      ctx.fillText('|E|', w - 95, 32);
      ctx.textAlign = 'right';
      ctx.fillStyle = theme.apart[0];
      ctx.fillText(amplitude, w - 26, 32);
      ctx.restore();
      return;
    }
    ctx.beginPath();
    ctx.roundRect(left, top, 112, 48, 8);
    ctx.fillStyle = theme.sheer(.94);
    ctx.fill();
    ctx.strokeStyle = theme.veil(.25);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.font = '500 12px ' + SANS;
    ctx.fillStyle = theme.text;
    ctx.fillText('Probe', left + 11, top + 19);
    ctx.fillText('|E|', left + 11, top + 36);
    ctx.textAlign = 'right';
    ctx.fillStyle = theme.ink;
    ctx.fillText(distance + ' λ', left + 101, top + 19);
    ctx.fillStyle = theme.apart[0];
    ctx.fillText(amplitude, left + 101, top + 36);
    ctx.restore();
  }

  function draw(current, time = 0, style = themes.dark) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    state = current;
    theme = style;
    if (custom !== (state.type === 'custom')) {
      custom = state.type === 'custom';
      magnification = 1;
      focus = probe = drag = null;
    }
    w = rect.width;
    h = rect.height;
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w*dpr)) canvas.width = Math.round(w*dpr);
    if (canvas.height !== Math.round(h*dpr)) canvas.height = Math.round(h*dpr);
    ctx.setTransform(canvas.width/w, 0, 0, canvas.height/h, 0, 0);
    const array = state.type === 'array';
    const count = array ? state.elements : 1;
    const spacing = array ? state.spacing : 0;
    const angle = array ? state.steering * tau / 360 : 0;
    backed = array && state.backed;
    cx = w/2;
    cy = backed ? h*.77 : h/2;
    scale = magnification * Math.min(w / ((count-1) * spacing + 7), h / (backed ? 6.5 : 9.5));
    extent = custom ? h : cy;
    if (custom) {
      compact = globalThis.matchMedia?.('(max-width: 680px)').matches ?? w < 480;
      const top = 60, bottom = compact ? 18 : 71;
      const available = Math.max(40, h - top - bottom);
      scale = magnification * Math.max(1, Math.min(w-40, available) / 8);
      markerSize = clamp(scale * .22, 7, 11);
      cy = top + available/2;
      // Centre a magnified crop on the selected source without panning
      // beneath the pointer while that source is being dragged.
      if (focus && state.sources.length && magnification > 1) {
        const dx = Math.max(0, 4*scale - (w-40)/2);
        const dy = Math.max(0, 4*scale - available/2);
        cx -= clamp(focus.x*scale, -dx, dx);
        cy += clamp(focus.y*scale, -dy, dy);
      }
    }
    const fast = custom && !!drag?.changed;
    const arrangement = custom ? JSON.stringify(state.sources) : [count, spacing, angle];
    const next = [w, h, backed, arrangement, cx, cy, scale, fast].join(',');
    if (key !== next) {
      key = next;
      sources = emitters(custom ? state.sources : Array.from({length: count}, (_, n) => {
        const x = (n - (count-1)/2) * spacing;
        return {x, delay: x * Math.sin(angle)};
      }));
      prepare(fast);
    }
    if (!probe) {
      const r = Math.min(.34*w, .6*cy) / scale;
      probe = custom ? {x: .31*w/scale, y: .19*h/scale}
        : {x: r * Math.sin(angle), y: r * Math.cos(angle)};
    }
    canvas.style.cursor = !custom || state.tool === 'probe' || state.tool === 'add'
      ? 'crosshair' : state.tool === 'erase' ? 'pointer' : drag ? 'grabbing' : 'grab';
    paintField(tau * time * state.frequency / 2.4);
    if (custom) grid();
    ruler(state.frequency);
    if (!custom || state.tool !== 'probe') paintProbe();
    if (custom) {
      for (let i = 0; i < state.sources.length; i++) if (i !== state.selected) marker(i);
      marker(state.selected);
      if (state.tool === 'probe') paintProbe();
    }
  }

  function snap(x) {
    const ticks = state.snap ? 4 : 100;
    return clamp(Math.round(x*ticks) / ticks, -4, 4) || 0;
  }

  function erase(index) {
    if (!state.sources[index]) return;
    onBeforeEdit();
    state.sources.splice(index, 1);
    if (state.selected > index) state.selected--;
    state.selected = Math.max(0, Math.min(state.selected, state.sources.length - 1));
    onChange('edit');
  }

  function hitSource(event) {
    let best = -1;
    let distance = event.pointerType === 'touch' && state.tool !== 'add' ? 21 : markerSize + 5;
    for (const [i, s] of state.sources.entries()) {
      const d = Math.hypot(cx + s.x*scale - event.offsetX, cy - s.y*scale - event.offsetY);
      if (d < distance || (d === distance && state.selected === i)) {
        best = i;
        distance = d;
      }
    }
    return best;
  }

  function moveSource(source, x, y) {
    x = snap(x);
    y = snap(y);
    if (source.x === x && source.y === y) return;
    if (!drag?.changed) onBeforeEdit();
    if (drag) drag.changed = true;
    Object.assign(source, {x, y});
    onChange('edit');
  }

  canvas.tabIndex = 0;
  canvas.style.touchAction = 'none';
  function move(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const x = (event.offsetX + drag.dx - cx) / scale;
    const y = (cy - event.offsetY - drag.dy) / scale;
    if (drag.source) {
      if (custom && state.sources.includes(drag.source)) moveSource(drag.source, x, y);
      return;
    }
    probe.x = x;
    probe.y = y;
    onChange();
  }
  canvas.addEventListener('pointerdown', event => {
    if (!probe || event.button !== 0 || drag) return;
    const id = event.pointerId;
    const tool = custom ? state.tool : 'probe';
    const dx = cx + probe.x*scale - event.offsetX;
    const dy = cy - probe.y*scale - event.offsetY;
    const inLabel = event.offsetX >= label.left && event.offsetX <= label.left + label.width &&
      event.offsetY >= label.top && event.offsetY <= label.top + label.height;
    const grab = inLabel || Math.hypot(dx, dy) <= 15;
    const hit = tool === 'probe' ? -1 : hitSource(event);
    if (tool === 'erase') {
      if (hit >= 0) erase(hit);
      return;
    }
    if (hit >= 0) {
      state.selected = hit;
      const source = state.sources[hit];
      drag = {id, source, dx: cx + source.x*scale - event.offsetX, dy: cy - source.y*scale - event.offsetY};
      canvas.setPointerCapture(id);
      onChange();
    } else if (grab || tool === 'probe') {
      drag = {id, dx: grab ? dx : 0, dy: grab ? dy : 0};
      canvas.setPointerCapture(id);
      move(event);
    } else if (tool === 'add' && state.sources.length < 16) {
      const x = snap((event.offsetX - cx) / scale), y = snap((cy - event.offsetY) / scale);
      if (state.sources.some(s => s.x === x && s.y === y)) return;
      onBeforeEdit();
      const source = {x, y, amp:1, phase:0};
      state.selected = state.sources.push(source) - 1;
      drag = {id, source, dx:0, dy:0, changed:true};
      canvas.setPointerCapture(id);
      onChange('edit');
    }
  });
  canvas.addEventListener('pointermove', move);
  function finish(event) {
    if (!drag || drag.id !== event.pointerId) return;
    drag = null;
    if (custom) onChange();
  }
  canvas.addEventListener('pointerup', finish);
  canvas.addEventListener('pointercancel', finish);
  canvas.addEventListener('lostpointercapture', finish);
  canvas.addEventListener('keydown', event => {
    if (drag || event.ctrlKey || event.metaKey || event.altKey) return;
    const edit = custom && state.tool !== 'probe';
    if (edit && ['Delete', 'Backspace'].includes(event.key)) {
      event.preventDefault();
      erase(state.selected);
      return;
    }
    const step = event.shiftKey ? .5 : edit ? (state.snap ? .25 : .01) : .05;
    const vector = {ArrowUp: [0, step], ArrowDown: [0, -step], ArrowLeft: [-step, 0], ArrowRight: [step, 0]}[event.key];
    if (!vector || !probe) return;
    event.preventDefault();
    if (edit) {
      const s = state.sources[state.selected];
      if (s) moveSource(s, s.x + vector[0], s.y + vector[1]);
      return;
    }
    probe.x += vector[0];
    probe.y += vector[1];
    onChange();
  });
  return {
    draw,
    get backend() { return backend; },
    zoom(factor) {
      magnification = clamp(magnification * factor, .55, 3);
      const s = custom && state.sources[state.selected];
      focus = s ? {x:s.x, y:s.y} : null;
      onChange();
    },
    reset() { magnification = 1; focus = probe = drag = null; onChange(); }
  };
}

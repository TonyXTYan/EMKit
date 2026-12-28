import { alternating, medium, simulate } from "../../js/poling.js";
import { fft } from "../../js/waves.js";

const cyan = "#4edbff", green = "#a3ff76", muted = "#a7bdd5";
const views = ["Pulse", "Spectrum", "Phase", "Energy"];
const clamp = x => Math.min(1, Math.max(0, x));
const percent = x => (100*x).toFixed(2) + "%";
const preset = { crystal: "ktp", nm: 1064, width: 100, intensity: 1.1,
  temperature: 40, walk: true, gvd: true, chirp: 0, signs: alternating(64) };
preset.period = medium(preset).period;

// Cache the distance-time raster across probe movements. Position the
// columns by physical distance even when the grating pitch is chirped.
function raster(s, width) {
  const image = document.createElement("canvas");
  const w = image.width = 640, h = image.height = 240;
  const ctx = image.getContext("2d"), data = ctx.createImageData(w, h);
  let k = 1;
  for (let i = 0; i < w; i++) {
    const z = s.length*i/(w-1);
    while (k < s.frames.length-1 && s.frames[k].z < z) k++;
    const l = s.frames[k-1], r = s.frames[k], f = clamp((z-l.z)/(r.z-l.z));
    for (let j = 0; j < h; j++) {
      const t = (1-j/(h-1))*(s.slip+4*width) - 2*width;
      const y = (t-s.t0)/s.dt;
      const a = Math.floor(y), b = a+1, g = y-a;
      const n = (j*w+i)*4;
      const level = (x, y) => {
        const low = (1-g)*(l[x][a]**2+l[y][a]**2) + g*(l[x][b]**2+l[y][b]**2);
        const high = (1-g)*(r[x][a]**2+r[y][a]**2) + g*(r[x][b]**2+r[y][b]**2);
        return ((1-f)*low+f*high)**0.4;
      };
      const A = level("a", "b"), B = level("u", "v");
      data.data[n] = 7 + 50*A + 186*B;
      data.data[n+1] = 21 + 181*A + 310*B;
      data.data[n+2] = 43 + 241*A + 76*B;
      data.data[n+3] = 255;
    }
  }
  ctx.putImageData(data, 0, 0);
  return image;
}

function traces(s, frame, view, width) {
  if (view === "Energy") return {
    title: "Pulse energy", axis: "z / µm", max: 1,
    points: s.frames.map(f => [f.z, f.fundamental, f.harmonic])
  };
  const points = [];
  const { a, b, u, v } = frame;
  if (view === "Pulse") {
    for (let i = 0; i < a.length; i++) {
      const t = s.t0 + i*s.dt;
      if (t >= -2*width && t <= s.slip+2*width)
        points.push([t, a[i]**2+b[i]**2, u[i]**2+v[i]**2]);
    }
    return { title: "Intensity / incident peak", axis: "t / fs", points, max: Math.max(1, ...points.flatMap(p => p.slice(1))) };
  }
  // Sample time is referenced to t0. Undo the FFT origin shift for the
  // complex phases and reverse bins for the exp(−iωt) convention.
  const spec = (x, y) => {
    const r = x.slice(), i = y.slice();
    fft(r, i);
    return [r, i];
  };
  const [r, i] = spec(a,b), [p, q] = spec(u,v);
  const n = a.length, half = Math.min(n/2-1, Math.ceil(1.6*n*s.dt/width));
  for (let k = -half; k <= half; k++) {
    const j = (n-k)%n;
    const origin = 2*Math.PI*k*s.t0/(n*s.dt);
    points.push([1000*k/(n*s.dt), r[j]**2+i[j]**2, p[j]**2+q[j]**2,
      Math.atan2(i[j],r[j])+origin, Math.atan2(q[j],p[j])+origin]);
  }
  const peak = Math.max(...points.flatMap(p => p.slice(1,3)));
  if (view === "Phase") {
    for (const pt of points) for (const j of [1,2]) {
      const phase = pt[j+2];
      pt[j] = pt[j] < peak*1e-4 ? null : Math.atan2(Math.sin(phase),Math.cos(phase));
    }
    return { title: "Spectral phase / rad", axis: "Δf / THz", points, max: Math.PI };
  }
  for (const pt of points) { pt[1] /= peak; pt[2] /= peak; }
  return { title: "Spectrum / peak", axis: "Δf / THz", points, max: 1 };
}

export function mount(ui) {
  let p = { ...preset }, view = "Pulse", at = p.signs.length;
  let s, heat, layout, drag, play = false, lastTime;
  let presetSelect;
  const inputs = {};
  const load = ui.load;
  if (load?.signs) {
    const candidate = {};
    for (const key of Object.keys(preset)) candidate[key] = load[key];
    try {
      if (!(candidate.intensity >= 0.05) || typeof candidate.walk !== "boolean" ||
          typeof candidate.gvd !== "boolean") throw new RangeError("Invalid shared pulse");
      simulate(candidate);
      p = candidate;
      if (views.includes(load.view)) view = load.view;
      at = Number.isInteger(load.at) && load.at >= 0 && load.at <= p.signs.length ? load.at : p.signs.length;
    } catch { ui.status("Invalid grating settings. Showing the default pulse."); }
  }
  ui.save(() => ({ ...p, view, at }));

  function toggle(on) {
    play = on;
    run.textContent = on ? "Pause" : "Scan";
    lastTime = undefined;
    ui.animate(on);
  }
  function solves() {
    s = simulate(p);
    heat = raster(s,p.width);
    at = Math.min(at, p.signs.length);
    ui.metrics([
      ["Harmonic output", percent(s.frames.at(-1).harmonic)],
      ["Crystal length", s.length.toFixed(1) + " µm"],
      ["Group delay", s.slip.toFixed(1) + " fs"],
      ["Energy drift", s.error.toExponential(1)]
    ]);
    detail.textContent = "Matched pitch at 25 °C " + s.period.toFixed(4) +
      " µm  ·  Material Δk " + s.mismatch.toFixed(4) + " rad/µm  ·  GVD " +
      [s.beta1,s.beta2].map(x => (1000*x).toFixed(0)).join(" / ") + " fs²/mm";
    ui.redraw();
  }
  function update() {
    presetSelect.value = "custom";
    solves();
  }
  function tool(text, fn) {
    const el = document.createElement("button");
    el.textContent = text;
    el.onclick = fn;
    ui.toolbar.append(el);
    return el;
  }
  const buttons = views.map(name => tool(name, () => {
    view = name;
    sync();
  }));
  ui.onReduce(() => toggle(false));
  const run = tool("Scan", () => toggle(!play));
  const detail = document.createElement("p");
  detail.style.cssText = "font-size:.84rem;color:var(--soft);margin:.7rem 0";
  ui.extra.append(detail);
  ui.hint("Drag across the map to probe. Paint the striped bar to flip domains. Arrow keys move the probe and Space flips the next domain.");

  function sync() {
    for (const [key, input] of Object.entries(inputs)) {
      if (input.type === "checkbox") input.checked = p[key];
      else input.value = key === "pairs" ? p.signs.length/2 : p[key];
    }
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(view === views[i])));
    ui.sync();
    ui.redraw();
  }
  function tune() {
    p.period = medium(p).period;
    sync();
  }
  function range(key, label, min, max, step, unit, digits = 0) {
    inputs[key] = ui.range(label,min,max,step,p[key], value => {
      p[key] = value;
      update();
    }, x => x.toFixed(digits) + unit);
  }
  ui.section("Experiment");
  presetSelect = ui.select("Start with", [
    ["walk", "KTP · 100 fs walk-off"], ["long", "KTP · long pulse"],
    ["chirp", "MgO:LiNbO₃ · chirped"], ["defect", "Reverse midway"], ["custom", "Custom"]
  ], load?.signs ? "custom" : "walk", key => {
    if (key === "custom") return;
    p = { ...preset };
    if (key === "long") Object.assign(p, { width: 800, intensity: 2 });
    if (key === "chirp") Object.assign(p, { crystal: "mgln", nm: 1550, chirp: 6, width: 180 });
    if (key === "defect") Object.assign(p, { width: 900, signs: alternating(32) + "-+".repeat(32) });
    at = p.signs.length;
    tune();
    solves();
  });
  inputs.crystal = ui.select("Crystal", [["ktp","PPKTP"],["mgln","MgO:LiNbO₃"]],p.crystal,x => {
    p.crystal = x;
    tune();
    update();
  });
  range("nm","Fundamental",1050,1600,1," nm");
  range("width","Intensity FWHM",60,1000,10," fs");
  range("intensity","Peak intensity",0.05,3,0.05," GW/cm²",2);
  ui.section("Domain grating");
  range("temperature","Temperature",20,150,1," °C");
  range("period","Pitch at 25 °C",5,30,0.0001," µm",4);
  ui.button("Match pitch to wavelength", () => { tune(); update(); });
  range("chirp","Pitch chirp",-20,20,0.1,"%",1);
  inputs.pairs = ui.range("Domain pairs",1,128,1,p.signs.length/2,n => {
    if (at === p.signs.length) at = 2*n;
    p.signs = (p.signs + alternating(n)).slice(0,2*n);
    update();
  });
  ui.button("Alternate polarity", () => { p.signs = alternating(p.signs.length/2); update(); });
  ui.button("Remove reversals", () => { p.signs = "+".repeat(p.signs.length); update(); });
  ui.advanced("Linear propagation");
  for (const [key, label] of [["walk","Group delay mismatch"],["gvd","Group velocity dispersion"]])
    inputs[key] = ui.check(label,p[key],value => { p[key] = value; update(); });
  ui.note("A one-dimensional, lossless pulse model. Energy drift measures total energy conservation. Check conversion accuracy by refining the grid.");

  function probe(x) {
    const { left, span } = layout;
    const z = clamp((x-left)/span)*s.length;
    let k = s.frames.findIndex(f => f.z > z);
    if (k < 0) k = p.signs.length;
    if (drag.paint) {
      const i = k-1;
      if (drag.from === undefined) {
        drag.from = i;
        drag.sign = p.signs[i] === "+" ? "-" : "+";
      }
      const lo = Math.min(i,drag.from), hi = Math.max(i,drag.from)+1;
      p.signs = p.signs.slice(0,lo) + drag.sign.repeat(hi-lo) + p.signs.slice(hi);
      drag.from = i;
      update();
    } else {
      at = z-s.frames[k-1].z < s.frames[k].z-z ? k-1 : k;
      ui.redraw();
    }
  }
  ui.canvas.addEventListener("pointerdown", e => {
    if (!layout) return;
    const rect = ui.canvas.getBoundingClientRect();
    toggle(false);
    ui.canvas.setPointerCapture(e.pointerId);
    drag = { paint: Math.abs(e.clientY-rect.top-layout.rail) <= 15 };
    probe(e.clientX-rect.left);
  });
  ui.canvas.addEventListener("pointermove", e => {
    if (drag) probe(e.clientX-ui.canvas.getBoundingClientRect().left);
  });
  ui.canvas.addEventListener("lostpointercapture", () => { drag = null; });
  ui.canvas.addEventListener("keydown", e => {
    if (!["ArrowLeft","ArrowRight"," "].includes(e.key)) return;
    e.preventDefault();
    toggle(false);
    if (e.key === " ") {
      const i = Math.min(at,p.signs.length-1);
      p.signs = p.signs.slice(0,i)+(p.signs[i] === "+" ? "-" : "+")+p.signs.slice(i+1);
      update();
    } else at = Math.max(0, Math.min(p.signs.length,at+(e.key === "ArrowLeft" ? -1 : 1)));
    ui.redraw();
  });

  ui.draw((c,w,h,time) => {
    if (play) {
      if (lastTime == null) lastTime = time;
      const dt = 5000 / p.signs.length;
      const steps = Math.floor((time-lastTime)/dt);
      lastTime += steps*dt;
      at = (at+steps) % s.frames.length;
    }
    const frame = s.frames[at];
    const left = 45, right = w-15, span = right-left;
    const top = 36, bottom = Math.round(h*0.51), rail = bottom+37;
    layout = { left, span, rail };
    const small = w < 500;
    const label = (x,y,text,col = muted,align = "left",bold = false) => {
      c.font = (bold ? "600 " : "") + (small ? "11px" : "12px") + " system-ui";
      c.fillStyle = col;
      c.textAlign = align;
      c.fillText(text,x,y);
    };
    function line(x,y,X,Y,col) {
      c.strokeStyle = col;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(x,y); c.lineTo(X,Y);
      c.stroke();
    }
    const px = z => left + span*z/s.length;
    label(12,20,p.nm + " nm",cyan,"left",true);
    label(small ? 82 : 105,20,p.nm/2 + " nm",green,"left",true);
    label(right,20,"z " + frame.z.toFixed(1) + " µm  ·  " + percent(frame.harmonic),"#fff","right",true);
    c.drawImage(heat,left,top,span,bottom-top);
    const delay = t => bottom - (bottom-top)*(t+2*p.width)/(s.slip+4*p.width);
    for (const t of [-p.width, 0, s.slip+p.width]) {
      const Y = delay(t);
      label(left-6,Y+4,Math.round(t),muted,"right");
      line(left,Y,right,Y,"#a9cdf233");
    }
    label(left-6,top+1,"fs",muted,"right");
    for (let i=0; i<=4; i++) {
      const z = i*s.length/4;
      line(px(z),top,px(z),bottom,"#a9cdf22a");
      if (!small || i%2===0)
        label(px(z),bottom+16,i===4 ? z.toFixed(0)+" µm" : z.toFixed(0),muted,i===4?"right":"center");
    }
    label(left-7,rail+4,"±d","#d0ccff","right",true);
    const sign = p.signs;
    for (let i=0; i<sign.length; i++) {
      const x = px(s.frames[i].z), next = px(s.frames[i+1].z);
      c.fillStyle = sign[i] === "+" ? "#bea6ff" : "#49337a";
      c.fillRect(x,rail-10,next-x+0.3,20);
      if (next-x > 12) label((x+next)/2,rail+4,sign[i],sign[i] === "+" ? "#251948" : "#fff","center");
    }
    const x = px(frame.z);
    line(x,top,x,bottom,"#fff");
    c.fillStyle = "#fff";
    c.beginPath(); c.moveTo(x,top+5); c.lineTo(x-5,top-4); c.lineTo(x+5,top-4); c.fill();
    const graph = traces(s,frame,view,p.width);
    const { points, max } = graph;
    const a = points[0][0], b = points.at(-1)[0];
    const X = t => left+span*(t-a)/(b-a);
    const base = h-23, high = rail+42;
    const phase = view === "Phase";
    const min = phase ? -max : 0;
    const Y = y => base - (base-high)*(y-min)/(max-min);
    label(left,high-10,graph.title,"#d2e0f0","left",true);
    label(right,high-10,graph.axis,muted,"right");
    for (const y of [min,(min+max)/2,max]) {
      line(left,Y(y),right,Y(y),"#a9cdf227");
      label(left-6,Y(y)+4,y.toFixed(1),muted,"right");
    }
    for (let i=0; i<=4; i++) {
      const t = a+i*(b-a)/4;
      label(X(t),base+15,t.toFixed(view==="Spectrum" || phase ? 1 : 0),muted,i===4?"right":"center");
    }
    if (view === "Energy") line(x,high,x,base,"#fff8");
    else line(X(0),high,X(0),base,"#fff4");
    for (const [i, colour] of [[1,cyan],[2,green]]) {
      c.beginPath();
      let previous = null;
      for (const point of points) {
        const value = point[i];
        if (value !== null) {
          const x = X(point[0]), y = Y(value);
          if (previous === null || (phase && Math.abs(previous-value)>Math.PI)) c.moveTo(x,y);
          else c.lineTo(x,y);
          if (phase) { c.fillStyle = colour; c.fillRect(x-1.5,y-1.5,3,3); }
        }
        previous = value;
      }
      c.lineWidth = 2;
      c.strokeStyle = colour;
      c.stroke();
      if (phase) continue;
      c.lineTo(right,base); c.lineTo(left,base);
      const fade = c.createLinearGradient(0,high,0,base);
      fade.addColorStop(0,colour+"62"); fade.addColorStop(1,colour+"05");
      c.fillStyle = fade; c.fill();
    }
  });
  solves();
  sync();
}

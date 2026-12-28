import { detachableControls } from "./detach.js?v=reading-size-1";
// Hosted at labs/waves/, next to the shared kit assets in radio/.
import { appearance } from "../../radio/appearance-wave.js?v=reading-size-1";

const byId = id => document.getElementById(id);
const root = document.documentElement;
const name = root.dataset.wave;
const canvas = byId("field"), controls = byId("controls"), meter = byId("metrics");
const ctx = canvas.getContext("2d", {alpha:false});
const ranges = [];
let paint, pending, moving = false, getScene = () => ({}), toast;

const embedded = root.dataset.embedded === "true";
const debug = byId("diagnostics");
debug.hidden = embedded || new URLSearchParams(location.search).get("debug") !== "1";
let reduced = false, pause;

function status(message) {
  const box = byId("status");
  clearTimeout(toast);
  box.textContent = message;
  box.hidden = false;
  toast = setTimeout(() => { box.hidden = true; }, 4500);
}

function frame(ms) {
  pending = 0;
  const {width:w, height:h} = canvas.getBoundingClientRect();
  if (!paint || !w || !h) return;
  const scale = Math.min(2, devicePixelRatio || 1);
  const width = Math.round(w*scale), height = Math.round(h*scale);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  if (debug.open) {
    const text = name+" · "+width+" × "+height+" px · "+(moving ? "playing" : "still");
    if (debug.lastElementChild.value !== text) debug.lastElementChild.value = text;
  }
  ctx.save();
  try {
    ctx.setTransform(width/w, 0, 0, height/h, 0, 0);
    ctx.fillStyle = "#0a1526";
    ctx.fillRect(0,0,w,h);
    ctx.beginPath();
    paint(ctx,w,h,ms);
  } finally {
    ctx.restore();
  }
  if (moving) redraw();
}

function redraw() {
  if (!pending) pending = requestAnimationFrame(frame);
}
new ResizeObserver(redraw).observe(canvas);
debug.ontoggle = redraw;
byId("redock").onclick = () => {
  const panel = byId("pref-panel");
  panel.value = "right";
  panel.dispatchEvent(new Event("change"));
  byId("view").focus({preventScroll:true});
};
const syncWindow = detachableControls(controls);
appearance(() => {
  const next = root.dataset.motion === "reduce";
  if (next && !reduced) pause?.();
  reduced = next;
  const action = root.dataset.panel === "hidden" ? "Show controls" : "Hide controls";
  byId("hide").title = action + " (S)";
  byId("hide").setAttribute("aria-label", action);
  syncWindow();
  redraw();
});

addEventListener("keydown", event => {
  if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.defaultPrevented ||
      event.target.closest("dialog,select,input,textarea,[contenteditable]")) return;
  if (event.key === "Escape" && !root.dataset.detached && root.dataset.panel === "float") byId("redock").click();
  if (event.key.toLowerCase() === "s") byId("hide").click();
});

function element(parent, tag, text) {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  parent.append(e);
  return e;
}

function metrics(items) {
  while (meter.childElementCount > items.length) meter.lastChild.remove();
  items.forEach(([key,value], i) => {
    let group = meter.children[i];
    if (!group) {
      group = element(meter,"div");
      element(group,"dt");
      element(group,"dd");
    }
    if (group.firstChild.textContent !== String(key)) group.firstChild.textContent = key;
    if (group.lastChild.textContent !== String(value)) group.lastChild.textContent = value;
  });
}

function readScene() {
  if (!location.hash.startsWith("#scene=")) return {};
  try {
    if (location.hash.length > 32768) throw Error();
    const scene = JSON.parse(decodeURIComponent(location.hash.slice(7)));
    if (scene && typeof scene === "object" && !Array.isArray(scene)) return scene;
  } catch { /* Invalid wrappers use defaults. The lab validates the contents. */ }
  status("Could not read this scene. Loaded the default experiment.");
  return {};
}

let group = controls;
const ui = {
  get reduced() { return reduced; },
  onReduce(fn) { pause = fn; },
  canvas, controls, toolbar:byId("toolbar"), extra:byId("extra"), load:readScene(),
  redraw, status, metrics,
  save(get) { getScene = get; },
  draw(fn) { paint = fn; redraw(); },
  animate(on) { moving = on; redraw(); },
  hint(text) { byId("hint").textContent = text; },
  section(title) { group = controls; return element(group,"h2",title); },
  advanced(title) {
    if (embedded) {
      if (title) this.section(title);
      return;
    }
    group = element(controls,"details");
    element(group,"summary","Advanced parameters");
    if (title) element(group,"h2",title);
  },
  note(text) { return element(group,"p",text); },
  button(text, fn) {
    const b = element(group,"button",text);
    b.onclick = fn;
    return b;
  },
  select(text, options, initial, fn) {
    const label = element(group,"label",text);
    const select = element(label,"select");
    for (const [value,title] of options) select.add(new Option(title,value));
    select.value = initial;
    select.onchange = () => fn(select.value);
    return select;
  },
  check(text, initial, fn) {
    const label = element(group,"label");
    label.className = "toggle";
    const input = element(label,"input");
    input.type = "checkbox";
    input.checked = initial;
    input.onchange = () => fn(input.checked);
    label.append(text);
    return input;
  },
  range(text, min, max, step, initial, fn, format = String) {
    const label = element(group,"label");
    label.className = "slider";
    element(label,"span",text);
    const readout = element(label,"span");
    const input = element(label,"input");
    Object.assign(input,{type:"range",min,max,step,value:initial});
    input.setAttribute("aria-label",text);
    function sync() {
      readout.textContent = format(input.valueAsNumber);
      input.setAttribute("aria-valuetext",readout.textContent);
    }
    ranges.push(sync);
    input.oninput = () => { sync(); fn(input.valueAsNumber); };
    sync();
    return input;
  },
  sync() { for (const sync of ranges) sync(); }
};

function address(mode) {
  const url = new URL("../../"+mode+"/"+name+"/",location.href);
  url.hash = "scene=" + encodeURIComponent(JSON.stringify(getScene()));
  return url.href;
}

byId("reset").onclick = () => {
  history.replaceState(null,"",location.pathname+location.search);
  location.reload();
};
addEventListener("hashchange", () => location.reload());
// Shared navigation sets the destination and reading preferences. Add only the live scene.
byId("open").onclick = e => { e.currentTarget.hash = new URL(address("lab")).hash; };
const feedback = byId("feedback");
for (const target of ["guide","view","all","share"]) {
  byId(target).onclick = () => {
    if (target === "share") {
      byId("scene-link").value = address("lab");
      const src = address("embed").replaceAll("&","&amp;").replaceAll('"',"&quot;");
      byId("embed-code").value = '<iframe src="'+src+'" title="'+document.title+
        '" loading="lazy" style="width:100%;height:780px;border:0"></iframe>';
      feedback.textContent = "";
    }
    byId(target+"-dialog").showModal();
  };
}
for (const [button,field] of [["copy","scene-link"],["embed","embed-code"]]) {
  byId(button).onclick = async () => {
    const input = byId(field);
    try {
      await navigator.clipboard.writeText(input.value);
      feedback.textContent = "Copied.";
    } catch {
      input.focus();
      input.select();
      feedback.textContent = "Copy the selected text to share this experiment.";
    }
  };
}
function download(blob, extension) {
  if (!blob) { feedback.textContent = "Could not save the plot."; return; }
  const link = document.createElement("a");
  link.download = "EMKit-"+name+"."+extension;
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href),10000);
}
byId("image").onclick = () => canvas.toBlob(blob => download(blob,"png"));
byId("settings").onclick = () => {
  const text = JSON.stringify({lab:name, scene:getScene()}, null, 2);
  download(new Blob([text], {type:"application/json"}), "json");
};

const {mount} = await import("./"+name+".js");
mount(ui);

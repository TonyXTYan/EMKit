// The kit draws the picture and film. These settings describe a fresh mount,
// so a shared game starts on the first tube without revealing an answer.
import { snapshot, encode, decode, asJavaScript } from "./sharing.js";

const $ = id => document.getElementById(id);

export function address(base, record, query, frame = false) {
  const url = new URL(base);
  const local = url.protocol === "file:";
  if (frame && local) throw new Error("Open the hosted lab to copy an iframe.");
  const deep = /\/(lab|embed)\/[^/]+(?:\/(?:index\.html)?)?$/.test(url.pathname);
  if (deep && !local && !url.pathname.endsWith("index.html") && !url.pathname.endsWith("/")) url.pathname += "/";
  const route = record.routes[frame ? "embed" : "lab"];
  const target = local ? url : new URL((deep ? "../../" : "") + route, url);
  target.search = query;
  target.hash = local ? record.routes.standalone : "";
  return target.href;
}

function serialise(view, record, format) {
  const options = snapshot(view);
  const { demo } = view;
  if (format === "js") return asJavaScript(demo, { ...options, theme: view.theme.name });
  const query = new URLSearchParams(encode(demo, options));
  if (format === "settings") {
    // List defaults too so every editable parameter has a visible example.
    for (const [name, value] of Object.entries(options.params)) query.set("p." + name, value);
    if (options.blend) query.set("blend", options.blend);
    return Array.from(query, ([name, value]) => name + "=" + value).join("\n");
  }
  const frame = format === "iframe";
  if (frame) query.set("theme", view.theme.name);
  else for (const key of ["appearance", "canvas", "experience", "panel"]) query.set(key, $(key).value);
  const url = address(location.href, record, query, frame);
  if (!frame) return url;
  const element = document.createElement("iframe");
  element.src = url;
  element.title = demo.title;
  element.style.cssText = "width:100%;height:" + (demo.name === "nmr" ? "900px" : "520px") + ";border:0";
  element.loading = "lazy";
  return element.outerHTML;
}

/** The address of a lab with its settings as they stand. */
export const link = ({ view, record }) => serialise(view, record, "link");

async function apply(view, options) {
  view.pause();
  view.probe(null);
  view.set(options.params);
  view.reset({ seed: options.seed ?? null });
  if (view.demo.name === "nmr") {
    if (options.blend) view.act("blend", options.blend);
  } else {
    view.speed = options.speed ?? 1;
    const { yaw = null, pitch = null, above = 0 } = options;
    view.look({ yaw, pitch, above });
    $("overhead")?.setAttribute("aria-pressed", String(Boolean(above)));
    await view.seek(options.time ?? 0);
    if (options.play) view.play();
  }
  await view.settled();
}

export function exporter(active) {
  const format = $("format");
  const editor = $("settings");
  const status = $("export-status");
  const render = () => {
    const { view, record } = active();
    status.textContent = "";
    editor.readOnly = format.value !== "settings";
    $("apply").hidden = editor.readOnly;
    $("apply").textContent = view.demo.name === "nmr" ? "Apply and restart" : "Apply";
    try {
      editor.value = serialise(view, record, format.value);
    } catch (error) {
      editor.value = "";
      status.textContent = error.message;
    }
    $("copy").disabled = !editor.value;
  };
  format.onchange = render;
  $("copy").onclick = async () => {
    editor.select();
    try {
      await navigator.clipboard.writeText(editor.value);
      status.textContent = "Copied.";
    } catch {
      status.textContent = "Text selected. Use your device’s Copy command.";
    }
  };
  $("apply").onclick = async () => {
    const { view } = active();
    try {
      const options = decode(view.demo, editor.value);
      $("apply").disabled = true;
      await apply(view, options);
      render();
      status.textContent = "Settings applied.";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      $("apply").disabled = false;
    }
  };
  $("save-spectrum").onclick = () => {
    const { view } = active();
    const svg = view.still({ width: 1200, height: 480 });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    link.download = "emkit-nmr.svg";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  };
  return render;
}

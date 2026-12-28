// This is the local page boundary. Native views and controls keep their
// listeners when placed in the menus, including when changing labs.
import { controls, demos, manifest } from "./index.js";
import { saving } from "./kit/saving.js";
import { exporter } from "./export.js";

const $ = id => document.getElementById(id);
const records = manifest(demos);

// Bind only the full pages. An embed takes its palette from its own URL.
function appearance(views) {
  const root = document.documentElement;
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  const search = new URLSearchParams(location.search);
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let previousMotion;
  let preferences={};
  try { preferences=JSON.parse(localStorage.getItem("physics-doc-reading-v1"))||{}; } catch { /* Optional storage */ }
  $("debug").hidden=search.get("debug")!=="1";
  const reduced=()=>$("readingMotion").value==="reduce"||($("readingMotion").value==="system"&&motion.matches);
  for(const [id,value] of [["readingSize",search.get("readingSize")??preferences.size??"100"],["readingMotion",search.get("readingMotion")??preferences.motion??"system"]]){
    if(Array.from($(id).options).some(option=>option.value===String(value)))$(id).value=String(value);
    else if(id==="readingSize")$(id).value="100";
  }
  const persistReading=()=>{try{localStorage.setItem("physics-doc-reading-v1", JSON.stringify({...preferences,size:$("readingSize").value,motion:$("readingMotion").value}));}catch{}};
  for(const id of ["readingSize","readingMotion"])$(id).onchange=()=>{persistReading();refresh();};
  const canvas = () => $("canvas").value === "auto" ? root.dataset.theme : $("canvas").value;
  const refresh = () => {
    const choice = $("appearance").value;
    root.dataset.theme = choice === "system" ? (scheme.matches ? "dark" : "light") : choice;
    root.dataset.contrast = String(choice === "contrast");
    root.dataset.readingSize = $("readingSize").value;
    root.dataset.motion = reduced() ? "reduce" : "full";
    if (reduced() && previousMotion!==true) for (const view of views.values()) view.pause();
    previousMotion=reduced();
    root.dataset.panel = $("panel").value;
    root.dataset.experience = $("experience").value;
    $("restore").hidden = root.dataset.panel !== "hidden";
    for (const view of views.values()) if (view.theme.name !== canvas()) view.theme = canvas();
    for (const a of document.querySelectorAll(".em-lab-nav [data-kit-destination], #related[data-kit-destination]")) {
      const url=new URL(a.getAttribute("href"),location.href); const role=a.dataset.kitDestination;
      const layout=$("experience").value==="academic"?(role==="docs"?"academic":"plain"):(role==="docs"?"modern":role==="lab"?"workbench":"native");
      url.searchParams.set("layout",layout);url.searchParams.set("theme",choice);
      url.searchParams.set(role==="lab"?"readingSize":"size",$("readingSize").value);
      url.searchParams.set(role==="docs"?"motion":"readingMotion",$("readingMotion").value);
      a.href=url.href;
    }
    dispatchEvent(new CustomEvent("qmkit-theme", { detail: root.dataset.theme }));
  };
  for (const key of ["appearance", "canvas", "panel", "experience"]) {
    const select = $(key);
    let value = search.get(key);
    if (key === "experience" && !value && search.has("layout")) value=["academic","plain"].includes(search.get("layout"))?"academic":"modern";
    if (key === "appearance" && !value) {
      value = search.get("theme");
      try { value ??= localStorage.getItem("emkit-appearance"); } catch { /* Offline storage is optional. */ }
    }
    if (Array.from(select.options).some(option => option.value === value)) select.value = value;
    select.onchange = () => {
      if (key === "appearance") {
        try { localStorage.setItem("emkit-appearance", select.value); } catch { /* Keep it for this page. */ }
      }
      refresh();
    };
  }
  let side = $("panel").value === "left" ? "left" : "right";
  function togglePanel() {
    const panel = $("panel");
    if (panel.value === "hidden") panel.value = side;
    else {
      side = panel.value;
      panel.value = "hidden";
    }
    refresh();
  }
  $("restore").onclick = togglePanel;
  document.addEventListener("keydown", e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || e.defaultPrevented ||
        document.querySelector("dialog[open]") || e.target.matches("select,input,textarea") || e.target.isContentEditable) return;
    if (e.key.toLowerCase() === "s" || (e.key === "Escape" && root.dataset.panel === "hidden")) togglePanel();
  });
  scheme.addEventListener("change", refresh);
  motion.addEventListener("change", refresh);
  refresh();
  return {canvas,reduced,refresh};
}

function install(view, record) {
  if (record.name === "nmr") {
    const field = $("field");
    const summary = document.createElement("button");
    summary.id = "field-summary";
    summary.onclick = () => document.querySelector('[data-open="simulation"]').click();
    field.before(summary);
    $("spectrometer").append(field);
    $("spectrum-view").append($("area").closest("label"));
    $("stage").before($("compact-score"));
    const show = () => {
      summary.textContent = view.params.mhz + " MHz";
      $("compact-score").textContent = $("prompt").textContent + " · " + $("score").textContent + " / 500";
    };
    show();
    view.on("frame", show);
  } else {
    // Generate all of the native fields once. Their placement is decided
    // by the catalogue, independently of the kit's legacy grouping.
    const form = controls(view, $("relaxation"), { advanced: true });
    for (const [key, spec] of Object.entries(record.controls)) {
      if (spec.placement === "inline") continue;
      const input = document.querySelector(`[data-param="${key}"]`);
      const row = input.closest("fieldset, .slide");
      $(spec.role === "view" ? "echo-view" : "relaxation").append(row);
    }
    if (form.children.length) $("relaxation").append(form);
    else form.remove();
    const above = view.main.row.querySelector("[aria-pressed]");
    if (above) {
      above.id = "overhead";
      $("echo-view").append(above);
    }
    saving(view, $("echo-saving"));
  }
}

function describe(view) {
  if (!view.shown) return;
  if (view.demo.name === "nmr") {
    $("set-seed").textContent = "Set seed " + view.seed + " · Change it in Export to deal a new set.";
    const { shift_ppm, coupling_Hz } = view.demo.readings(view.shown.frame);
    const mhz = view.params.mhz;
    $("measurement").textContent = `The selected group is ${(shift_ppm * mhz).toFixed(1)} Hz from the reference. ` +
      (coupling_Hz ? `Its ${coupling_Hz} Hz splitting spans ${(coupling_Hz / mhz).toFixed(4)} ppm per interval.` : "It has no resolved splitting.");
  } else {
    const { frequency, net } = view.shown.frame;
    $("measurement").textContent = `At 3 T the free proton frequency is ${frequency.toFixed(3)} MHz. ` +
      `At ${view.t.toFixed(1)} ms the transverse signal is ${(100 * net.transverse).toFixed(1)}% of the equilibrium magnetisation.`;
  }
  const { width, height } = view.main.canvas;
  $("diagnostics").textContent = `Backend ${view.using?.backend ?? "js"} · Canvas ${width} × ${height} px · Last calculation ${view.took.toFixed(2)} ms`;
}

export function workbench(views) {
  if (location.protocol === "https:" || location.protocol === "http:") {
    $("catalogue").querySelector("nav").append($("radio-links").content);
  }
  const {canvas,reduced,refresh} = appearance(views);
  let current;
  const render = exporter(() => current);
  $("speed").onchange = e => {
    const input = e.target;
    if (input.value && input.validity.valid) current.view.speed = +input.value;
    input.value = current.view.speed;
  };
  for (const opener of document.querySelectorAll("[data-open]")) {
    const dialog = $(opener.dataset.open);
    opener.setAttribute("aria-haspopup", "dialog");
    opener.setAttribute("aria-controls", dialog.id);
    opener.onclick = () => {
      if (dialog.id === "export") render();
      if (dialog.id === "simulation") {
        $("speed").value = current.view.speed;
        describe(current.view);
      }
      dialog.showModal();
    };
  }
  for (const dialog of document.querySelectorAll(".tool, .guide")) {
    dialog.addEventListener("click", event => {
      if (event.target.closest("a.card")) return dialog.close();
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
  }
  function show(view, fresh) {
    const record = records.find(r => r.name === view.demo.name);
    current = { view, record };
    for (const menu of document.querySelectorAll("dialog[open]")) menu.close();
    if (fresh) {
      install(view, record);
      view.on("frame", () => {
        if (view === current.view && $("simulation").open) describe(view);
      });
    }
    for (const element of document.querySelectorAll("[data-for]")) element.hidden = element.dataset.for !== record.name;
    $("lab-title").textContent = record.title;
    $("compact-score").hidden = record.name !== "nmr";
    $("model").textContent = record.model;
    $("limits").textContent = record.limits;
    const next = records.find(r => r.name === record.related[0]);
    const related = $("related");
    if(document.body.dataset.hostedLab==="true"){
      related.href="../"+next.name+"/";
      related.dataset.kitDestination="lab";
      refresh();
    }else related.href=next.routes.standalone;
    $("related").textContent = next.title;
  }
  return { canvas, reduced, show };
}

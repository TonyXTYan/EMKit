// The page of one of these labs, which labs/tools/native.mjs writes: its picture with its buttons, and the panel beside it. After SRKit's labs/page.js.
// The bar over it, the menu behind the circle and the words under it are the ones that all kits share, from labs/tools/pages/.
import { movable } from "../apart.js";
import { usual } from "../kit/define.js";
import { read } from "../kit/given.js";
import { keep, remembered } from "../kit/graphics.js";
import { mount } from "../kit/mount.js";
import { panel } from "../kit/panel.js";
import { explain } from "./help.js";
import { resolution } from "./resolution.js";

const root = document.documentElement;
const { demo: name } = document.body.dataset;
const theme = () => (root.dataset.theme === "light" ? "light" : "dark");
const store = {
  get(key, where = "sessionStorage") { try { return globalThis[where].getItem(key); } catch { return null; } },
  set(key, value, where = "sessionStorage") { try { globalThis[where].setItem(key, value); } catch { /* nothing is kept here */ } },
};
const box = (parent, className) => parent.appendChild(Object.assign(document.createElement("div"), { className }));
const digits = (v) => (typeof v === "number" ? +v.toPrecision(6) : v);

/** The lab as it stands, as an address has it: what is not as the lab starts, the time if it stands still, and where it is seen from. */
function link(view) {
  const { demo, params } = view, start = usual(demo, params), { table } = view.main, out = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== (demo.params[key].brings ? demo.params[key].value : start[key])) out.set(key, digits(value));
  if (!view.playing) out.set("time", digits(view.t));
  for (const key of ["yaw", "pitch"]) if (table && table[key] !== null && Math.abs(table[key] - (table.start?.[key] ?? table[key])) > 1e-3) out.set(key, Math.round((table[key] * 180) / Math.PI));
  return String(out);
}

/** A few words on the picture about what a hand can do there. They go with the first press, and don't come back in this browser. */
function hint(demo, stage) {
  const key = "emkit-handled";
  const done = (store.get(key, "localStorage") ?? "").split(" ");
  if (!demo.hint || done.includes(demo.name)) return;
  const it = box(stage, "qmkit-hint first");
  it.textContent = demo.hint;
  stage.addEventListener("pointerdown", (e) => {
    if (!e.target.closest("canvas")) return;
    it.remove();
    store.set(key, [...done, demo.name].join(" ").trim(), "localStorage");
  }, { capture: true });
}

function place(demo, section) {
  section.classList.add("split");
  const stage = box(section, `stage ${demo.shape}`), key = `emkit-${demo.name}`;
  const { options: { theme: _, params, ...linked }, wrong } = read(demo, location.search);
  for (const why of wrong) console.warn(`EMKit, ${demo.name}: ${why}`);
  let before = {};
  try { before = JSON.parse(store.get(key) ?? "{}"); } catch { /* of another version of the page */ }
  const given = Object.keys(params).length + Object.keys(linked).length > 0;
  const options = { theme: theme(), buttons: true, watch: section, ...remembered("emkit", demo), ...(root.dataset.motion === "less" && { play: false }), ...linked };
  let view;
  try {
    view = mount(stage, demo, { ...options, params: given ? params : before });
  } catch {
    stage.replaceChildren();
    view = mount(stage, demo, options);
  }
  keep("emkit", view); // how finely it is drawn, for the row Graphics in the menu View
  addEventListener("qmkit-theme", () => { view.theme = theme(); });
  let rests = false; // whether the choice of less motion stopped it
  addEventListener("physics-kits-motion", ({ detail }) => {
    if (detail === "less") { rests = view.playing; view.pause(); } else if (rests) view.play();
  });
  hint(demo, stage);
  const side = box(section, "beside"), column = panel(view, side, { heading: "h1", column: true });
  demo.tools?.(view, column.querySelector(".controls"), link);
  resolution(column.querySelector(".controls"));
  explain(view, side);
  if (demo.clock.along) { // what runs here is a distance
    for (const it of side.querySelectorAll(".stay label span")) it.textContent = "Stay at";
    side.querySelector('.stay input[type="text"], .stay input[type="number"], .stay input:not([type])')?.setAttribute("aria-label", "The distance to stay at");
  }
  movable(section, side, column.querySelector(".title"));
  let [kept, addressed, drawn] = [view.params, given, 0];
  addEventListener("lab-linked", () => { addressed = true; });
  view.on("frame", () => {
    drawn += 1;
    if (view.params === kept) return;
    store.set(key, JSON.stringify(kept = view.params));
    if (addressed) history.replaceState(history.state, "", location.pathname); // or a reload would bring back what the link had
    addressed = false;
  });
  dispatchEvent(new CustomEvent("lab-ready", { detail: { link: () => link(view), drawn: () => drawn, playing: () => view.playing && view.t < view.end, how: () => view.using?.backend ?? null } }));
}

try {
  const { default: demo } = await import(new URL(`./${name}.js${new URL(import.meta.url).search}`, import.meta.url).href);
  place(demo, document.querySelector(".demo"));
} catch (error) {
  document.querySelector(".failed").hidden = false;
  throw error;
}

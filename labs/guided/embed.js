// One of these labs alone, for a frame on another page. Its address says how it is set up, with the names of ../kit/given.js.
import { controls } from "../kit/controls.js";
import { read } from "../kit/given.js";
import { keep, remembered } from "../kit/graphics.js";
import { mount } from "../kit/mount.js";

try {
  const { default: demo } = await import(new URL(`./${document.body.dataset.demo}.js${new URL(import.meta.url).search}`, import.meta.url).href);
  const { options, parts, wrong } = read(demo, location.search), main = document.querySelector("main");
  for (const why of wrong) console.warn(`EMKit, ${demo.name}: ${why}`);
  document.body.dataset.theme = options.theme ?? "dark";
  const view = mount(main.appendChild(Object.assign(document.createElement("div"), { className: "stage" })), demo, { ...remembered("emkit", demo), ...options, buttons: parts.buttons ?? true, caption: parts.caption ?? false });
  keep("emkit", view);
  if (parts.controls) controls(view, main);
  if (parts.stay && options.time !== undefined) view.probe(options.time);
  document.querySelector("footer").hidden = parts.link === false;
} catch (error) {
  document.querySelector(".failed").hidden = false;
  throw error;
}

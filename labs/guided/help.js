// What a setting or a reading means, in a small box while the pointer or the keyboard is on it. A setting has its words in `help`,
// and a lab has those of its readings in `explains`, by the start of their names.
import { make } from "../kit/controls.js";

const WAIT = 350; // milliseconds that the pointer rests before the box comes

export function explain(view, panel) {
  const { demo } = view;
  const tip = make("div", "tip", panel);
  tip.id = `${demo.name}-tip`;
  tip.setAttribute("role", "tooltip");
  tip.hidden = true;
  let timer = 0;
  const hide = () => { clearTimeout(timer); tip.hidden = true; };
  const words = (target) => {
    const row = target.closest?.(".slide, .choice, .pick, .numbers dl > div");
    if (!row || !panel.contains(row)) return null;
    const name = row.querySelector("[data-param]")?.dataset.param;
    const text = row.dataset.help ?? (name ? demo.params[name]?.help : Object.entries(demo.explains ?? {}).find(([start]) => row.querySelector("dt")?.textContent.startsWith(start))?.[1]);
    return text ? { row, text } : null;
  };
  const show = ({ row, text }) => {
    tip.textContent = text;
    tip.hidden = false;
    const at = row.getBoundingClientRect(), view_ = row.ownerDocument.defaultView;
    const [w, h] = [tip.offsetWidth, tip.offsetHeight];
    tip.style.left = `${Math.max(8, Math.min(at.left, view_.innerWidth - w - 8))}px`;
    tip.style.top = `${at.bottom + h + 6 < view_.innerHeight ? at.bottom + 4 : Math.max(4, at.top - h - 4)}px`;
  };
  panel.addEventListener("pointerover", (e) => {
    if (e.pointerType === "touch") return;
    const its = words(e.target);
    hide();
    if (its) timer = setTimeout(() => show(its), WAIT);
  });
  panel.addEventListener("pointerleave", hide);
  panel.addEventListener("pointerdown", hide);
  panel.addEventListener("focusin", (e) => {
    hide();
    const its = e.target.matches?.(":focus-visible") && words(e.target);
    if (!its) return;
    show(its);
    e.target.setAttribute("aria-describedby", tip.id);
  });
  panel.addEventListener("focusout", hide);
  panel.addEventListener("keydown", (e) => { if (e.key === "Escape" && !tip.hidden) { hide(); e.stopPropagation(); } });
  for (const type of ["scroll", "resize"]) addEventListener(type, hide, { passive: true, capture: true });
}

// How finely the lab is drawn, as a setting beside its others. It is the same choice as Graphics in the menu View: both go by `window.labGraphics`, which ../kit/graphics.js gives the page.
import { make } from "../kit/controls.js";

const NAMES = { lowest: "Lowest", low: "Low", medium: "Medium", high: "High" };
const HELP = "How finely the pictures are drawn. Automatic goes as fine as this computer keeps up with. Any other choice stays as you set it, in every lab. The physics is the same on all of them.";

export function resolution(form, lab = globalThis.labGraphics) {
  if (!form || !lab) return;
  const row = make("label", "field pick", form);
  row.dataset.help = HELP;
  make("span", "", row, "Resolution");
  const pick = make("select", "", row), all = Object.fromEntries(lab.levels.map((level) => [level, make("option", "", pick, NAMES[level] ?? level)]));
  for (const [level, option] of Object.entries(all)) option.value = level;
  const show = () => {
    const words = `Automatic, ${(NAMES[lab.now()] ?? lab.now()).toLowerCase()} now`;
    if (all.auto.textContent !== words) all.auto.textContent = words;
    if (pick.value !== lab.get()) pick.value = lab.get();
  };
  pick.addEventListener("change", () => lab.set(pick.value));
  lab.on(show);
  show();
}

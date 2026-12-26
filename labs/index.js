// The same entry points as the other kits, for a page, a headless run or a still.
import nmr from "./nmr.js";
import echo from "./spin-echo.js";
import { Run } from "./kit/run.js";
import { mount as show } from "./kit/mount.js";
import { still as picture } from "./kit/still.js";
import { film as render } from "./kit/film.js";

export const demos = [nmr, echo];

function pick(name) {
  const lab = demos.find(item => item.name === name);
  if (!lab) throw new RangeError(`Unknown lab "${name}"`);
  return lab;
}

export const run = (name, params, options) => new Run(pick(name), params, options);
export const mount = (element, name, options) => show(element, pick(name), options);
export const still = (name, options) => picture(pick(name), options);
export const film = (name, options) => render(pick(name), options);
export { panel } from "./kit/panel.js";
export { controls } from "./kit/controls.js";
export { manifest } from "./integration.js";

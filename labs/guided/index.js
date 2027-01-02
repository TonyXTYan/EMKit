// The labs on guided waves, with the entry points that the other labs have in ../index.js: for a page, a run with nothing to look at, or a still.
import fibre from "./fibre.js";
import pulse from "./pulse.js";
import waveguide from "./waveguide.js";
import { Run } from "../kit/run.js";
import { mount as show } from "../kit/mount.js";
import { still as picture } from "../kit/still.js";

export const demos = [waveguide, fibre, pulse];

function pick(name) {
  const lab = demos.find((it) => it.name === name);
  if (!lab) throw new RangeError(`Unknown lab "${name}"`);
  return lab;
}
export const run = (name, params, options) => new Run(pick(name), params, options);
export const mount = (element, name, options) => show(element, pick(name), options);
export const still = (name, options) => picture(pick(name), options);

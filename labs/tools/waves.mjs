import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { icon } from "../radio/web/icons.js";

export const waveLabs = {
  slab: {
    title: "Negative-index slab", tab: "Refraction", icon: "layers",
    summary: "Move the source and follow the wave through a flat lens.",
    challenge: "Choose Two emitters · ideal. Raise Loss at 10 GHz from zero to 0.010. Does high transmission guarantee two distinct images? Turn off evanescent modes and try again.",
    limit: "This is a frequency-domain calculation. Follow the phase and the energy separately. A sharp image in an ideal slab does not establish broadband resolution."
  },
  metasurface: {
    title: "Programmable metasurface", tab: "Metasurface", icon: "grid",
    summary: "Paint a reflecting surface and steer the diffracted beams.",
    challenge: "Start with two opposite phase states. Try to cancel just one of the twin beams at normal incidence. Now allow four phase states and reverse the ramp.",
    limit: "The spectrum of a prescribed boundary is an angular decomposition. Quantitative power accounting needs the normal flux of each propagating mode."
  },
  poling: {
    title: "Nonlinear crystal", tab: "Crystal", icon: "pulse",
    summary: "Reverse crystal domains and watch a pulse generate its second harmonic.",
    challenge: "Compare a uniform crystal with a periodically poled crystal. Shorten the pulse and see how far it travels before the harmonic separates. Try reversing only part of the domain pattern.",
    limit: "The envelope calculation follows a single propagation axis. Real samples can add absorption, transverse effects and fabrication errors."
  }
};

const pages = Object.entries(waveLabs);
const template = new URL("../waves/index.html", import.meta.url);
export function writeWaves(out, catalogue, withDocs) {
  const html = readFileSync(template, "utf8");
  const folder = join(out, "labs/waves");
  mkdirSync(folder, {recursive:true});
  mkdirSync(join(out, "js"), {recursive:true});
  for (const file of ["workbench.css", "workbench.js", ...pages.map(([id]) => id + ".js")])
    cpSync(new URL(file, template), join(folder, file));
  for (const file of ["waves", "crystals", "doubling-amplitudes", ...Object.keys(waveLabs)])
    cpSync(new URL("../../js/" + file + ".js", import.meta.url), join(out, "js", file + ".js"));

  const guide = id => withDocs ? "../../docs/" + id + ".html" :
    "https://github.com/TonyXTYan/EMKit/blob/main/docs/" + id + ".md";
  for (const [name, lab] of pages) {
    const tabs = pages.map(([id, item]) =>
      `<a href="../../lab/${id}/"${id === name ? ' aria-current="page"' : ''}>${item.tab}</a>`).join("");
    const chooser = catalogue.map(([id, title]) =>
      `<a href="../../lab/${id}/">${title}</a>`).join("");
    for (const mode of ["lab", "embed"]) {
      const dest = join(out, mode, name);
      mkdirSync(dest, {recursive:true});
      const values = {...lab, name, tabs, chooser, guide:guide(name),
        docs:withDocs ? '<a href="../../docs/">Documentation</a>' : "",
        embed:mode === "embed" ? 'data-embedded="true"' : ""};
      writeFileSync(join(dest, "index.html"), html
        .replace(/{{icon:(\w+)}}/g, (_, key) => icon(key))
        .replace(/{{(\w+)}}/g, (_, key) => values[key]));
    }
  }
}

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
  const hosted = join(out, "labs/wave-hosted");
  if (withDocs) cpSync(new URL("../wave-hosted/", import.meta.url), hosted, {recursive:true});
  mkdirSync(folder, {recursive:true});
  mkdirSync(join(out, "js"), {recursive:true});
  for (const file of ["workbench.css", "workbench.js", ...pages.map(([id]) => id + ".js")])
    cpSync(new URL(file, template), join(folder, file));
  for (const file of ["waves", "crystals", ...Object.keys(waveLabs)])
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
      const native = html.replace(/{{icon:(\w+)}}/g, (_, key) => icon(key))
        .replace(/{{(\w+)}}/g, (_, key) => values[key]);
      if (withDocs && mode === "lab") {
        // Native page remains exactly available at the adjacent route. The
        // presentation adapter mounts the same model and keeps one control DOM.
        writeFileSync(join(dest, "original.html"), native);
        writeFileSync(join(dest, "index.html"), renderHosted(native));
      } else writeFileSync(join(dest, "index.html"), native);
    }
  }
}

function renderHosted(native) {
  const view = `<button id="view" aria-label="View options" title="View">${icon("sliders")}<span>View</span></button>`;
  return native
    .replaceAll('../../labs/waves/workbench.', '../../labs/wave-hosted/workbench.')
    .replace('<body>', '<body data-kit-page="lab">')
    .replace('<strong>EMKit</strong>', '<strong><a data-kit-destination="home" href="../../">EMKit</a></strong>')
    .replaceAll('<a href="../../lab/', '<a data-kit-destination="lab" href="../../lab/')
    .replaceAll('<a href="../../docs/', '<a data-kit-destination="docs" href="../../docs/')
    .replace(/<button id="view"[^>]*>.*?<\/button>/, '')
    .replace('<button id="reset"', view+'\n      <button id="reset"')
    .replace('id="controls"></aside>', 'id="controls"><button id="redock">Dock controls</button></aside>')
    .replace('Model and checks</a></footer>', 'Model and checks</a><a data-kit-destination="showcase" href="../../showcase/">Showcase</a><a data-kit-destination="lab" href="original.html">Original lab</a></footer>')
    .replace('<option value="hidden">Hidden</option></select></label>', '<option value="float">Float controls</option><option value="hidden">Hidden</option></select></label><button id="pop-controls" type="button">Pop out into new window</button><p id="pop-status" role="status"></p>')
    .replace('<h2 id="view-title">View options</h2>', '<h2 id="view-title">View</h2>')
    .replace('<label>Typeface<select id="pref-font"></select></label>', '<label id="debug-typeface" hidden>Typeface<select id="pref-font"></select></label>')
    .replace('<label><input type="checkbox" id="pref-largeText"> Larger text and controls</label>', '<label>Text size<select id="pref-size"><option value="90">90%</option><option value="100">100%</option><option value="120">120%</option><option value="140">140%</option><option value="160">160%</option></select></label><label>Motion<select id="pref-motion"><option value="auto">System</option><option value="reduce">Reduced</option><option value="full">Full</option></select></label>')
    .replace('Share and export', 'Export and share').replace('<span>Share</span>', '<span>Export</span>').replace('Share this experiment','Export and share')
    .replace('<button id="image">', '<button id="settings">Save settings as JSON</button><button id="image">')
    .replace('<div id="status"', '<details id="diagnostics" hidden><summary>Debug</summary><output></output></details><div id="status"')
    .replace('<script type="module" src="../../labs/wave-hosted/workbench.js">', '<script type="module" src="../../shared-ui/v85/site-nav.mjs"></script><script type="module" src="../../labs/wave-hosted/workbench.js">');
}

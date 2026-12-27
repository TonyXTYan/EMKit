// Both sandboxes share a single set of modules across the four direct routes
// and their embeds. Keep URLs relative for project Pages and local servers.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { labs } from "../radio/web/labs.js";
import { waveLabs, writeWaves } from "./waves.mjs";
import { icon } from "../radio/web/icons.js";

const web = fileURLToPath(new URL("../radio/web/", import.meta.url));
const safe = s => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

export function radioCards(root) {
  const cards = Object.entries(labs).map(([name, lab]) => [name + "/", lab]);
  cards.push(["antenna/#pcb", {
    title: "PCB antennas", icon: "pcb", summary: "Explore printed designs and switch between eight beams."
  }]);
  cards.push(["pcb/", {
    title: "PCB antenna sandbox", icon: "layers", summary: "Edit copper and vias, then compare near fields, radiation and S₁₁."
  }]);
  for (const [name, lab] of Object.entries(waveLabs)) cards.push([name + "/", lab]);
  return cards.map(([path, lab]) => `<a class="card radio-card" href="${root}lab/${path}">
    ${icon(lab.icon)}
    <div><h3>${safe(lab.title)}</h3><p>${safe(lab.summary)}</p></div>
  </a>`).join("");
}

export function writeRadio(out, catalogue, withDocs = false) {
  writeWaves(out, [
    ...Object.entries(waveLabs).map(([id, lab]) => [id, lab.title]),
    ...Object.entries(labs).map(([id, lab]) => [id, lab.title]),
    ["pcb", "PCB antenna sandbox"], ...catalogue.map(lab => [lab.name, lab.title])
  ], withDocs);
  const related = [...catalogue, ...Object.entries(waveLabs).map(([name, lab]) =>
    ({name, title:lab.title, purpose:lab.summary, icon:lab.icon}))];
  const assets = join(out, "radio");
  cpSync(web, assets, { recursive: true });
  const template = readFileSync(join(web, "index.html"), "utf8");
  // Keep the pinned font credits intact in source and scope their return
  // link to the deployed project.
  const credits = join(assets, "ui/fonts/licenses.html");
  writeFileSync(credits, readFileSync(credits, "utf8").replace('href="/"', 'href="../../../"'));

  function entry(base, name, embed = false) {
    const dir = join(out, base);
    const root = base === "radio" ? "../" : "../../";
    const other = embed ? "" : related.map(lab =>
      `<a href="${root}lab/${lab.name}/">${icon(lab.icon ?? (lab.name === "nmr" ? "pulse" : "wave"))}
        <div><h3>${safe(lab.title)}</h3><p>${safe(lab.purpose)}</p></div></a>`).join("");
    const docs = withDocs && !embed ? `<a href="${root}docs/">${icon("book")}<div><h3>Documentation</h3><p>Lab guides, models and verification.</p></div></a>` : "";
    const html = template
      .replaceAll('href="./board/"', `href="${root}lab/pcb/"`)
      .replaceAll('href="./', `href="${root}radio/`)
      .replaceAll('src="./', `src="${root}radio/`)
      .replace('<html ', `<html data-start="${name}" ${embed ? 'data-embedded="true" ' : ""}`)
      .replace("<title>EMKit Labs · Antenna</title>", `<title>${safe(labs[name].title)} · EMKit</title>`)
      .replace("<!-- Other EMKit labs -->", () => other + docs);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "index.html"), html);
  }
  // The full-wave solver uses its own worker and a different set of fields.
  // The same source entry also works on a static server at radio/board/.
  const board = readFileSync(join(web, "board/index.html"), "utf8");
  // The copied board entry and the canonical PCB routes are all two
  // levels deep. Expose the same static destinations to link checkers.
  const boardRoute = /href="\.\.\/#(\w+)"/g;
  const direct = (_, id) => id === "pcb" ? 'href="../../lab/antenna/#pcb"' : `href="../../lab/${id}/"`;
  if (withDocs) writeFileSync(join(assets, "board/index.html"), board.replace(boardRoute, direct));
  for (const kind of ["lab", "embed"]) {
    const dir = join(out, kind, "pcb");
    const neighbours = related.map(l => `<a href="../../lab/${l.name}/">${safe(l.title)}</a>`).join("");
    const html = board
      .replace(/href="\.\.\/(?!#)/g, 'href="../../radio/')
      .replace(boardRoute, direct)
      .replace('href="board.css"', 'href="../../radio/board/board.css"')
      .replace('src="app.js"', 'src="../../radio/board/app.js"')
      .replace("<!-- Other labs -->", neighbours +
        (withDocs && kind === "lab" ? '<a href="../../docs/">Documentation</a>' : ""))
      .replace("<html ", kind === "embed" ? '<html data-embedded="true" ' : "<html ");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "index.html"), html);
  }
  entry("radio", "antenna");
  for (const name of Object.keys(labs)) {
    entry("lab/" + name, name);
    entry("embed/" + name, name, true);
  }
}

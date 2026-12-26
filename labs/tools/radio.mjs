// Both sandboxes share a single set of modules across the four direct routes
// and their embeds. Keep URLs relative for project Pages and local servers.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { labs } from "../radio/web/labs.js";
import { icon } from "../radio/web/icons.js";

const web = fileURLToPath(new URL("../radio/web/", import.meta.url));
const safe = s => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

export function radioCards(root) {
  const cards = Object.entries(labs).map(([name, lab]) => [name + "/", lab]);
  cards.push(["antenna/#pcb", {
    title: "PCB antennas", icon: "pcb", summary: "Explore printed designs and switch between eight beams."
  }]);
  return cards.map(([path, lab]) => `<a class="card radio-card" href="${root}lab/${path}">
    ${icon(lab.icon)}
    <div><h3>${safe(lab.title)}</h3><p>${safe(lab.summary)}</p></div>
  </a>`).join("");
}

export function writeRadio(out, catalogue) {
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
    const other = embed ? "" : catalogue.map(lab =>
      `<a href="${root}lab/${lab.name}/">${icon(lab.name === "nmr" ? "pulse" : "wave")}
        <div><h3>${safe(lab.title)}</h3><p>${safe(lab.purpose)}</p></div></a>`).join("");
    const html = template
      .replaceAll('href="./', `href="${root}radio/`)
      .replaceAll('src="./', `src="${root}radio/`)
      .replace('<html ', `<html data-start="${name}" ${embed ? 'data-embedded="true" ' : ""}`)
      .replace("<title>EMKit Labs · Antenna</title>", `<title>${safe(labs[name].title)} · EMKit</title>`)
      .replace("<!-- Other EMKit labs -->", () => other);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "index.html"), html);
  }
  entry("radio", "antenna");
  for (const name of Object.keys(labs)) {
    entry("lab/" + name, name);
    entry("embed/" + name, name, true);
  }
}

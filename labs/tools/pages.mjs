// From the repository root, node labs/tools/pages.mjs builds the offline lab,
// a catalogue, direct links to each lab and embeds for a static web server.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { asked, sheet } from "./look.mjs";
import { radioCards, writeRadio } from "./radio.mjs";
import { bundle } from "./bundle.mjs";
import { demos, manifest, still } from "../index.js";

const labs = fileURLToPath(new URL("..", import.meta.url));
const { values, positionals } = parseArgs({
  options: { docs: { type: "boolean", default: false } },
  allowPositionals: true,
});
if (positionals.length > 1) throw new Error("Usage: node labs/tools/pages.mjs [OUT] [--docs]");
const out = resolve(positionals[0] ?? join(labs, "../dist"));
const withDocs = values.docs;
const file = name => readFileSync(join(labs, name), "utf8");
const catalogue = manifest(demos);
const css = sheet(join(labs, "style.css")) + file("nmr.css") + file("detective.css") + file("workbench.css");
const script = bundle("labs/page.js").replace(/<\/script/gi, "<\\/script");
const licence = file("../LICENSE");
const safe = s => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
const [detective, echo] = demos;

function write(dir, lab, body, embed = "") {
  const hosted = withDocs && !embed && dir.startsWith("lab/");
  const nav = hosted ? `<nav class="em-lab-nav" aria-label="Kit navigation"><a data-kit-destination="home" href="../../">EMKit</a><a data-kit-destination="showcase" href="../../showcase/">Simulations</a><a data-kit-destination="docs" href="../../docs/${lab.name === "nmr" ? "labs.html" : "nmr.html"}">Documentation</a><a href="../../original.html#${lab.name}">Portable interface</a></nav>` : "";
  mkdirSync(join(out, dir), { recursive: true });
  writeFileSync(join(out, dir, "index.html"), `<!doctype html>
<!-- EMKit with the lab interface from QMKit. Both under the following licence.
${licence}-->
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safe(lab.title)} · EMKit</title>
<link rel="icon" href="data:,">
${embed ? asked : ""}
<style>${css}</style>
${hosted ? '<link rel="stylesheet" href="../../shared-ui/v85/typography.css">' : ""}
</head>
<body class="${embed}" data-lab="${lab.name}"${hosted ? ' data-hosted-lab="true"' : ""}>
${nav}${body}
<noscript>This lab needs JavaScript enabled.</noscript>
<script>${script}</script>
</body>
</html>\n`);
}

function guide(lab, intro) {
  return `<dialog id="${lab.name}-notes" aria-labelledby="${lab.name}-title" class="guide">
  <form method="dialog"><h2 id="${lab.name}-title">${safe(lab.title)}</h2><button>Close</button></form>
  <p>${safe(intro)}</p>
  ${lab.notes.map(([title, text]) => `<h3>${safe(title)}</h3><p>${safe(text)}</p>`).join("\n  ")}
</dialog>`;
}

const game = file("detective.html");
// The same local declarations supply the offline chooser and the machine-readable catalogue.
function card(lab) {
  const svg = still(lab.name, { width: 380, height: 195, theme: "dark", seed: 7 });
  return `<a id="${lab.name}-tab" class="card" href="#${lab.name}">
    <div class="picture" aria-hidden="true">${svg}</div>
    <h3 id="${lab.name}">${safe(lab.title)}</h3><p>${safe(lab.purpose)}</p>
    <p class="model">${safe(lab.area)} · ${safe(lab.level)}</p>
  </a>`;
}
// These routes load their own workbench. Keep them inert until we know the
// visitor is using the hosted catalogue rather than the portable NMR file.
const body = root => `
${file("workbench.html")}
<dialog id="catalogue" class="tool" aria-labelledby="catalogue-title">
  <form method="dialog"><h2 id="catalogue-title">All labs</h2><button>Close</button></form>
  <nav aria-label="EMKit labs">${catalogue.map(card).join("")}</nav>
  <template id="radio-links">${radioCards(root)}${withDocs ? `<a class="card radio-card" href="${root}docs/"><div><h3>Documentation</h3><p>Lab guides, models and verification.</p></div></a>` : ""}</template>
</dialog>
<button id="restore" hidden>Show panel</button>
<div id="nmr-page" hidden>${game}</div>
<div id="spin-echo-page" hidden>
  <main id="echo-demo" class="demo split" tabindex="-1">
    <div class="stage desk" id="echo-stage"></div>
    <aside class="beside" id="side" aria-label="Experiment controls"></aside>
  </main>
  <button id="challenge" aria-pressed="false">Challenges</button>
  <div id="task" hidden>
    <h3 id="round"></h3>
    <p id="aim"></p><p>Use Simulation for frequency and relaxation.</p>
    <p id="feedback" role="status"></p>
    <div class="buttons inline"><button id="check">Check</button><button id="leave">Leave</button></div>
  </div>
</div>
<footer class="related">Related lab <a id="related"></a></footer>
${guide(detective, "Identify the contents of five tubes. Select a signal or use the arrows below the spectrum to inspect it. Pick structures with a click or the A–D keys. You can inspect the proton assignments after each answer.")}
${guide(echo, "In free decay, try firing the 180° pulse yourself between 25 and 175 ms. In spin echo, use Go to echo to see the moment the packets meet. Drag the sphere to turn it or the trace to set the time. Press Space on the picture to play or pause.")}`;
write("", detective, body(""));
writeFileSync(join(out, "labs.json"), JSON.stringify(catalogue, null, 2) + "\n");
for (const lab of demos) write("lab/" + lab.name, lab, body("../../"));
write("embed/nmr", detective, game, "embedded-game");
write("embed/spin-echo", echo, `
<main id="demo">
  <div id="stage" class="stage"></div>
  <div id="more" class="more"></div>
</main>
<footer id="link"><a href="../../lab/spin-echo/" target="_blank" rel="noopener">EMKit · Spin echo</a></footer>`, "embed");
writeRadio(out, catalogue, withDocs);
if (withDocs) {
  const {writeDocs} = await import("./docs.mjs");
  const {writeHosted} = await import("./hosted.mjs");
  writeHosted(out);
  writeDocs(out);
}

// From the repository root, node labs/tools/pages.mjs builds the offline lab,
// direct links to each tab and two embeds for a static web server.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";
import { asked, dressed, button, sheet } from "./look.mjs";
import { bundle } from "./bundle.mjs";
import { demos } from "../index.js";

const labs = fileURLToPath(new URL("..", import.meta.url));
const out = resolve(process.argv[2] ?? join(labs, "../dist"));
const file = name => readFileSync(join(labs, name), "utf8");
const css = sheet(join(labs, "style.css")) + file("nmr.css") + file("detective.css");
const script = bundle("labs/page.js").replace(/<\/script/gi, "<\\/script");
const licence = file("../LICENSE");
const safe = s => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
const [detective, echo] = demos;

function write(dir, lab, body, embed = "") {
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
${embed ? asked : dressed}
<style>${css}</style>
</head>
<body class="${embed}" data-lab="${lab.name}">
${body}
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
const body = `
<header class="head">
  <nav class="tabs" aria-label="Labs">
    <span class="all">EMKit</span>
    ${demos.map(d => `<a id="${d.name}-tab" href="#${d.name}">${safe(d.tab)}</a>`).join("\n    ")}
  </nav>
  <button id="challenge" aria-pressed="false" hidden>Challenges</button>
  <button id="guide">Guide</button>
  ${button}
</header>
<div id="nmr-page" hidden>${game}</div>
<div id="spin-echo-page" hidden>
  <main id="echo-demo" class="demo split" tabindex="-1">
    <div class="stage desk" id="echo-stage"></div>
    <aside class="beside" id="side" aria-label="Experiment controls"></aside>
  </main>
  <div id="task" hidden>
    <h3 id="round"></h3>
    <p id="aim"></p>
    <p id="feedback" role="status"></p>
    <div class="buttons inline"><button id="check">Check</button><button id="leave">Leave</button></div>
  </div>
</div>
${guide(detective, "Identify the contents of five tubes. Select a signal or use the arrows below the spectrum to inspect it. Pick structures with a click or the A–D keys. A fully correct answer earns 100 points, or 75 with a hint. You can inspect the proton assignments after each answer.")}
${guide(echo, "In free decay, try firing the 180° pulse yourself between 25 and 175 ms. In spin echo, use Go to echo to see the moment the packets meet. Drag the sphere to turn it or the trace to set the time. Press Space on the picture to play or pause.")}`;
write("", detective, body);
for (const lab of demos) write("lab/" + lab.name, lab, body);
write("embed/nmr", detective, game, "embedded-game");
write("embed/spin-echo", echo, `
<main id="demo">
  <div id="stage" class="stage"></div>
  <div id="more" class="more"></div>
</main>
<footer id="link"><a href="../../lab/spin-echo/" target="_blank" rel="noopener">EMKit · Spin echo</a></footer>`, "embed");

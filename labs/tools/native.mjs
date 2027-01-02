// Writes the pages of the labs that are declared with kit/define.js and have no page of their own making: lab/NAME/, lab/NAME/explained/ and embed/NAME/.
// Every part of them but the lab is one that all kits share, from pages/. The scripts are the files of the repository, copied to labs/ and js/ as they are.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";
import { demos } from "../guided/index.js";
import { defaults } from "../kit/define.js";
import { asked, sheet } from "./look.mjs";
import { version } from "./pages/dates.mjs";
import { explained, explainedBar } from "./pages/explained.mjs";
import { bar, barScript, cited, css as shared, dress, dressed, FAILED, failed, foot, look, readMore, related } from "./pages/parts.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const safe = (text) => String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
export const native = Object.fromEntries(demos.map((demo) => [demo.name, { title: demo.title, summary: demo.line, icon: "wave" }]));

/** What a script loads beside other scripts, by its own path in the repository. */
const loads = (file) => [...readFileSync(join(root, file), "utf8").matchAll(/new URL\("(\.\.?\/[^"]+\.wasm)", import\.meta\.url\)/g)].map(([, it]) => posix.join(posix.dirname(file), it));
/** Every script that one needs, by its own path in the repository. */
export function needs(entry, found = new Set()) {
  if (found.has(entry)) return found;
  found.add(entry);
  for (const [, next] of readFileSync(join(root, entry), "utf8").matchAll(/^(?:import|export)\b[^"';(]*["'](\.\.?\/[^"']+\.js)["']/gm)) needs(posix.join(posix.dirname(entry), next), found);
  return found;
}
const ahead = (...entries) => [...new Set(entries.flatMap((it) => [...needs(it)]))].map((it) => `<link rel="modulepreload" href="../../${it}">`).join("\n");

const head = (demo, title, up, description = demo.line) => `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safe(title)} · EMKit</title>
<meta name="description" content="${safe(description)}">
<link rel="icon" href="${up}radio/signal.svg">`;
const styles = (up) => `<link rel="stylesheet" href="${up}radio/ui/fonts.css">
<link rel="stylesheet" href="${up}labs/guided/page.css">`;

/** `docs` is whether the site has its documentation and a front page, `reading` and `card` are those of front.mjs then. */
export function writeNative(out, { docs = false, reading, card } = {}) {
  const put = (file, text) => {
    mkdirSync(dirname(join(out, file)), { recursive: true });
    writeFileSync(join(out, file), text);
  };
  const LINKS = (up) => [[docs ? `${up}docs/` : "https://github.com/TonyXTYan/EMKit/tree/main/docs", "Documentation"], ["https://github.com/TonyXTYan/EMKit", "Code"]];
  const entries = ["labs/guided/main.js", "labs/guided/embed.js", ...demos.map(({ name }) => `labs/guided/${name}.js`)];
  for (const file of new Set(entries.flatMap((it) => [...needs(it)]))) {
    mkdirSync(dirname(join(out, file)), { recursive: true });
    cpSync(join(root, file), join(out, file));
    for (const it of loads(file)) cpSync(join(root, it), join(out, it));
  }
  put("labs/guided/page.css", `${sheet(join(root, "labs/style.css")).replace('"STIX Two Text Regular",', '"STIX Two Text Regular", "STIX Two Text Variable",')}\n${shared()}\n${readFileSync(join(root, "labs/guided/style.css"), "utf8")}`);
  for (const demo of demos) {
    const { name, title } = demo, script = `labs/guided/${name}.js`;
    const read = (up) => ({ ...(docs ? reading(name, up) : { docs: { to: `https://github.com/TonyXTYan/EMKit/blob/main/docs/guided-waves.md#${name}`, words: title } }), cite: docs ? cited("EMKit", title, version(root)) : "" });
    put(`lab/${name}/index.html`, `<!doctype html>
<html lang="en-GB" ${dress("EMKit")}>
<head>
${head(demo, title, "../../")}
${dressed()}
${styles("../../")}
${ahead("labs/guided/main.js", script)}
</head>
<body data-demo="${name}">
<a class="skip" href="#demo">Skip to the lab</a>
${bar({ kit: "EMKit", home: "../../", read: { ...read("../../"), explained: true }, look })}
<main id="demo" tabindex="-1">
<section class="demo"></section>
${failed(title)}
${readMore({ ...read("../../"), explained: true })}
</main>
${docs ? related({ kit: "EMKit", name, card: card("../../") }) : ""}
${foot({ kit: "EMKit", links: LINKS("../../") })}
<noscript><p class="top">${safe(title)}: ${safe(demo.line)} It is worked out in your browser, so it needs JavaScript.</p></noscript>
${barScript()}
<script type="module" src="../../labs/guided/main.js" ${FAILED}></script>
</body>
</html>
`);
    put(`lab/${name}/explained/index.html`, `<!doctype html>
<html lang="en-GB" ${dress("EMKit")}>
<head>
${head(demo, `${title}, explained`, "../../../", `What ${title} shows, how it is worked out, and what it leaves out.`)}
${dressed()}
${styles("../../../")}
</head>
<body>
<a class="skip" href="#explained">Skip to the words</a>
${explainedBar({ title, read: read("../../../"), look })}
${explained({ demo: { ...demo, params: Object.fromEntries(Object.entries(demo.params).filter(([, { kind }]) => kind !== "text")) }, start: defaults(demo), line: safe(demo.line), html: safe, read: read("../../../") })}
${foot({ kit: "EMKit", links: LINKS("../../../") })}
</body>
</html>
`);
    put(`embed/${name}/index.html`, `<!doctype html>
<html lang="en-GB">
<head>
${head(demo, title, "../../")}
<meta name="robots" content="noindex">
${styles("../../")}
${asked}
${ahead("labs/guided/embed.js", script)}
</head>
<body class="embed" data-demo="${name}">
${failed(title)}
<main></main>
<footer><a href="../../lab/${name}/" target="_blank" rel="noopener">${safe(title)}, in EMKit</a></footer>
<noscript><p>${safe(title)}: ${safe(demo.line)} It is worked out in your browser, so it needs JavaScript.</p></noscript>
<script type="module" src="../../labs/guided/embed.js" ${FAILED}></script>
</body>
</html>
`);
  }
}

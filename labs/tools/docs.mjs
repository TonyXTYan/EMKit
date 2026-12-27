import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { waveLabs } from "./waves.mjs";
import { icon } from "../radio/web/icons.js";

const root = fileURLToPath(new URL("../../", import.meta.url));
const repo = "https://github.com/TonyXTYan/EMKit";
const groups = [
  ["Radio labs", { radio: "Antennas and radar", pcb: "PCB workbench", "pcb-import": "Import KiCad and Gerber",
    "board-stack": "Copper layers and vias", "board-port": "Port and frequency sweep" }],
  ["Wave experiments", { waves: "Complex waves and checks", slab: "Negative-index slab",
    metasurface: "Programmable metasurface", poling: "Crystal poling" }],
  ["Fields and optics", { maxwell: "Maxwell stress", polarisation: "Polarisation", crystals: "Nonlinear crystals" }],
  ["Magnetic resonance", { labs: "NMR detective", nmr: "Spin echo", samples: "Sample identification", spectrum: "Proton spectra" }],
  ["Verification", { "physics-checks": "Physics proofs", "board-checks": "Field solver", "board-far-checks": "Near to far field",
    "radio-verification": "Radio reference checks", "shared-evidence": "NMR evidence" }],
  ["Implementation", { wasm: "Rust and Wasm SIMD", webgpu: "WebGPU", provenance: "Sources and licences" }]
];
const pages = Object.assign({}, ...groups.map(([, entries]) => entries));
const sources = new Map(Object.keys(pages).map(id => [
  id === "radio" ? "labs/radio/README.md" : "docs/" + id + ".md", id + ".html"
]));
const experiments = {
  ...Object.fromEntries(Object.entries(waveLabs).map(([id, lab]) => [id, [lab.title, id + "/"]])),
  pcb: ["Four patches", "pcb/?view=work&design=patch"],
  "board-port": ["Port sweep", "pcb/?view=work&design=patch&record=2304"],
  "board-far-checks": ["Radiation pattern", "pcb/?view=far&design=patch&cycles=40"],
  radio: ["Antenna sandbox", "antenna/"],
  labs: ["NMR detective", "nmr/?seed=42"],
  nmr: ["Spin echo", "spin-echo/?tau=120&time=240&play=off"]
};
const escape = text => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");

function href(source, url) {
  if (url.startsWith("https://tonyxtyan.github.io/EMKit/")) return "../" + url.slice("https://tonyxtyan.github.io/EMKit/".length);
  if (/^(https?:|mailto:|#)/.test(url)) return url;
  const [path, fragment] = url.split("#");
  const file = posix.join(posix.dirname(source), path);
  if (!existsSync(join(root, file))) throw Error("Missing link in " + source + " to " + url);
  return (sources.get(file) ?? repo + "/blob/main/" + file) + (fragment ? "#" + fragment : "");
}

function render(source) {
  // Pandoc handles GFM tables, fenced examples and native, offline MathML.
  return execFileSync("pandoc", ["--from=gfm+tex_math_dollars-raw_html", "--to=html5",
    "--mathml", "--wrap=none", "--no-highlight", source], {cwd: root, encoding: "utf8"})
    .replace(/href="([^"]+)"/g, (_, url) => 'href="' + href(source, url) + '"')
    .replace(/<table[ >]/g, match => '<div class="scroll">' + match).replaceAll("</table>", "</table></div>");
}

function navigation(active) {
  return groups.map(([name, entries]) => `<section><h2>${name}</h2>
    ${Object.entries(entries).map(([id, title]) => `<a href="${id}.html"${id === active ? ' aria-current="page"' : ""}>${title}</a>`).join("")}
  </section>`).join("");
}

function layout(id, content) {
  const title = id ? pages[id] + " · EMKit docs" : "EMKit documentation";
  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<link rel="icon" href="../radio/signal.svg">
<link rel="stylesheet" href="docs.css">
<script src="docs.js" defer></script>
</head>
<body>
<header><div><a class="brand" href="../">${icon("wave")} EMKit</a>
<a class="home" href="./">Documentation</a>
<nav aria-label="Project"><a href="../">Labs</a><a href="${repo}">GitHub ↗</a></nav></div></header>
<div class="shell">
<aside><details id="topics" open><summary>Browse guides ${icon("chevron")}</summary>
<nav aria-label="Documentation"><a href="./"${id ? "" : ' aria-current="page"'}>Overview</a>
${navigation(id)}</nav></details></aside>
<main>${content}</main>
</div></body></html>\n`;
}

function overview() {
  const paths = [
    ["pcb", "PCB antennas", "Draw copper, move the feed and compare the radiation pattern with the impedance sweep.", "pcb.html#live-workbench", "pcb/?view=work&design=patch"],
    ["antenna", "Antenna arrays", "Steer a beam by changing the phase and spacing of individual elements.", "radio.html#experiment", "antenna/"],
    ["radar", "Radar targets", "Rotate a 3D target or sketch an outline and examine its echoes from different angles.", "radio.html#models", "solid/"],
    ...Object.entries(waveLabs).map(([id, lab]) => [lab.icon, lab.title, lab.summary, id + ".html", id + "/"]),
    ["pulse", "Magnetic resonance", "Identify unknown molecules from proton spectra and investigate the spin echo.", "labs.html", "nmr/?seed=42"]
  ];
  return `<div class="hero"><h1>EMKit documentation</h1>
    <p>Choose an experiment, explore the equations behind it and check how closely the simulation follows the model.</p></div>
    <h2>Start with a lab</h2><div class="cards">
    ${paths.map(([symbol, title, intro, guide, route]) => `<section>
      <h3>${icon(symbol)}${title}</h3><p>${intro}</p>
      <div><a href="${guide}">Read guide →</a><a href="../lab/${route}">Open lab ↗</a></div>
    </section>`).join("")}</div>
    <h2>Explore the physics</h2>
    <p>Follow a beam through a <a href="polarisation.html">polariser</a> or a
    <a href="crystals.html">nonlinear crystal</a>. Compute energy and momentum
    from a field with the <a href="maxwell.html">Maxwell stress tensor</a>.</p>
    <h2>Check a result</h2>
    <p>Check <a href="waves.html">wave calculations and Lean proofs</a> across the three wave experiments.
    Compare a <a href="board-far-checks.html">dipole pattern</a> with its analytical solution,
    inspect the <a href="board-port.html">port assumptions</a> or reproduce the
    <a href="radio-verification.html">radio reference calculations</a>.</p>
    <footer><a href="labs.html#use-in-a-class-or-on-another-page">Share and embed labs →</a>
    <a href="provenance.html">Sources and licences</a></footer>`;
}

function article(id, source) {
  const html = render(source);
  const headings = [...html.matchAll(/<h2 id="([^"]+)">(.+?)<\/h2>/g)];
  const toc = headings.length < 2 ? "" : `<details class="toc"><summary>On this page</summary>
    ${headings.map(([, anchor, title]) => `<a href="#${anchor}">${title.replace(/<[^>]+>/g, "")}</a>`).join("")}</details>`;
  let demo = "";
  if (experiments[id]) {
    const [name, path] = experiments[id];
    const route = escape(path);
    demo = `<div class="experiment"><a href="../lab/${route}">Open ${name} ↗</a>
      <details class="demo"><summary>Try here</summary><template>
      <iframe title="${name}" src="../embed/${route}"></iframe></template></details></div>`;
  }
  return `<article>${html.replace("</h1>", "</h1>" + demo + toc)}</article>
    <footer><a href="./">← All guides</a><a href="${repo}/blob/main/${source}">View source ↗</a></footer>`;
}

export function writeDocs(out) {
  const dest = join(out, "docs");
  mkdirSync(dest, { recursive: true });
  for (const file of ["docs.css", "docs.js"]) copyFileSync(join(root, "labs", file), join(dest, file));
  writeFileSync(join(dest, "index.html"), layout("", overview()));
  for (const [source, file] of sources) {
    const id = file.slice(0, -5);
    writeFileSync(join(dest, file), layout(id, article(id, source)));
  }
}

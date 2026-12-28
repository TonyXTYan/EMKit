import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { waveLabs } from "./waves.mjs";
import { icon } from "../radio/web/icons.js";

const root = fileURLToPath(new URL("../../", import.meta.url));
const repo = "https://github.com/TonyXTYan/EMKit";
// Ordered public guides. The same entries drive the native navigation,
// source index and local route rewriting. Prefix solver routes to leave
// existing and planned lab chapters (e.g. poling.html) independent.
const revision = /^[0-9a-f]{40}$/.test(process.env.GITHUB_SHA ?? "") ? process.env.GITHUB_SHA : null;
const blob = repo + "/blob/" + (revision ?? "main") + "/";
function solvers(title, entries) {
  return [title, Object.fromEntries(Object.entries(entries).map(([id, label]) => ["solver-" + id, label]))];
}
const groups = [
  ["Start here", { conventions: "Models and units", "worked-examples": "Worked examples" }],
  ["Radio labs", { radio: "Antennas and radar", pcb: "PCB workbench", "pcb-import": "Import KiCad and Gerber",
    "board-stack": "Copper layers and vias", "board-port": "Port and frequency sweep" }],
  ["Wave experiments", { waves: "Complex waves and checks", slab: "Negative-index slab",
    metasurface: "Programmable metasurface", poling: "Crystal poling" }],
  ["Fields and optics", { maxwell: "Maxwell stress", polarisation: "Polarisation", crystals: "Nonlinear crystals" }],
  ["Magnetic resonance", { labs: "NMR detective", nmr: "Spin echo", samples: "Sample identification", spectrum: "Proton spectra" }],
  ["API reference", { "field-api": "Field and wave calculations" }],
  solvers("Three-dimensional fields", {
    volume: "Yee grid and materials", geometry: "Solids, STL and PCB", unitCells: "Periodic cells",
    ports: "Scattering and retrieval", nearFar: "Radiation from a surface", inverse: "Inverse design"
  }),
  solvers("Field solvers", {
    magnetostatics: "Magnetic fields", materials: "Dispersion", multilayer: "Layer stacks",
    fdtd: "Time-domain solver", relativity: "Moving observers", modes: "Eigenmodes"
  }),
  solvers("Nonlinear models", {
    nonlinear: "Compare models", threeWave: "Three-wave mixing", poling: "Poled pulses",
    kerr: "Kerr mixing", nlse: "Fibre propagation", nonlinearMaxwell: "Nonlinear Maxwell",
    resonator: "Kerr resonators", hysteresis: "Magnetic hysteresis"
  }),
  solvers("Metamaterials", {
    metamaterials: "Compare models", effective: "Effective media", tensors: "Anisotropic media",
    sheets: "Vector sheets", photonic: "Photonic bands", rcwa: "Diffraction orders",
    transformation: "Transformation optics", modulation: "Time modulation"
  }),
  ["Verification", { "physics-checks": "Physics proofs", "board-checks": "Field solver", "board-far-checks": "Near to far field",
    "radio-verification": "Radio reference checks", "shared-evidence": "NMR evidence" }],
  solvers("Solver performance", { kernels: "Rust and Wasm batches", volumeKernels: "3D SIMD and WebGPU" }),
  ["Implementation", { wasm: "Rust and Wasm SIMD", webgpu: "WebGPU", provenance: "Sources and licences" }]
];
const pages = Object.assign({}, ...groups.map(([, entries]) => entries));
function sourcePath(id) {
  if (id === "radio") return "labs/radio/README.md";
  if (id === "field-api") return "js/README.md";
  if (id.startsWith("solver-")) return "js/docs/" + id.slice(7) + ".md";
  return "docs/" + id + ".md";
}
const sources = new Map(Object.keys(pages).map(id => [sourcePath(id), id + ".html"]));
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
  const prefix = statSync(join(root, file)).isDirectory() ? repo + "/tree/" + (revision ?? "main") + "/" : blob;
  return (sources.get(file) ?? prefix + file) + (fragment ? "#" + fragment : "");
}

function render(source) {
  // Pandoc handles GFM tables, fenced examples and native, offline MathML.
  return execFileSync("pandoc", ["--from=gfm+tex_math_dollars-raw_html", "--to=html5",
    "--mathml", "--fail-if-warnings", "--wrap=none", "--no-highlight", source], {cwd: root, encoding: "utf8"})
    .replace(/href="([^"]+)"/g, (_, url) => 'href="' + href(source, url) + '"')
    .replace(/<table[ >]/g, match => '<div class="scroll">' + match).replaceAll("</table>", "</table></div>");
}

function navigation(active) {
  return groups.map(([name, entries]) => `<section><h2>${name}</h2>
    ${Object.entries(entries).map(([id, title]) => `<a href="${id}.html"${id === active ? ' aria-current="page"' : ""}>${title}</a>`).join("")}
  </section>`).join("");
}

function reader(){
  const field=(name,label,choices)=>`<fieldset><legend>${label}</legend>${choices.map(([value,title])=>`<label><input type="radio" name="${name}" value="${value}"> ${title}</label>`).join('')}</fieldset>`;
  return `<details class="kit-view" data-kit-view><summary>View</summary><div class="kit-view-body">${field("layout","Theme",[["native","Modern"],["plain","Academic"]])}${field("theme","Appearance",[["system","System"],["light","Light"],["dark","Dark"],["contrast","High contrast"]])}${field("size","Text size",[90,100,120,140,160].map(n=>[String(n),n+"%"]))}${field("motion","Motion",[["system","System"],["reduce","Reduce"],["full","Full"]])}<button type="button" data-kit-view-done>Done</button></div></details>`;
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
<script src="guide-search.js" defer></script><script src="guide-index.js" defer></script>
<link rel="stylesheet" href="../shared-ui/v85/typography.css"><link rel="stylesheet" href="../shared-ui/v85/site-nav.css"><link rel="stylesheet" href="review.css">
<link rel="alternate" type="application/json" href="agent-index.json" title="EMKit agent index">
<script type="module" src="../shared-ui/v85/site-nav.mjs"></script>
</head>
<body data-kit-page="docs" class="em-docs">
<header><div><a class="brand" data-kit-destination="home" href="../">${icon("wave")} EMKit</a>
<a class="home" data-kit-destination="docs" href="./">Documentation</a>
<nav aria-label="Project"><a data-kit-destination="home" href="../">Labs</a><a href="${repo}">GitHub ↗</a></nav>${reader()}</div></header>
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
    <p><a href="conventions.html">Choose a model and check units</a> ·
    <a href="worked-examples.html">Run a worked example</a> ·
    <a href="field-api.html">Browse the solver API</a></p>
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
    <footer><a href="./">← All guides</a><a href="sources.json">Source index</a><a href="${blob}${source}">View source ↗</a></footer>`;
}

export function writeDocs(out) {
  const dest = join(out, "docs");
  mkdirSync(dest, { recursive: true });
  for (const file of ["docs.css", "docs.js"]) copyFileSync(join(root, "labs", file), join(dest, file));
  copyFileSync(join(root,"labs/site/docs-review.css"),join(dest,"review.css"));
  copyFileSync(join(root,"labs/site/guide-search.js"),join(dest,"guide-search.js"));
  copyFileSync(join(root,"labs/site/doc-math-overflow.mjs"),join(out,"doc-math-overflow.mjs"));
  writeFileSync(join(dest, "index.html"), layout("", overview()));
  const guides = [], search = [];
  for (const [group, entries] of groups) for (const [id, title] of Object.entries(entries)) {
    const source = sourcePath(id), route = sources.get(source);
    const body = article(id, source);
    writeFileSync(join(dest, route), layout(id, body));
    const sha256 = createHash("sha256").update(readFileSync(join(root, source))).digest("hex");
    const headings = [...body.matchAll(/<h([1-6]) id="([^"]+)"/g)]
      .map(([, level, anchor]) => ({ level: Number(level), anchor }));
    const sections=[...body.matchAll(/<h[2-6] id="([^"]+)">(.*?)<\/h[2-6]>/g)].map(([,id,text])=>[id,text.replace(/<[^>]*>/g,'')]);
    search.push({group,title,route,sections});
    guides.push({ group, title, source, route, sha256, headings,
      lab: experiments[id] ? "../lab/" + experiments[id][1] : null });
  }
  const manifest=JSON.stringify({repo,revision,guides},null,2)+"\n";
  writeFileSync(join(dest, "sources.json"),manifest);
  // On Pages the CI env records the exact source revision; an offline build
  // keeps an honest null revision rather than advertising an uncommitted SHA.
  const agent={kit:"EMKit",revision,routes_relative_to:"docs/",source_manifest:"sources.json",source_manifest_sha256:createHash("sha256").update(manifest).digest("hex"),pages:guides.map(g=>({human_route:g.route,html_sha256:createHash("sha256").update(readFileSync(join(dest,g.route))).digest("hex"),source_path:g.source,source_sha256:g.sha256,source_url:blob+g.source}))};
  writeFileSync(join(dest,"agent-index.json"),JSON.stringify(agent,null,2)+"\n");
  writeFileSync(join(dest,"guide-index.js"),"installGuideSearch(document.getElementById('topics'), "+JSON.stringify(search).replaceAll("<","\\u003c")+");\n");
}

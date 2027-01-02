import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { waveLabs } from "./waves.mjs";
import { docPage, docsCss, docsScript } from "./pages/docs.mjs";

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
  ["Guided waves", { "guided-waves": "Waveguides and fibres" }],
  ["Fields and optics", { fields: "Electrostatics and induction", "optical-bench": "Optical bench", maxwell: "Maxwell stress", polarisation: "Polarisation", crystals: "Nonlinear crystals" }],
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
  "guided-waves": ["Microwave waveguide", "waveguide/"],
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
    .replace(/<table[ >]/g, match => '<div class="table">' + match).replaceAll("</table>", "</table></div>");
}

const menu = [["Overview", [["", "All guides"]]], ...groups.map(([name, entries]) => [name, Object.entries(entries).map(([id, title]) => [id + ".html", title])])];

function layout(id, body, source = "") {
  return docPage({ kit: "EMKit", title: id ? pages[id] : "EMKit documentation", here: id ? id + ".html" : "", menu, body, source, code: repo,
    links: [["", "Documentation"], [repo, "Code"]], head: '<link rel="icon" href="../radio/signal.svg">\n',
    fonts: '<link rel="stylesheet" href="../radio/ui/fonts.css">' }); // the kit has the typeface itself, so that nothing comes from another site
}

function overview() {
  const paths = [
    ["PCB antennas", "Draw copper, move the feed and compare the radiation pattern with the impedance sweep.", "pcb.html#live-workbench", "pcb/?view=work&design=patch"],
    ["Antenna arrays", "Steer a beam by changing the phase and spacing of individual elements.", "radio.html#experiment", "antenna/"],
    ["Radar targets", "Rotate a 3D target or sketch an outline and examine its echoes from different angles.", "radio.html#models", "solid/"],
    ...Object.entries(waveLabs).map(([id, lab]) => [lab.title, lab.summary, id + ".html", id + "/"]),
    ["Guided waves", "Send microwaves down a metal pipe and find the frequency below which nothing gets through.", "guided-waves.html", "waveguide/"],
    ["Magnetic resonance", "Identify unknown molecules from proton spectra and investigate the spin echo.", "labs.html", "nmr/?seed=42"]
  ];
  return `<h1>EMKit documentation</h1>
    <p>Choose an experiment, explore the equations behind it and check how closely the simulation follows the model.</p>
    <p><a href="conventions.html">Choose a model and check units</a> ·
    <a href="worked-examples.html">Run a worked example</a> ·
    <a href="field-api.html">Browse the solver API</a></p>
    <h2>Start with a lab</h2><div class="starts">
    ${paths.map(([title, intro, guide, route]) => `<section>
      <h3>${title}</h3><p>${intro}</p>
      <div><a href="${guide}">Read guide</a><a href="../lab/${route}">Open lab</a></div>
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
    <p><a href="labs.html#use-in-a-class-or-on-another-page">Share and embed labs</a> ·
    <a href="provenance.html">Sources and licences</a></p>`;
}

function article(id, source) {
  const html = render(source);
  let demo = "";
  if (experiments[id]) {
    const [name, path] = experiments[id];
    const route = escape(path);
    demo = `<div class="trial"><a href="../lab/${route}">Open ${name}</a>
      <details><summary>Try here</summary><template>
      <iframe title="${name}" src="../embed/${route}"></iframe></template></details></div>`;
  }
  return html.replace("</h1>", "</h1>" + demo);
}

export function writeDocs(out) {
  const dest = join(out, "docs");
  mkdirSync(dest, { recursive: true });
  writeFileSync(join(dest, "docs.css"), docsCss());
  writeFileSync(join(dest, "docs.js"), docsScript());
  writeFileSync(join(dest, "index.html"), layout("", overview()));
  const guides = [];
  for (const [group, entries] of groups) for (const [id, title] of Object.entries(entries)) {
    const source = sourcePath(id), route = sources.get(source);
    const body = article(id, source);
    writeFileSync(join(dest, route), layout(id, body, `<a href="${blob}${source}">This page's source</a>, and <a href="sources.json">a list of all sources</a> for a program to read.`));
    const sha256 = createHash("sha256").update(readFileSync(join(root, source))).digest("hex");
    const headings = [...body.matchAll(/<h([1-6]) id="([^"]+)"/g)]
      .map(([, level, anchor]) => ({ level: Number(level), anchor }));
    guides.push({ group, title, source, route, sha256, headings,
      lab: experiments[id] ? "../lab/" + experiments[id][1] : null });
  }
  writeFileSync(join(dest, "sources.json"), JSON.stringify({ repo, revision, guides }, null, 2) + "\n");
}

// Writes the TeXCast slide that a lab comes with, and a plain script with that lab alone:
//
//   node labs/tools/slides.mjs spin-echo OUT    OUT/spin-echo.tex and OUT/emkit-spin-echo.js
//   node labs/tools/slides.mjs all OUT          every lab that has a slide
//
// Then TeXCast builds it: path/to/texcast/tools/texcast -m slides -H OUT/spin-echo.tex
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { demos } from "../index.js";
import { deckOf, slideOf } from "../kit/deck.js";
import { placed } from "../kit/slide.js";
import { script } from "./script.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const licence = readFileSync(resolve(root, "LICENSE"), "utf8");

export const ready = demos.filter((lab) => lab.slide);
export const slide = (lab) => deckOf(
  slideOf(lab, { kit: "emkit", script: `emkit-${lab.name}.js`, placed: placed(lab) }),
  { kit: "EMKit", title: lab.title },
);
export const alone = ({ name }) => script("labs/alone.js", "EMKitSlide", `EMKit's lab "${name}" as one plain script, for a TeXCast deck: the component emkit-${name}.`, {
  root, by: "labs/tools/slides.mjs", licence,
  swap: { "labs/alone.js": `import lab from "./${name}.js";\nimport { component } from "./kit/slide.js";\nif (typeof globalThis.TeXCast?.component === "function") TeXCast.component("emkit-${name}", component(lab));\n` },
});

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [name, out] = process.argv.slice(2);
  const some = ready.filter((lab) => name === "all" || lab.name === name);
  if (!some.length || !out) throw new Error(`Usage: node labs/tools/slides.mjs NAME OUT. Labs with a slide: ${ready.map((lab) => lab.name).join(", ")}`);
  mkdirSync(resolve(out), { recursive: true });
  for (const lab of some) {
    writeFileSync(resolve(out, `${lab.name}.tex`), slide(lab));
    writeFileSync(resolve(out, `emkit-${lab.name}.js`), alone(lab));
    console.log(`${lab.name}.tex and emkit-${lab.name}.js`);
  }
}

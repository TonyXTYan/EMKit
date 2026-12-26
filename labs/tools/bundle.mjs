// The offline page uses QMKit's small module bundler, adapted from
// tools/bundle.mjs at the revision in labs/qmkit.json (MIT, see LICENSE).
// Only the static imports and exports used by the lab are supported.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve, relative } from "node:path";

const root = fileURLToPath(new URL("../..", import.meta.url));

export function bundle(entry) {
  const done = new Map();
  const scripts = [];
  function visit(file) {
    if (done.get(file)) return done.get(file);
    if (done.has(file)) throw new Error(`Circular import in ${file}`);
    done.set(file, null);
    const from = path => visit(resolve(dirname(file), path));
    const names = list => list.split(",").map(s => s.trim()).filter(Boolean);
    const out = [];
    const code = readFileSync(file, "utf8")
      .replace(/^import \{([^}]+)\} from "(.+?)";$/gm, (_, list, path) =>
        `const { ${names(list).map(s => s.replace(" as ", ": ")).join(", ")} } = ${from(path)};`)
      .replace(/^import (\w+) from "(.+?)";$/gm, (_, name, path) => `const ${name} = ${from(path)}.default;`)
      .replace(/^export \{([^}]+)\} from "(.+?)";$/gm, (_, list, path) => {
        const id = from(path);
        for (const name of names(list)) out.push(`${name}: ${id}.${name}`);
        return "";
      })
      .replace(/^export default /gm, () => (out.push("default: mainExport"), "const mainExport = "))
      .replace(/^export (const|class|function|async function) (\w+)/gm, (_, kind, name) => {
        out.push(name);
        return `${kind} ${name}`;
      });
    if (/^(import|export)\b|\bimport\s*[.(]/m.test(code)) throw new Error(`Unsupported syntax in ${file}`);
    const id = `module${scripts.length}`;
    scripts.push(`// ${relative(root, file)}\nconst ${id} = (() => {\n${code}\nreturn { ${out.join(", ")} };\n})();`);
    done.set(file, id);
    return id;
  }
  visit(resolve(root, entry));
  return `"use strict";\n${scripts.join("\n")}`;
}

import test from "node:test";
import assert from "node:assert/strict";
import { samples } from "../labs/parts/samples.js";
import { structure } from "../labs/parts/structures.js";

test("unanswered diagrams carry no assignment", () => {
  for (const { id, groups } of samples) {
    const plain = structure(id);
    assert.doesNotMatch(plain, /<circle|var\(--blue\)/);
    for (const focus of [null, -1, groups.length]) assert.equal(structure(id, focus), plain);
  }
});

// Count the bonds meeting each vertex in the diagrams' straight paths.
// The explicit formate proton has its own label instead of a carbon vertex.
function protons(svg, aromatic) {
  const [, dx, dy] = svg.match(/translate\((\d+) (\d+)\)/) ?? ["", 0, 0];
  const counts = new Map();
  function bond(x, y) {
    const key = [x + Number(dx), y + Number(dy)].join();
    counts.set(key, (counts.get(key) ?? 4) - 1);
  }
  for (const [, path] of svg.matchAll(/<path d="([^"]+)"/g)) {
    let x, y;
    for (const [, command, a, b] of path.matchAll(/([MLHV])([\d.-]+)(?: ([\d.-]+))?/g)) {
      if (command !== "M") bond(x, y);
      if (command !== "V") x = Number(a);
      if (command !== "H") y = Number(b ?? a);
      if (command !== "M") bond(x, y);
    }
  }
  // The parallel strokes for the aromatic double bonds lie inside the ring.
  if (aromatic) for (const [key, count] of counts) if (count === 2) counts.set(key, 1);
  for (const [, x, y] of svg.matchAll(/<text x="(-?\d+)" y="(\d+)"[^>]*>H<\/text>/g)) {
    counts.set([Number(x) + Number(dx), Number(y) + Number(dy)].join(), 1);
  }
  return counts;
}

// Group indices from left to right, including equivalent partners. This also
// distinguishes e.g. the two terminal methyl groups of ethyl propanoate.
const order = {
  "ethyl-acetate": "102", acetone: "00", "diethyl-ether": "1001", "methyl-acetate": "10",
  "butan-2-one": "102", "isopropyl-acetate": "1022", "methyl-propanoate": "210",
  "pentan-3-one": "1001", "methyl-formate": "01", "ethyl-formate": "012",
  "tert-butyl-acetate": "0111", mtbe: "0111", "p-xylene": "100001",
  "3-methylbutan-2-one": "1022", "ethyl-propanoate": "3102",
};

test("each assignment marks the right sites and accounts for its proton count", () => {
  for (const { id, groups } of samples) {
    const counts = protons(structure(id), id === "p-xylene");
    const sites = [];
    for (const [index, group] of groups.entries()) {
      const svg = structure(id, index);
      let total = 0;
      for (const [, x, y] of svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"/g)) {
        const key = [x, y].join();
        total += counts.get(key);
        assert.ok(counts.delete(key), `${id} has no unused site at ${key}`);
        sites.push({ x: Number(x), index });
      }
      assert.equal(total, group.h, `${id} ${group.label}`);
    }
    assert.equal(sites.sort((a, b) => a.x - b.x).map(s => s.index).join(""), order[id], id);
  }
});

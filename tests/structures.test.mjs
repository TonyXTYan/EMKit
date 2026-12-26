import test from "node:test";
import assert from "node:assert/strict";
import { samples } from "../labs/parts/samples.js";
import { structure } from "../labs/parts/structures.js";

test("unanswered diagrams carry no assignment", () => {
  for (const { id, groups, formula } of samples) {
    const plain = structure(id);
    assert.doesNotMatch(plain, /<circle|var\(--blue\)/);
    const labels = [...plain.matchAll(/>(Cl|Br|O|S|N)<\/text>/g)].map(match => match[1]);
    const elements = [...formula.matchAll(/(Cl|Br|O|S|N)(₂?)/g)].flatMap(([, symbol, two]) =>
      two ? [symbol, symbol] : [symbol]);
    assert.deepEqual(labels.sort(), elements.sort(), id);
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
  // The first path follows the ring. Its six carbons each contribute one
  // π bond, while the CH₂ groups farther along an ethyl branch do not.
  if (aromatic) {
    const ring = svg.match(/<path d="([^"]+)"/)[1];
    const vertices = new Set(ring.slice(1).split("L"));
    assert.equal(vertices.size, 6);
    for (const point of vertices) {
      const key = point.replace(" ", ",");
      counts.set(key, counts.get(key) - 1);
    }
  }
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
  pinacolone: "0111", "dimethyl-ether": "00", methoxyethane: "102", "diisopropyl-ether": "101011",
  benzene: "000000", mesitylene: "100011", durene: "110011", "p-diethylbenzene": "21000012",
  dichloromethane: "0", chloroethane: "10", "2-chloropropane": "101",
  "1-2-dichloroethane": "00", "1-1-dichloroethane": "10",
  acetonitrile: "0", propanenitrile: "10", isobutyronitrile: "110",
  pivalonitrile: "000", malononitrile: "0", succinonitrile: "00",
  dibromomethane: "0", bromoethane: "10", "2-bromopropane": "101",
  "1-2-dibromoethane": "00", "1-1-dibromoethane": "10",
  "dimethyl-sulfide": "00", "ethyl-methyl-sulfide": "102", "diethyl-sulfide": "1001",
  "diisopropyl-sulfide": "101011", "methyl-tert-butyl-sulfide": "0111",
  ethane: "00", propane: "101", neopentane: "0000",
  cyclopropane: "000", cyclopentane: "00000", cyclohexane: "000000",
};

test("each assignment marks the right sites and accounts for its proton count", () => {
  for (const { id, groups, family } of samples) {
    const counts = protons(structure(id), family === "arenes");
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

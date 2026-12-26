import assert from "node:assert/strict";
import test from "node:test";
import { lines } from "../js/spectrum.js";
import { samples } from "../labs/parts/samples.js";

// Count atoms independently from the displayed condensed and molecular formulae.
// The only parentheses in this set denote repeated methyl groups.
function atoms(text) {
  const expanded = text.replace(/[₀-₉]/gu, s => String(s.charCodeAt(0) - 0x2080))
    .replace(/\(CH3\)(\d)/g, (_, count) => "CH3".repeat(+count));
  const totals = { C: 0, H: 0, O: 0, Cl: 0 };
  for (const [, atom, n] of expanded.matchAll(/(Cl|[CHO])(\d*)/g)) totals[atom] += Number(n || 1);
  return totals;
}

test("each chemical family can fill five rounds without repetition", () => {
  const counts = { esters: 8, ketones: 5, ethers: 5, arenes: 5, chloroalkanes: 5 };
  const families = Object.groupBy(samples, s => s.family);
  assert.deepEqual(Object.keys(families).sort(), Object.keys(counts).sort());
  for (const [family, entries] of Object.entries(families)) {
    assert.equal(entries.length, counts[family]);
    for (const { formula, id, structure } of entries) {
      const { C, H, O, Cl } = atoms(formula);
      const unsaturation = C + 1 - (H + Cl) / 2;
      assert.equal(unsaturation, { esters: 1, ketones: 1, ethers: 0, arenes: 4, chloroalkanes: 0 }[family], id);
      assert.equal(O, { esters: 2, ketones: 1, ethers: 1, arenes: 0, chloroalkanes: 0 }[family], id);
      assert.equal(Cl > 0, family === "chloroalkanes", id);
      assert.equal(structure.includes("COO"), family === "esters", id);
    }
  }
});

test("every proton is assigned once and paired splittings count the same interactions", () => {
  for (const { id, groups, formula, structure } of samples) {
    const totals = atoms(formula);
    assert.deepEqual(atoms(structure), totals, id);
    assert.equal(groups.reduce((h, g) => h + g.h, 0), totals.H, id);
    const components = lines(groups);
    assert.equal(components.reduce((sum, line) => sum + line.area, 0), totals.H, id);
    for (const g of groups) {
      if (g.n === 0) continue;
      const partners = groups.filter(other => other !== g && g.j === other.j);
      assert.equal(partners.length, 1, id);
      assert.equal(g.h * g.n, partners[0].h * partners[0].n, id);
      assert.ok(g.j >= 6 && g.j <= 8, id);
    }
  }
});

// Independent environment assignments ordered by decreasing shift. Key in docs/samples.md.
const classes = {
  "ethyl-acetate": "OCK", acetone: "C", "diethyl-ether": "OK", "methyl-acetate": "OC",
  "butan-2-one": "CCK", "isopropyl-acetate": "OCK", "methyl-propanoate": "OCK",
  "pentan-3-one": "CK", "methyl-formate": "FO", "ethyl-formate": "FOK",
  "tert-butyl-acetate": "CK", mtbe: "OK", "p-xylene": "AB",
  "3-methylbutan-2-one": "CCK", "ethyl-propanoate": "OCKK",
  pinacolone: "CK", "dimethyl-ether": "O", methoxyethane: "OOK", "diisopropyl-ether": "OK",
  benzene: "A", mesitylene: "AB", durene: "AB", "p-diethylbenzene": "ABK",
  dichloromethane: "D", chloroethane: "LX", "2-chloropropane": "LX",
  "1-2-dichloroethane": "L", "1-1-dichloroethane": "DX",
};
const ranges = {
  K: [0.8, 1.6], C: [1.8, 2.8], O: [3, 5.2], F: [7.8, 8.4], A: [6.5, 8.5], B: [2, 3],
  L: [3.1, 4.5], D: [5, 6.2], X: [1.2, 2.4],
};

test("chemical shifts fit their environments and separate at every game frequency", t => {
  const worst = new Map([[200, Infinity], [400, Infinity], [600, Infinity]]);
  for (const { id, groups } of samples) {
    assert.equal(classes[id].length, groups.length, id);
    groups.forEach(({ ppm, n, j }, i) => {
      const [min, max] = ranges[classes[id][i]];
      assert.ok(ppm >= min && ppm <= max, id);
      if (i === 0) return;
      const prev = groups[i - 1];
      for (const [mhz, least] of worst) {
        const gap = mhz * (prev.ppm - ppm) - (prev.n * prev.j + n * j) / 2;
        assert.ok(gap >= 9, id);
        worst.set(mhz, Math.min(least, gap));
      }
    });
  }
  for (const [mhz, gap] of worst) t.diagnostic(`Smallest gap between groups at ${mhz} MHz is ${gap.toFixed(1)} Hz`);
});

test("each mystery has three real alternatives and a unique spectrum", () => {
  const ids = new Set(samples.map(sample => sample.id));
  assert.equal(ids.size, samples.length);
  // The shift centres alone distinguish these samples even rounded to 0.1 ppm.
  const signatures = new Set();
  for (const { id, choices, groups } of samples) {
    assert.equal(choices.length, 3);
    assert.equal(new Set([id, ...choices]).size, 4, id);
    assert.ok(choices.every(choice => ids.has(choice)), id);
    const signature = groups.map(g => Math.round(g.ppm * 10)).join();
    assert.ok(!signatures.has(signature), id);
    signatures.add(signature);
  }
});

import assert from "node:assert/strict";
import test from "node:test";
import { lines } from "../js/spectrum.js";
import { samples } from "../labs/parts/samples.js";

// Count atoms independently from the displayed condensed and molecular formulae.
// Parentheses denote repeated CH₃ or CH₂ units. Strip position and ring prefixes.
function atoms(text) {
  const expanded = text.replace(/^(?:[cp]|[\d,]+)-/, "")
    .replace(/[₀-₉]/gu, s => String(s.charCodeAt(0) - 0x2080))
    .replace(/\((CH[23])\)(\d)/g, (_, group, count) => group.repeat(+count));
  const totals = { C: 0, H: 0, O: 0, Cl: 0, Br: 0, S: 0, N: 0 };
  const tokens = [...expanded.matchAll(/(Cl|Br|[CHONS])(\d*)/g)];
  assert.equal(tokens.map(match => match[0]).join(""), expanded);
  for (const [, atom, n] of tokens) totals[atom] += Number(n || 1);
  return totals;
}

test("each chemical family can fill five rounds without repetition", () => {
  const counts = {
    esters: 8, ketones: 5, ethers: 5, arenes: 5, chloroalkanes: 5,
    nitriles: 6, bromoalkanes: 5, thioethers: 5, hydrocarbons: 6,
  };
  const families = Object.groupBy(samples, s => s.family);
  assert.deepEqual(Object.keys(families).sort(), Object.keys(counts).sort());
  for (const [family, entries] of Object.entries(families)) {
    assert.equal(entries.length, counts[family]);
    for (const { formula, id, structure } of entries) {
      const { C, H, O, Cl, Br, S, N } = atoms(formula);
      const unsaturation = C + 1 + (N - H - Cl - Br) / 2;
      const expected = { esters: 1, ketones: 1, arenes: 4, nitriles: 2 * N, hydrocarbons: +structure.startsWith("c-") };
      assert.equal(unsaturation, expected[family] ?? 0, id);
      assert.equal(O, { esters: 2, ketones: 1, ethers: 1 }[family] ?? 0, id);
      assert.equal(Cl > 0, family === "chloroalkanes", id);
      assert.equal(Br > 0, family === "bromoalkanes", id);
      assert.equal(N > 0, family === "nitriles", id);
      assert.equal(S, family === "thioethers" ? 1 : 0, id);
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
      assert.equal(Math.round(g.ppm * 100) / 100, g.ppm, id);
      assert.equal(Math.round(g.j * 10) / 10, g.j, id);
      if (g.n === 0) continue;
      const partners = groups.filter(other => other !== g && g.j === other.j);
      assert.equal(partners.length, 1, id);
      assert.equal(g.h * g.n, partners[0].h * partners[0].n, id);
      assert.ok(g.j >= 6 && g.j <= 8, id);
    }
  }
});

// Independent environment and proton count assignments in decreasing shift order.
// For example O2 is a pair of protons on a carbon bonded to oxygen. Key in docs/samples.md.
const classes = {
  "ethyl-acetate": "O2 C3 K3", acetone: "C6", "diethyl-ether": "O4 K6", "methyl-acetate": "O3 C3",
  "butan-2-one": "C2 C3 K3", "isopropyl-acetate": "O1 C3 K6", "methyl-propanoate": "O3 C2 K3",
  "pentan-3-one": "C4 K6", "methyl-formate": "F1 O3", "ethyl-formate": "F1 O2 K3",
  "tert-butyl-acetate": "C3 K9", mtbe: "O3 K9", "p-xylene": "A4 B6",
  "3-methylbutan-2-one": "C1 C3 K6", "ethyl-propanoate": "O2 C2 K3 K3",
  pinacolone: "C3 K9", "dimethyl-ether": "O6", methoxyethane: "O2 O3 K3", "diisopropyl-ether": "O2 K12",
  benzene: "A6", mesitylene: "A3 B9", durene: "A2 B12", "p-diethylbenzene": "A4 B4 K6",
  dichloromethane: "D2", chloroethane: "L2 X3", "2-chloropropane": "L1 X6",
  "1-2-dichloroethane": "L4", "1-1-dichloroethane": "D1 X3",
  acetonitrile: "N3", propanenitrile: "N2 K3", isobutyronitrile: "N1 K6",
  pivalonitrile: "K9", malononitrile: "Y2", succinonitrile: "N4",
  dibromomethane: "T2", bromoethane: "R2 X3", "2-bromopropane": "R1 X6",
  "1-2-dibromoethane": "R4", "1-1-dibromoethane": "T1 X3",
  "dimethyl-sulfide": "S6", "ethyl-methyl-sulfide": "S2 S3 K3", "diethyl-sulfide": "S4 K6",
  "diisopropyl-sulfide": "S2 K12", "methyl-tert-butyl-sulfide": "S3 K9",
  ethane: "K6", propane: "H2 K6", neopentane: "K12", cyclopropane: "P6", cyclopentane: "H10", cyclohexane: "H12",
};
const ranges = {
  K: [0.8, 1.6], C: [1.8, 2.8], O: [3, 5.2], F: [7.8, 8.4], A: [6.5, 8.5], B: [2, 3],
  L: [3.1, 4.5], D: [5, 6.2], R: [3.1, 4.5], T: [4.6, 6.2], X: [1.2, 2.6],
  N: [1.9, 3.1], Y: [3.2, 4], S: [1.8, 3.1], H: [1, 1.8], P: [0, 0.5],
};

test("chemical shifts fit their environments and separate at every game frequency", t => {
  const worst = new Map([[200, Infinity], [400, Infinity], [600, Infinity]]);
  for (const { id, groups } of samples) {
    const assignments = classes[id].split(" ");
    assert.equal(assignments.length, groups.length, id);
    groups.forEach(({ ppm, h, n, j }, i) => {
      const [min, max] = ranges[assignments[i][0]];
      assert.equal(h, Number(assignments[i].slice(1)), id);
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
  // The shift centres alone distinguish these samples on the 0.01 ppm grid.
  const signatures = new Set();
  for (const { id, choices, groups } of samples) {
    assert.equal(choices.length, 3);
    assert.equal(new Set([id, ...choices]).size, 4, id);
    assert.ok(choices.every(choice => ids.has(choice)), id);
    const signature = groups.map(g => Math.round(g.ppm * 100)).join();
    assert.ok(!signatures.has(signature), id);
    signatures.add(signature);
  }
});

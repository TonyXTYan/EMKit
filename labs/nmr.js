// Five unknowns. The spectrometer and the identification rules share a
// sample, but changing field or inspecting a peak never changes the answer.
import { choice, define } from "./kit/define.js";
import { canvas } from "./kit/pictures.js";
import { multiplet } from "../js/spectrum.js";
import { samples } from "./parts/samples.js";
import { drawSpectrum, pickPeak } from "./parts/spectrum.js";

const rounds = 5;
const bank = new Map(samples.map(s => [s.id, s]));
const families = [
  ["all", "All families"], ["esters", "Esters"], ["ketones", "Ketones"],
  ["ethers", "Ethers"], ["arenes", "Arenes"], ["chloroalkanes", "Chloroalkanes"],
];

function shuffled(items, random) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Equimolar pairs. A tube contains one copy of every group from each
// component. The spectrum adds intensities including coincident lines.
// Retain the original group objects so the inspector can trace each source.
export function tubes(pool, mode) {
  return mode === "mixture"
    ? pool.flatMap((a, i) => pool.slice(i + 1).map(b => [a, b]))
    : pool.map(a => [a]);
}

const names = list => list.map(s => s.name).join(" + ");

class Session {
  t = 0;
  constructor({ mode, family }, random) {
    this.random = random;
    this.mixture = mode === "mixture";
    this.pool = samples.filter(s => family === "all" || s.family === family);
    this.cases = tubes(this.pool, mode);
    // A restricted family may have just one molecule with three groups.
    // Leave the opening draw unrestricted in these smaller sets.
    this.deal(family === "all");
  }
  deal(first) {
    const pool = shuffled(this.cases, this.random);
    // Give the player a few peaks to inspect on their first visit.
    const starter = first && pool.find(pair => pair.reduce((n, s) => n + s.groups.length, 0) >= 3);
    this.deck = (starter ? [starter, ...pool.filter(pair => pair !== starter)] : pool).slice(0, rounds);
    this.results = [];
    this.finished = false;
    this.open();
  }
  candidates() {
    const [a] = this.contents;
    if (!this.mixture && this.pool.length === samples.length) {
      return shuffled([a, ...a.choices.map(id => bank.get(id))], this.random);
    }
    // Include a plausible alternative from each component's family.
    // Seeing only one ether in the shortlist would give that part away.
    const options = [...this.contents];
    while (options.length < 4) {
      const family = this.contents[options.length % this.contents.length].family;
      const others = this.pool.filter(s => s.family === family && !options.includes(s));
      options.push(others[Math.floor(this.random() * others.length)]);
    }
    return shuffled(options, this.random);
  }
  open() {
    this.contents = this.deck[this.results.length];
    this.options = this.candidates();
    this.combined = this.contents.flatMap(s => s.groups).sort((a, b) => b.ppm - a.ppm);
    this.groups = this.combined;
    this.isolated = null;
    this.focus = 0;
    this.selected = [];
    this.hinted = false;
    this.result = null;
  }
  inspect(i) {
    if (Number.isInteger(i) && this.groups[i]) this.focus = i;
  }
  isolate(i) {
    if (!this.result || !this.mixture) return;
    if (i !== null && (!Number.isInteger(i) || !this.contents.includes(this.options[i]))) return;
    const current = this.groups[this.focus];
    this.isolated = i;
    this.groups = i === null ? this.combined : this.options[i].groups;
    this.focus = Math.max(0, this.groups.indexOf(current));
  }
  choose(i) {
    if (this.result || !Number.isInteger(i) || !this.options[i]) return;
    if (!this.mixture) this.selected = [i];
    else if (this.selected.includes(i)) this.selected = this.selected.filter(x => x !== i);
    else if (this.selected.length < 2) this.selected = [...this.selected, i];
  }
  hint() {
    if (!this.result) this.hinted = true;
  }
  submit() {
    if (this.result || this.selected.length !== this.contents.length) return;
    const guesses = this.selected.map(i => this.options[i]);
    const matches = guesses.filter(s => this.contents.includes(s)).length;
    const correct = matches === this.contents.length;
    this.result = {
      name: names(this.contents), guess: names(guesses),
      matches, correct, points: correct ? (this.hinted ? 75 : 100) : 0,
    };
    this.results = [...this.results, this.result];
  }
  next() {
    if (!this.result) return;
    if (this.results.length === rounds) this.finished = true;
    else this.open();
  }
  again() { this.deal(false); }
  // The clock stays at zero. Only deliberate actions advance the game.
  seek() {}
  advance() {}
  frame() {
    const { options, selected, focus, hinted, result, results, contents, groups, finished, mixture, isolated } = this;
    const peak = groups[focus];
    const source = result ? contents.find(s => s.groups.includes(peak)) : null;
    return {
      rounds, round: results.length + (result ? 0 : 1), options, selected, focus, result, results, finished,
      mixture, total: this.cases.length, groups, isolated, source, splitting: multiplet(peak.n),
      reference: isolated === null ? null : this.combined,
      hint: hinted ? (mixture ? "Focus on one compound. " : "") + contents[0].hint : null,
      answers: result ? contents : null,
      // Keep the original one-substance API for callers of run("nmr").
      choice: mixture ? null : selected[0] ?? null, answer: mixture ? null : source,
      score: results.reduce((sum, r) => sum + r.points, 0),
    };
  }
}

export default define({
  name: "nmr",
  title: "NMR detective",
  tab: "NMR detective",
  kind: "games",
  line: "Five mystery samples. Can you identify one compound or a mixture from a proton spectrum?",
  backends: ["js"],
  bare: true,
  params: {
    mode: choice("Sample type", [["pure", "Single"], ["mixture", "Mixture"]], "pure"),
    family: choice("Chemical family", families, "all"),
    mhz: choice("Spectrometer", [200, 400, 600].map(v => [v, `${v} MHz`]), 400, { look: true, whole: true }),
    integrals: choice("Integrals", [["on", "Show"], ["off", "Hide"]], "on", { look: true }),
  },
  clock: { unit: "", pace: () => 0, hold: false },
  simulate: (p, { random }) => new Session(p, random),
  readings: ({ round, score, focus, groups }) => ({
    round, score, shift_ppm: groups[focus].ppm, protons: groups[focus].h, coupling_Hz: groups[focus].j,
  }),
  pictures: {
    stage: canvas(drawSpectrum, {
      label: "Proton NMR spectrum. Chemical shift decreases to the right. Select a signal or use the left and right arrow keys to inspect it.",
      hand: pickPeak,
    }),
  },
  tell: ({ focus, groups, splitting }) => ({
    story: `Signal ${focus + 1} is a ${splitting} at ${groups[focus].ppm.toFixed(2)} ppm from ${groups[focus].h} H.`,
  }),
  notes: [
    ["Choose a set", "Single gives you one compound per tube. Mixture gives you two different compounds in a 1∶1 molar ratio. Choose both in either order. Select a choice again to remove it. A family filter restricts the unknowns and all four choices to that family."],
    ["Untangle a mixture", "Each compound adds its own lines and areas. The trace shows their sum. Select a ppm label or use the arrows to inspect each group, even when two share a shift. After answering, select either compound to see its contribution in blue against the full mixture in grey."],
    ["Chemical families", "Esters have a carbonyl bonded to an oxygen bridge. Ketones have a carbonyl between carbons. Ethers have an oxygen bridge without a carbonyl. Arenes have an aromatic ring. Chloroalkanes have chlorine bonded to saturated carbon."],
    ["Read from left to right", "Chemical shift (δ) decreases to the right. Protons near oxygen often appear around 3–5 ppm, those beside a carbonyl around 2 ppm, and many other alkyl protons around 1 ppm."],
    ["Count hydrogens", "The orange integral rises in proportion to the number of hydrogens in each group. Compare areas, since splitting spreads one group across several peaks. The inspector gives the ideal group count in H."],
    ["Count neighbours", "Select a signal to magnify it. With one set of n equivalent neighbouring protons, you see n + 1 lines. A triplet often comes from a group beside CH₂. A quartet often has a CH₃ neighbour. Matching J values in hertz can link two groups."],
    ["Read the structures", "Unlabelled corners and line ends stand for carbons. Add enough hydrogens to give each carbon four bonds. A pair of parallel lines is a double bond. Equivalent groups can share a single signal."],
    ["Try a different magnet", "Switch between 200, 400 and 600 MHz. Chemical shifts in ppm stay fixed. The same splitting in hertz spans fewer ppm at higher field."],
    ["What is simulated", "These are idealised first-order proton spectra with rounded teaching values. The mixtures assume no chemical reactions or changes in shift. Real spectra can be harder to interpret because of unequal amounts, overlapping lines, strong coupling, exchange and noise."],
  ],
});

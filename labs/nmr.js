// Five unknowns. The spectrometer and the identification rules share a
// sample, but changing field or inspecting a peak never changes the answer.
import { choice, define } from "./kit/define.js";
import { canvas } from "./kit/pictures.js";
import { multiplet } from "../js/spectrum.js";
import { area, diagnostic, ratios, ratioKeys, weightedGroups } from "./parts/ratios.js";
import { samples } from "./parts/samples.js";
import { drawSpectrum, pickPeak } from "./parts/spectrum.js";

const rounds = 5;
const bank = new Map(samples.map(s => [s.id, s]));
const families = [
  ["all", "All families"], ["esters", "Esters"], ["ketones", "Ketones"],
  ["ethers", "Ethers"], ["arenes", "Arenes"], ["chloroalkanes", "Chloroalkanes"],
  ["bromoalkanes", "Bromoalkanes"], ["nitriles", "Nitriles"],
  ["thioethers", "Thioethers"], ["hydrocarbons", "Saturated hydrocarbons"],
];

function shuffled(items, random) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Draw each unordered pair once. Molar proportions are dealt separately.
export function tubes(pool, mode) {
  return mode !== "pure"
    ? pool.flatMap((a, i) => pool.slice(i + 1).map(b => [a, b]))
    : pool.map(a => [a]);
}

const names = list => list.map(s => s.name).join(" + ");

class Session {
  t = 0;
  constructor({ mode, family }, random) {
    this.random = random;
    this.mixture = mode !== "pure";
    this.quantify = mode === "ratio";
    this.practice = "1:1";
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
    // One of each concentration contrast per set, randomising which
    // compound is in excess. The order is always the order of the cards.
    if (this.quantify) {
      this.proportions = shuffled(ratios.filter(([a, b]) => a <= b), this.random)
        .map(([a, b]) => this.random() < 0.5 ? [a, b] : [b, a]);
    }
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
    this.contents = this.options.filter(s => this.contents.includes(s));
    this.estimate = null;
    this.prepare();
    this.isolated = null;
    this.focus = 0;
    this.selected = [];
    this.hinted = false;
    this.result = null;
  }
  prepare() {
    const parts = this.quantify ? this.proportions[this.results.length] : ratios[ratioKeys.indexOf(this.practice)];
    this.target = parts.join(":");
    this.relative = this.quantify || this.target !== "1:1";
    this.signals = this.contents.map((s, i) => this.relative ? weightedGroups(s, parts[i]) : s.groups);
    this.combined = this.signals.flat().sort((a, b) => b.ppm - a.ppm);
    this.groups = this.combined;
  }
  blend(key) {
    if (this.result || !this.mixture || this.quantify || !ratioKeys.includes(key)) return;
    this.practice = key;
    this.prepare();
  }
  ratio(key) {
    if (this.quantify && !this.result && this.selected.length === 2 && ratioKeys.includes(key)) {
      this.estimate = key;
    }
  }
  inspect(i) {
    if (Number.isInteger(i) && this.groups[i]) this.focus = i;
  }
  isolate(i) {
    if (!this.result || !this.mixture) return;
    if (i !== null && (!Number.isInteger(i) || !this.contents.includes(this.options[i]))) return;
    const current = this.groups[this.focus];
    this.isolated = i;
    this.groups = i === null ? this.combined : this.signals[this.contents.indexOf(this.options[i])];
    this.focus = Math.max(0, this.groups.indexOf(current));
  }
  choose(i) {
    if (this.result || !Number.isInteger(i) || !this.options[i]) return;
    if (!this.mixture) this.selected = [i];
    else if (this.selected.includes(i)) {
      this.selected = this.selected.filter(x => x !== i);
      this.estimate = null;
    } else if (this.selected.length < 2) this.selected = [...this.selected, i];
  }
  hint() {
    if (!this.result) this.hinted = true;
  }
  submit() {
    if (this.result || this.selected.length !== this.contents.length) return;
    if (this.quantify && !this.estimate) return;
    const guesses = this.options.filter((s, i) => this.selected.includes(i));
    const matches = guesses.filter(s => this.contents.includes(s)).length;
    const identified = matches === this.contents.length;
    const correct = identified && (!this.quantify || this.estimate === this.target);
    const earned = correct ? 100 : identified ? 50 : 0;
    const describe = (list, ratio) => names(list) + (this.relative ? " (" + ratio + ")" : "");
    this.result = {
      name: describe(this.contents, this.target), guess: describe(guesses, this.estimate ?? this.target),
      matches, correct, points: Math.max(0, earned - (this.hinted ? 25 : 0)),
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
    const owner = result ? this.signals.findIndex(signals => signals.includes(peak)) : -1;
    const source = result ? contents[owner] : null;
    const sourceIndex = result ? this.signals[owner].indexOf(peak) : null;
    const showWork = this.relative && (result || hinted);
    const examples = showWork ? this.signals.map(gs => diagnostic(gs, this.combined)) : null;
    let hint = null;
    if (hinted && !result) {
      if (this.relative) {
        const g = examples[0];
        hint = `The ${multiplet(g.n)} at ${g.ppm.toFixed(2)} ppm represents ${g.h} H per molecule. Divide its area by ${g.h}, then do the same for a group in the other compound.`;
      } else hint = (mixture ? "Focus on one compound. " : "") + contents[0].hint;
    }
    return {
      rounds, round: results.length + (result ? 0 : 1), options, selected, focus, result, results, finished,
      mixture, quantify: this.quantify, relative: this.relative, estimate: this.estimate,
      total: this.cases.length * (this.quantify ? ratios.length : 1),
      ratio: mixture && (!this.quantify || result) ? this.target : null,
      examples: result ? examples : null, groups, isolated, source, sourceIndex, splitting: multiplet(peak.n),
      reference: isolated === null ? null : this.combined,
      hint, answers: result ? contents : null,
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
    mode: choice("Sample type", [["pure", "Single"], ["mixture", "Mixture"], ["ratio", "Ratios"]], "pure"),
    family: choice("Chemical family", families, "all"),
    mhz: choice("Spectrometer", [200, 400, 600].map(v => [v, `${v} MHz`]), 400, { look: true, whole: true }),
    integrals: choice("Integrals", [["on", "Show"], ["off", "Hide"]], "on", { look: true }),
  },
  clock: { unit: "", pace: () => 0, hold: false },
  simulate: (p, { random }) => new Session(p, random),
  readings: ({ round, score, focus, groups, relative, result }) => ({
    round, score, shift_ppm: groups[focus].ppm, area: area(groups[focus]),
    protons: relative && !result ? null : groups[focus].h, coupling_Hz: groups[focus].j,
  }),
  pictures: {
    stage: canvas(drawSpectrum, {
      label: "Proton NMR spectrum. Chemical shift decreases to the right. Select a signal or use the left and right arrow keys to inspect it.",
      hand: pickPeak,
    }),
  },
  tell: ({ focus, groups, splitting, relative }) => ({
    story: `Signal ${focus + 1} is a ${splitting} at ${groups[focus].ppm.toFixed(2)} ppm with ${relative ? "relative area " + area(groups[focus]) : groups[focus].h + " H"}.`,
  }),
  notes: [
    ["Choose a set", "Single gives you one compound per tube. Mixture lets you practise with two compounds at a known molar ratio. Change it to watch the integrals move. Ratios hides the amounts until you answer. Choose both in either order. Select a choice again to remove it. A family filter restricts the unknowns and all four choices to that family."],
    ["Find the molar ratio", "Choose two compounds, then give their amounts in the order shown on the cards. Divide a group’s area by its hydrogen count per molecule. If a 3H group in A has area 6 and a 2H group in B has area 2, the amounts are 6 ÷ 3 and 2 ÷ 2. That gives A to B in a 2∶1 ratio. Use areas because splitting changes peak height."],
    ["Scoring", "A complete answer earns 100 points. In Ratios, identifying both compounds with the wrong amounts earns 50. A hint costs 25 points from any points earned on that tube."],
    ["Untangle a mixture", "Each compound adds its own lines and areas. The trace shows their sum. Select a ppm label or use the arrows to inspect each group, even when two share a shift. After answering, select either compound to see its contribution in blue against the full mixture in grey."],
    ["Chemical families", "Esters have a carbonyl bonded to an oxygen bridge. Ketones have a carbonyl between carbons. Ethers have an oxygen bridge without a carbonyl. Arenes have an aromatic ring. Chloroalkanes and bromoalkanes contain chlorine and bromine respectively. Nitriles have a C≡N group. Thioethers have a sulphur bridge. Saturated hydrocarbons have only C–C and C–H single bonds."],
    ["Read from left to right", "Chemical shift (δ) decreases to the right. Protons near oxygen often appear around 3–5 ppm, those beside a carbonyl around 2 ppm, and many other alkyl protons around 1 ppm."],
    ["Count hydrogens", "The orange integral rises in proportion to the number of hydrogens in each group. Compare areas, since splitting spreads one group across several peaks. With unequal amounts or hidden ratios, the inspector reports a relative area. With one substance or a known equal mixture, it gives the group count in H."],
    ["Count neighbours", "Select a signal to magnify it. With one set of n equivalent neighbouring protons, you see n + 1 lines. A triplet often comes from a group beside CH₂. A quartet often has a CH₃ neighbour. Matching J values in hertz can link two groups."],
    ["Read the structures", "Unlabelled corners and line ends stand for carbons. Add enough hydrogens to give each carbon four bonds. A pair of parallel lines is a double bond. Equivalent groups can share a single signal."],
    ["Try a different magnet", "Switch between 200, 400 and 600 MHz. Chemical shifts in ppm stay fixed. The same splitting in hertz spans fewer ppm at higher field."],
    ["What is simulated", "These are idealised first-order proton spectra with rounded teaching values. The mixtures assume no chemical reactions or changes in shift. Real spectra can be harder to interpret because of unequal amounts, overlapping lines, strong coupling, exchange and noise."],
  ],
});

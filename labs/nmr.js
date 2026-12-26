// Five unknowns. The spectrometer and the identification rules share a
// sample, but changing field or inspecting a peak never changes the answer.
import { choice, define } from "./kit/define.js";
import { canvas } from "./kit/pictures.js";
import { multiplet } from "../js/spectrum.js";
import { samples } from "./parts/samples.js";
import { drawSpectrum, pickPeak } from "./parts/spectrum.js";

const rounds = 5;
const bank = new Map(samples.map(s => [s.id, s]));

function shuffled(items, random) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

class Session {
  t = 0;
  constructor(random) {
    this.random = random;
    this.deal(true);
  }
  deal(first) {
    // Start with several signals to inspect, with a new unknown on each deal.
    const pool = shuffled(samples, this.random);
    const starter = first ? pool.find(s => s.groups.length >= 3) : pool[0];
    this.deck = [starter, ...pool.filter(s => s !== starter)].slice(0, rounds);
    this.results = [];
    this.finished = false;
    this.open();
  }
  open() {
    this.sample = this.deck[this.results.length];
    const { id, choices } = this.sample;
    this.options = shuffled([id, ...choices], this.random).map(key => bank.get(key));
    this.focus = 0;
    this.choice = null;
    this.hinted = false;
    this.result = null;
  }
  inspect(i) {
    if (Number.isInteger(i) && this.sample.groups[i]) this.focus = i;
  }
  choose(i) {
    if (!this.result && Number.isInteger(i) && this.options[i]) this.choice = i;
  }
  hint() {
    if (!this.result) this.hinted = true;
  }
  submit() {
    if (this.result || this.choice === null) return;
    const correct = this.options[this.choice] === this.sample;
    this.result = {
      name: this.sample.name, guess: this.options[this.choice].name,
      correct, points: correct ? (this.hinted ? 75 : 100) : 0,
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
    const { options, choice, focus, hinted, result, results, sample, finished } = this;
    const peak = sample.groups[focus];
    return {
      rounds, round: results.length + (result ? 0 : 1), options, choice, focus, result, results, finished,
      groups: sample.groups, hint: hinted ? sample.hint : null,
      answer: result ? sample : null, splitting: multiplet(peak.n),
      score: results.reduce((sum, r) => sum + r.points, 0),
    };
  }
}

export default define({
  name: "nmr",
  title: "NMR detective",
  tab: "NMR detective",
  kind: "games",
  line: "Five mystery samples. Can you match each proton spectrum to its molecule?",
  backends: ["js"],
  bare: true,
  params: {
    mhz: choice("Spectrometer", [200, 400, 600].map(v => [v, `${v} MHz`]), 400, { look: true, whole: true }),
    integrals: choice("Integrals", [["on", "Show"], ["off", "Hide"]], "on", { look: true }),
  },
  clock: { unit: "", pace: () => 0, hold: false },
  simulate: (p, { random }) => new Session(random),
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
    ["Read from left to right", "Chemical shift (δ) decreases to the right. Protons near oxygen often appear around 3–5 ppm, those beside a carbonyl around 2 ppm, and many other alkyl protons around 1 ppm."],
    ["Count hydrogens", "The orange integral rises in proportion to the number of hydrogens in each group. Compare areas, since splitting spreads one group across several peaks. The inspector gives the ideal group count in H."],
    ["Count neighbours", "Select a signal to magnify it. With one set of n equivalent neighbouring protons, you see n + 1 lines. A triplet often comes from a group beside CH₂. A quartet often has a CH₃ neighbour. Matching J values in hertz can link two groups."],
    ["Read the structures", "Unlabelled corners and line ends stand for carbons. Add enough hydrogens to give each carbon four bonds. A pair of parallel lines is a double bond. Equivalent groups can share a single signal."],
    ["Try a different magnet", "Switch between 200, 400 and 600 MHz. Chemical shifts in ppm stay fixed. The same splitting in hertz spans fewer ppm at higher field."],
    ["What is simulated", "These are idealised first-order proton spectra with rounded teaching values. The game supplies a shortlist of possible substances. Real mixtures, strong coupling, exchange, impurities and instrument noise can make identification much harder."],
  ],
});

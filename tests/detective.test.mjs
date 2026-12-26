import test from "node:test";
import assert from "node:assert/strict";
import { run, still } from "../labs/index.js";
import { samples } from "../labs/parts/samples.js";
import { detail } from "../labs/parts/spectrum.js";
import { structure } from "../labs/parts/structures.js";

// Identify the unknown by the shifts a player sees, without reading the answer.
const shifts = groups => groups.map(g => g.ppm.toFixed(2)).join();
function identify({ groups, options }) {
  const match = samples.find(s => shifts(s.groups) === shifts(groups));
  assert.ok(match);
  const ids = options.map(s => s.id);
  assert.equal(new Set(ids).size, 4);
  const index = ids.indexOf(match.id);
  assert.notEqual(index, -1);
  return index;
}

function play(game) {
  const deal = [];
  for (let round = 1; round <= 5; round++) {
    const frame = game.frame;
    assert.equal(frame.round, round);
    assert.equal(frame.finished, false);
    assert.equal(frame.answer, null);
    assert.equal(frame.hint, null);
    assert.equal(frame.choice, null);
    const index = identify(frame);
    game.act("choose", index);
    game.act("submit");
    const id = game.frame.answer.id;
    assert.equal(id, frame.options[index].id);
    assert.equal(game.readings.score, round * 100);
    deal.push({ id, choices: frame.options.map(s => s.id) });
    game.act("next");
  }
  assert.equal(game.frame.finished, true);
  assert.equal(game.frame.results.length, 5);
  assert.equal(new Set(deal.map(r => r.id)).size, 5);
  return deal;
}

test("a seed reproduces the five different unknowns, choices and next game", () => {
  const newGame = () => run("nmr", {}, { seed: 213 });
  const first = newGame();
  const second = newGame();
  const deal = play(first);
  assert.deepEqual(play(second), deal);
  assert.notDeepEqual(play(run("nmr", {}, { seed: 87 })), deal);
  for (const game of [first, second]) {
    game.act("again");
    assert.equal(game.readings.score, 0);
    assert.deepEqual(game.frame.results, []);
  }
  const replay = play(first);
  assert.notDeepEqual(replay.map(r => r.id), deal.map(r => r.id));
  assert.deepEqual(play(second), replay);
});

test("only a confirmed choice counts, and its hint penalty applies once", () => {
  const game = run("nmr", {}, { seed: 41 });
  const initial = game.frame;
  game.advance(10);
  game.seek(50);
  for (const index of [-1, 0.5, initial.options.length]) game.act("choose", index);
  game.act("submit");
  game.act("next");
  assert.deepEqual(game.frame, initial);

  const correct = identify(initial);
  game.act("choose", (correct + 1) % initial.options.length);
  game.act("next");
  assert.equal(game.frame.round, 1);
  game.act("hint");
  game.act("hint");
  assert.equal(game.frame.hint, initial.options[correct].hint);
  game.act("choose", correct);
  game.act("submit");
  assert.equal(game.frame.result.correct, true);
  assert.equal(game.frame.score, 75);
  const marked = game.frame;
  game.act("choose", (correct + 1) % initial.options.length);
  game.act("submit");
  assert.deepEqual(game.frame, marked);

  game.act("next");
  game.act("next");
  assert.equal(game.frame.round, 2);
  assert.equal(game.frame.hint, null);
  const right = identify(game.frame);
  const wrong = (right + 1) % game.frame.options.length;
  game.act("choose", wrong);
  game.act("submit");
  game.act("hint");
  assert.equal(game.frame.hint, null);
  assert.equal(game.frame.result.correct, false);
  assert.equal(game.frame.result.guess, game.frame.options[wrong].name);
  assert.equal(game.frame.answer.id, game.frame.options[right].id);
  assert.equal(game.frame.score, 75);
  game.act("next");
  game.act("choose", identify(game.frame));
  game.act("submit");
  assert.equal(game.frame.score, 175);
});

test("inspecting groups or changing the spectrometer preserves a pending answer", () => {
  const game = run("nmr", {}, { seed: 72 });
  game.act("choose", identify(game.frame));
  game.act("hint");
  const { groups } = game.frame;
  for (const [i, group] of groups.entries()) {
    game.act("inspect", i);
    assert.equal(game.readings.shift_ppm, group.ppm);
    assert.equal(game.readings.protons, group.h);
    assert.equal(game.readings.coupling_Hz, group.j);
  }
  const before = game.frame;
  for (const i of [-1, 0.5, groups.length]) game.act("inspect", i);
  for (const mhz of [200, 600, 400]) {
    game.set({ mhz, integrals: mhz === 400 ? "on" : "off" });
    assert.equal(game.params.mhz, mhz);
    assert.deepEqual(game.frame, before);
  }
  game.act("submit");
  assert.equal(game.frame.result.points, 75);
});

function validSvg(svg) {
  assert.match(svg, /^<svg\b[\s\S]*<(?:path|polyline)\b[\s\S]*<\/svg>$/);
  assert.doesNotMatch(svg, /NaN|undefined|Infinity|\b(?:width|height|r)="-/);
}

test("the spectra, molecule choices and signal close-ups draw finite SVG", () => {
  for (const sample of samples) validSvg(structure(sample.id));
  for (const mhz of [200, 400, 600]) {
    for (const sample of samples) {
      for (const group of sample.groups) validSvg(detail(group, mhz));
    }
    for (const [width, theme] of [[320, "dark"], [960, "light"]]) {
      const render = integrals => still("nmr", { params: { mhz, integrals }, width, height: 300, theme, seed: 42 });
      const on = render("on");
      const off = render("off");
      validSvg(on);
      validSvg(off);
      assert.notEqual(on, off);
    }
  }
});

import assert from "node:assert/strict";
import test from "node:test";
import { run, still } from "../labs/index.js";
import lab from "../labs/nmr.js";
import { ratioKeys } from "../labs/parts/ratios.js";
import { read } from "../labs/kit/given.js";

// Use only the inspector readings. Try the two cards in display order,
// multiplying their proton counts by each possible number of molar parts.
function solve(game) {
  const { options, groups } = game.frame;
  const key = (shift, j, area) => [shift.toFixed(2), j.toFixed(1), area].join("/");
  const observed = groups.map((_, i) => {
    game.act("inspect", i);
    const { shift_ppm, coupling_Hz, area, protons } = game.readings;
    if (game.frame.relative) assert.equal(protons, null);
    return key(shift_ppm, coupling_Hz, area);
  }).sort().join();
  const matches = [];
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
    for (const ratio of ratioKeys) {
      const parts = ratio.split(":").map(Number);
      const expected = [i, j].flatMap((card, k) =>
        options[card].groups.map(g => key(g.ppm, g.j, g.h * parts[k])));
      if (expected.sort().join() === observed) matches.push({ i, j, ratio });
    }
  }
  assert.equal(matches.length, 1);
  return matches[0];
}

test("all families support five different contrasts and grading in either click order", () => {
  const seen = new Set();
  for (const [family] of lab.params.family.options) {
    const game = run("nmr", { family, mode: "ratio" }, { seed: 17 });
    if (family === "all") assert.equal(game.frame.total, 11025);
    const contrasts = new Set();
    for (let round = 1; round <= 5; round++) {
      assert.equal(game.frame.ratio, null);
      assert.equal(game.frame.estimate, null);
      assert.equal(game.frame.examples, null);
      assert.equal(game.frame.source, null);
      const { i, j, ratio } = solve(game);
      seen.add(ratio);
      contrasts.add(ratio.split(":").sort().join(":"));
      const [first, second] = round % 2 ? [j, i] : [i, j];
      game.act("choose", first);
      game.act("ratio", ratio);
      assert.equal(game.frame.estimate, null);
      game.act("choose", second);
      game.act("ratio", ratio);
      game.act("submit");
      const { score, answers, examples, options, result } = game.frame;
      assert.ok(result.correct);
      assert.equal(score, 100 * round);
      assert.equal(game.frame.ratio, ratio);
      assert.deepEqual(answers, [options[i], options[j]]);
      assert.equal(examples.map(g => g.weight).join(":"), ratio);
      for (const index of [i, j]) {
        game.act("isolate", index);
        const { groups, source, sourceIndex, focus } = game.frame;
        assert.equal(source, options[index]);
        assert.equal(source.groups[sourceIndex].ppm, groups[focus].ppm);
        assert.equal(game.readings.area, source.groups[sourceIndex].h * groups[focus].weight);
      }
      game.act("next");
    }
    assert.equal(contrasts.size, 5);
    assert.equal(game.frame.finished, true);
    game.act("again");
    assert.equal(game.frame.score, 0);
    assert.equal(game.frame.isolated, null);
  }
  assert.deepEqual(seen, new Set(ratioKeys));
});

test("ratio mode locks the mixture, clears stale estimates and grades partial credit once", () => {
  for (const hint of [false, true]) for (const outcome of ["wrong pair", "wrong ratio", "correct"]) {
    const game = run("nmr", { mode: "ratio" }, { seed: 5 });
    const { i, j, ratio } = solve(game);
    const wrong = ratioKeys.find(key => key !== ratio);
    const other = [0, 1, 2, 3].find(k => k !== i && k !== j);
    const original = game.frame.groups;
    game.act("blend", wrong);
    assert.equal(game.frame.groups, original);
    game.act("choose", i);
    game.act("choose", j);
    for (const invalid of ["", "1:0", "7:3", 2, null]) game.act("ratio", invalid);
    game.act("submit");
    assert.equal(game.frame.result, null);
    game.act("ratio", wrong);
    game.act("choose", j);
    assert.equal(game.frame.estimate, null);
    game.act("choose", outcome === "wrong pair" ? other : j);
    if (hint) {
      game.act("hint");
      game.act("hint");
      assert.match(game.frame.hint, /Divide/);
    }
    game.act("ratio", outcome === "wrong ratio" ? wrong : ratio);
    game.set({ mhz: 200, integrals: "off" });
    game.act("submit");
    const marked = game.frame;
    const earned = outcome === "wrong pair" ? 0 : outcome === "wrong ratio" ? 50 : 100;
    assert.equal(marked.score, Math.max(0, earned - (hint ? 25 : 0)));
    assert.equal(marked.result.correct, outcome === "correct");
    game.act("ratio", wrong);
    game.act("submit");
    assert.deepEqual(game.frame, marked);
  }
});

test("practice can rebalance one tube without changing its compounds or selection", () => {
  const game = run("nmr", { mode: "mixture" }, { seed: 30 });
  const { i, j } = solve(game);
  game.act("choose", j);
  for (const key of ratioKeys) {
    game.act("blend", key);
    assert.deepEqual(solve(game), { i, j, ratio: key });
    assert.deepEqual(game.frame.selected, [j]);
    assert.equal(game.frame.relative, key !== "1:1");
  }
  game.act("choose", i);
  game.act("submit");
  game.act("blend", "1:1");
  assert.equal(game.frame.ratio, "4:1");
  assert.equal(game.frame.score, 100);
  const { options, wrong } = read(lab, "?mode=ratio&family=thioethers&seed=4");
  assert.deepEqual(wrong, []);
  assert.doesNotMatch(still("nmr", { ...options, width: 300, height: 220 }), /undefined|NaN|Infinity/);
});

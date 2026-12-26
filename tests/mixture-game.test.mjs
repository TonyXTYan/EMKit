import assert from "node:assert/strict";
import test from "node:test";
import { run, still } from "../labs/index.js";
import demo, { tubes } from "../labs/nmr.js";
import { samples } from "../labs/parts/samples.js";
import { read } from "../labs/kit/given.js";

const pairs = tubes(samples, "mixture");
const signature = groups => groups.map(g => [g.ppm, g.h, g.n, g.j].join("/")).sort().join(",");
const identity = list => list.map(s => s.id).sort().join("+");

// Work out the two correct choices using only the data shown in the inspector.
function solve({ groups, options }) {
  const matches = tubes(options, "mixture").filter(pair =>
    signature(groups) === signature(pair.flatMap(s => s.groups)));
  assert.equal(matches.length, 1);
  return matches[0].map(s => options.indexOf(s));
}

test("50 substances yield 1225 distinct unordered pairs and no self-pairs", () => {
  assert.equal(samples.length, 50);
  assert.equal(new Set(pairs.map(identity)).size, 1225);
  assert.equal(pairs.length, 1225);
  for (const [a, b] of pairs) assert.notEqual(a, b);
});

test("families restrict every answer and alternative in both five-tube modes", () => {
  for (const [family] of demo.params.family.options) {
    const inFamily = s => family === "all" || s.family === family;
    const n = samples.filter(inFamily).length;
    for (const mode of ["pure", "mixture"]) {
      const game = run("nmr", { family, mode }, { seed: 24 });
      const seen = new Set();
      for (let i = 1; i <= 5; i++) {
        const frame = game.frame;
        assert.equal(frame.total, mode === "pure" ? n : n * (n - 1) / 2);
        assert.equal(frame.round, i);
        assert.equal(frame.answers, null);
        assert.equal(frame.source, null);
        assert.deepEqual(frame.selected, []);
        assert.equal(new Set(frame.options.map(s => s.id)).size, 4);
        assert.ok(frame.options.every(inFamily));
        const pick = mode === "mixture" ? solve(frame) :
          [frame.options.findIndex(s => signature(s.groups) === signature(frame.groups))];
        for (const index of pick.reverse()) game.act("choose", index);
        game.act("submit");
        assert.equal(game.frame.score, 100 * i);
        assert.ok(game.frame.answers.every(inFamily));
        seen.add(identity(game.frame.answers));
        game.act("next");
      }
      assert.equal(seen.size, 5);
      assert.ok(game.frame.finished);
      game.act("again");
      assert.equal(game.frame.score, 0);
      assert.equal(game.frame.round, 1);
      assert.equal(game.frame.mixture, mode === "mixture");
      assert.ok(game.frame.options.every(inFamily));
    }
  }
});

test("partial choices never count and only a complete correct pair earns points", () => {
  const game = run("nmr", { mode: "mixture" }, { seed: 12 });
  for (const count of [2, 1, 0]) {
    const [a, b] = solve(game.frame);
    const [x, y] = [0, 1, 2, 3].filter(i => i !== a && i !== b);
    for (const i of [-1, 0.5, 4]) game.act("choose", i);
    game.act("choose", x);
    game.act("submit");
    assert.equal(game.frame.result, null);
    game.act("choose", x);
    assert.deepEqual(game.frame.selected, []);
    game.act("hint");
    game.act("hint");
    assert.ok(game.frame.hint);
    const picks = [count ? a : x, count === 2 ? b : y];
    for (const i of picks) game.act("choose", i);
    game.act("choose", count ? x : b);
    assert.deepEqual(game.frame.selected, picks);
    const pending = game.frame;
    game.set({ mhz: 200, integrals: "off" });
    game.act("isolate", a);
    assert.deepEqual(game.frame, pending);
    game.act("submit");
    assert.equal(game.frame.result.matches, count);
    assert.equal(game.frame.result.points, count === 2 ? 75 : 0);
    assert.equal(game.frame.score, 75);
    const marked = game.frame;
    game.act("choose", a);
    game.act("submit");
    game.act("isolate", x);
    assert.deepEqual(game.frame, marked);
    game.act("next");
  }
});

test("coincident groups keep their own assignments when isolating and recombining", () => {
  const { options, wrong } = read(demo, "?mode=mixture&family=all&seed=30&mhz=600");
  assert.deepEqual(wrong, []);
  const game = run("nmr", options.params, options);
  const first = game.frame;
  assert.equal(first.groups.length, 7);
  const picks = solve(first);
  for (const i of picks) game.act("choose", i);
  game.act("submit");
  for (const [i, group] of first.groups.entries()) {
    game.act("inspect", i);
    const owner = game.frame.source;
    assert.ok(owner.groups.includes(group));
    game.act("isolate", first.options.indexOf(owner));
    assert.equal(game.frame.groups, owner.groups);
    assert.equal(game.frame.reference, first.groups);
    assert.equal(game.frame.groups[game.frame.focus], group);
    game.act("isolate", null);
    assert.equal(game.frame.reference, null);
    assert.equal(game.frame.focus, i);
    assert.equal(game.frame.groups, first.groups);
  }
  assert.equal(game.frame.score, 100);
  assert.doesNotMatch(still("nmr", { ...options, width: 320, height: 180 }), /NaN|Infinity/);
  game.set({ family: "ethers" });
  assert.equal(game.frame.score, 0);
  assert.equal(game.frame.total, 10);
  assert.equal(game.frame.isolated, null);
  game.set({ mode: "pure" });
  assert.equal(game.frame.total, 5);
  assert.equal(game.frame.mixture, false);
});

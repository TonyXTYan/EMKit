import test from "node:test";
import assert from "node:assert/strict";
import { designs, preset, stroke, encode, decode } from "../labs/radio/web/board/board.js";
import { width, height } from "../labs/radio/web/board/fdtd.js";

test("every layout and a hand-drawn board survive a portable link", () => {
  for (const name of Object.keys(designs)) {
    const board = preset(name);
    for (const volume of [true, false]) {
      board.volume = volume;
      const link = new URL("https://example.org/EMKit/lab/pcb/");
      link.hash = "board=" + encodeURIComponent(encode(board));
      assert.deepEqual(decode(decodeURIComponent(link.hash.slice(7))), board);
    }
  }
  const b = preset("empty");
  stroke(b.metal, [2,4], [13,4], 0, 1);
  assert.equal(b.metal.reduce((x,y) => x+y), 12);
  stroke(b.metal, [0,0], [0,0], 2, 1);
  assert.equal(b.metal.reduce((x,y) => x+y), 21);
  stroke(b.metal, [0,0], [0,0], 2, 0);
  assert.equal(b.metal.reduce((x,y) => x+y), 12);
  b.metal[width * height - 1] = 1;
  b.feed = [width - 1, height - 1];
  assert.deepEqual(decode(encode(b)), b);
});

test("invalid files cannot drive the field worker", () => {
  const board = JSON.parse(encode(preset()));
  for (const patch of [
    {version: 0}, {id: "not-a-design"}, {metal: ""}, {probe: [0,0]},
    {feed: [width,0]}, {er: 0}, {er: null}, {frequency: "2"}, {ground: 1},
    {level: -1}, {volume: 2}, {layers: 1.2}, {pulse: "true"}
  ]) assert.throws(() => decode(JSON.stringify({...board,...patch})));
  assert.throws(() => decode(" ".repeat(4097)));
});

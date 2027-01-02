import assert from "node:assert/strict";
import test from "node:test";
import lab from "../labs/spin-echo.js";
import { component } from "../labs/kit/slide.js";
import { alone, ready, slide } from "../labs/tools/slides.mjs";
import vm from "node:vm";

const box = { width: 88, height: 64 };
const texts = svg => [...svg.matchAll(/<text [^>]*>([^<]*)</g)].map(it => it[1]);

test("LaTeX has every word of the spin echo slide, and each has its place", () => {
  const it = component(lab);
  const tex = slide(lab);
  for (const { say, seconds, ...step } of lab.slide.steps) {
    const values = { look: "deck", ...lab.slide.at, ...step };
    assert.deepEqual(texts(it.svg(values, box)), []);
    const places = it.anchors(values, box);
    assert.deepEqual(Object.keys(places), Object.keys(lab.slide.words));
    for (const [name, [x, y, clear]] of Object.entries(places)) {
      assert.ok(clear > 0 && x >= 0 && x <= box.width && y >= 0 && y <= box.height, name);
      assert.ok(tex.includes(`{spin-echo}{${name}}{`));
    }
  }
});

test("without look=deck the picture keeps its words", () => {
  const words = texts(component(lab).svg({ time: 20 }, box));
  assert.ok(words.includes("Echo") && words.includes("20 ms"));
});

test("a lab with a slide runs as one plain script with nothing else", () => {
  assert.deepEqual(ready.map(({ name }) => name), ["spin-echo"]);
  const found = {};
  vm.runInNewContext(alone(lab), { TeXCast: { component: (name, it) => { found[name] = it; } } });
  const values = { look: "deck", ...lab.slide.at, time: 200 };
  assert.equal(found["emkit-spin-echo"].svg(values, box), component(lab).svg(values, box));
});

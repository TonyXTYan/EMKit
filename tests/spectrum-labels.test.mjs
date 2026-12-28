import assert from "node:assert/strict";
import test from "node:test";
import { Recorder, themes } from "../labs/kit/draw.js";
import { drawSpectrum, pickPeak } from "../labs/parts/spectrum.js";

// Exercise the same drawing and pointer handlers as the lab, without a game.
// Distinct multiplicities let us check which contribution a tap selects.
function render(shifts, w) {
  const groups = shifts.map((ppm, n) => ({ ppm, n, h: 1, j: n ? 7 : 0 }));
  const state = { w, h: 190, theme: themes.dark, params: { mhz: 400, integrals: "on" }, frame: { groups, focus: 0 } };
  const view = {
    act(name, i) {
      assert.equal(name, "inspect");
      state.frame.focus = i;
    },
  };
  const labels = [];
  const c = new Recorder();
  c.fillText = (text, x, y) => {
    if (text.includes(".") && y < 25) labels.push({ text, x, y, width: c.measureText(text).width });
  };
  drawSpectrum(c, state);
  labels.sort((a, b) => a.x - b.x);
  return { state, view, labels };
}

test("one to seven clustered signals have separate, tappable labels inside the plot", () => {
  for (const w of [270, 320, 400, 960]) {
    for (const ppm of [1.05, 8.06]) {
      for (let n = 1; n <= 7; n++) {
        const shifts = Array.from({ length: n }, (_, i) => ppm - 0.01 * Math.floor(i / 2));
        const { state, view, labels } = render(shifts, w);
        assert.equal(labels.length, n);
        let last = 0;
        for (const [i, label] of labels.entries()) {
          assert.equal(label.text, shifts[i].toFixed(2));
          assert.ok(label.x - label.width / 2 > last);
          last = label.x + label.width / 2;
          assert.ok(last < w);
          pickPeak.down(label, state, view);
          assert.equal(state.frame.groups[state.frame.focus].n, i);
        }
      }
    }
  }
});

test("plot taps use true chemical shifts and the arrow keys step through coincident groups", () => {
  const { state, view, labels } = render([4.10, 1.25, 1.25], 320);
  // The midpoint between two identical shifts is their original position.
  const centre = { x: (labels[1].x + labels[2].x) / 2, y: 100 };
  pickPeak.down(centre, state, view);
  assert.equal(state.frame.focus, 1);
  pickPeak.key("ArrowRight", state, view);
  assert.equal(state.frame.focus, 2);
  pickPeak.move(centre, state, view);
  assert.equal(state.frame.focus, 2);
  pickPeak.key("ArrowRight", state, view);
  assert.equal(state.frame.focus, 0);
  pickPeak.key("ArrowLeft", state, view);
  assert.equal(state.frame.focus, 2);
});


test("spectrum includes physical axes and normalised ticks in both light and high contrast",()=>{
  for(const theme of [themes.light,themes.dark,themes.contrast]){
    const state={w:400,h:190,theme,params:{mhz:400,integrals:"on"},frame:{groups:[{ppm:1.25,n:0,h:1,j:0}],focus:0}};
    const labels=[];const recorder=new Recorder();recorder.fillText=(text,x,y)=>labels.push({text,x,y});
    drawSpectrum(recorder,state);
    for(const text of ["Relative intensity","Chemical shift δ (ppm)","0","0.5","1"])assert.ok(labels.some(row=>row.text===text),text);
  }
});

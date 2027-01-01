import test from "node:test";
import assert from "node:assert/strict";
import lab from "../labs/spin-echo.js";
import { compareAt, explicitSequence, initialSequence, seekCheckpoint, sequence, observeSequence, performSequenceAction } from "../labs/parts/sequence.js";
import { challenges } from "../labs/parts/challenges.js";
import { signed } from "../labs/kit/draw.js";
import { read } from "../labs/kit/given.js";
import { readLink } from "../labs/sharing.js";
import { sample } from "../js/nmr.js";
import { Run } from "../labs/kit/run.js";
import { still } from "../labs/kit/still.js";

test("the same packets, trails and signal after playback, a jump or a rewind", () => {
  const run = new Run(lab);
  assert.equal(run.params.echo, true, "the library default keeps its existing spin echo behaviour");
  run.seek(0.1); // Rounding the oldest trail point must never put it before excitation.
  assert.equal(run.readings.time_ms, 0.1);
  run.reset();
  for (let i = 0; i < 17; i++) run.advance(9);
  const played = run.frame;
  run.seek(run.end);
  run.seek(153);
  assert.deepEqual(run.frame, played);
  const direct = new Run(lab);
  direct.seek(153);
  assert.deepEqual(direct.frame, played);
});

test("the first spin-echo sequence exposes the pulse window and returns at twice the delay", () => {
  const run = new Run(lab, { echo: false });
  assert.equal(run.params.flip, 90);
  assert.equal(run.params.echo, false);
  run.seek(81.375);
  const before = run.readings;
  run.set({ echo: true, tau: run.t });
  assert.equal(run.params.tau, 81.375);
  assert.equal(run.frame.pulse.y, -before.y);
  run.seek(2 * run.params.tau);
  assert.equal(run.readings.x, run.readings.echo);
  assert.equal(run.readings.time_ms, 2 * run.params.tau);
});

test("every preset and both ends of every slider produce finite readings", () => {
  const cases = Object.values(lab.presets);
  for (const [key, p] of Object.entries(lab.params)) {
    if (p.kind === "range") cases.push({ [key]: p.min }, { [key]: p.max });
  }
  for (const params of cases) {
    const run = new Run(lab, params);
    for (const [key, value] of Object.entries(params)) assert.equal(run.params[key], value);
    run.seek(2 * run.params.tau);
    const { echo, ...readings } = run.readings;
    assert.ok(Object.values(readings).every(Number.isFinite), JSON.stringify(params));
    assert.ok(run.params.echo ? Number.isFinite(echo) : echo === null);
    assert.doesNotMatch(JSON.stringify(lab.tell(run.frame, run.params)), /NaN|Infinity|undefined/);
  }
});

test("changing sequence at the echo updates the trace and readings in place", () => {
  const run = new Run(lab, { echo: true, tau: 80, flip: 90, spread: 8, t2: 320 });
  run.seek(160);
  assert.equal(run.readings.echo, Math.exp(-0.5));
  assert.equal(run.readings.x, run.readings.echo);
  assert.equal(run.set({ echo: false }), "kept");
  assert.equal(run.t, 160);
  assert.ok(run.readings.transverse < 1e-12);
  assert.equal(run.readings.echo, null);
  assert.deepEqual(run.frame.trace[320], run.frame.net);
  assert.equal(lab.params.tau.off(run.params), true);
  run.set({ echo: true });
  assert.equal(run.readings.echo, Math.exp(-0.5));
});

test("a hand-fired pulse acts immediately, even between trace samples", () => {
  for (const tau of [25, 81.375, 175]) {
    const run = new Run(lab, { echo: false, offset: 3, channel: "y" });
    run.seek(tau);
    const before = run.readings;
    run.set({ echo: true, tau: run.t });
    assert.equal(run.params.tau, tau);
    assert.equal(run.frame.pulse.y, -before.y);
    assert.equal(run.readings.y, -before.y);
    assert.equal(run.readings.z, -before.z);
    run.seek(2 * tau);
    assert.equal(run.readings.y, 0);
    assert.equal(run.readings.x, run.readings.echo);
  }
});

test("switching receiver changes the displayed component without disturbing the sample", () => {
  const run = new Run(lab);
  run.seek(20);
  const before = run.readings;
  const chart = () => still(lab, { picture: "chart", params: run.params, time: run.t });
  const x = chart();
  assert.equal(run.set({ channel: "y" }), "look");
  assert.deepEqual(run.readings, before);
  assert.ok(lab.tell(run.frame, run.params).rows.some(([name, value]) =>
    name.includes("Mᵧ") && value === signed(before.y, 3)));
  assert.notEqual(chart(), x);
});

test("an embed address separates experiment settings from display options", () => {
  const { options, parts, wrong } = read(lab,
    "?echo=false&spread=3.5&offset=-12&channel=y&time=80&picture=chart&theme=dark&play=0&controls=off");
  assert.deepEqual(wrong, []);
  assert.deepEqual(parts, { controls: false });
  assert.deepEqual(options, {
    params: { echo: false, spread: 3.5, offset: -12, channel: "y" },
    time: 80, picture: "chart", theme: "dark", play: false,
  });
  assert.match(still(lab, options), /^<svg/);
});

test("all three pulse challenges start unsolved, admit a solution and reject near misses", () => {
  const cases = [
    [{ tau: 120 }, [{ tau: 119 }, { echo: false }, { flip: 180 }, { spread: 0 }]],
    [{ flip: 90, t2: 510 }, [{ t2: 500 }, { flip: 60 }, { echo: false }, { tau: 91 }]],
    [{ spread: 0, offset: 0 }, [{ offset: 5 }, { spread: 1 }, { t2: 280 }, { echo: true }]],
  ];
  assert.equal(challenges.length, cases.length);
  challenges.forEach((task, i) => {
    const run = new Run(lab, task.settings);
    run.seek(task.time);
    assert.equal(task.test(run.params), false, task.title);
    const [solution, misses] = cases[i];
    run.set(solution);
    assert.equal(task.test(run.params), true, task.title);
    for (const miss of misses) assert.equal(task.test({ ...run.params, ...miss }), false, JSON.stringify(miss));
  });
});

test("Home resets the turn without changing the From above toggle", () => {
  let camera = { yaw: 1, pitch: 1, above: 1 };
  const view = { look: options => Object.assign(camera, options) };
  assert.equal(lab.pictures.stage.hand.key("Home", {}, view), true);
  assert.deepEqual(camera, { yaw: null, pitch: null, above: 1 });
});

test("the receiver and both pulse markers stay legible on narrow traces", () => {
  for (const tau of [25, 175]) {
    const svg = still(lab, { width: 270, height: 110, picture: "chart", params: { echo: true, tau } });
    assert.match(svg, />Receiver Mₓ<\/text>/);
    assert.match(svg, />Envelope<\/text>/);
    const labels = [...svg.matchAll(/<text x="([^"]+)" y="([^"]+)"[^>]*?text-anchor="([^"]+)"[^>]*>([^<]+)<\/text>/g)];
    const get = name => labels.find(item => item[4] === name);
    assert.notEqual(get("Receiver Mₓ")[2], get("180°")[2]);
    if (tau === 25) {
      assert.equal(get("180°")[3], "end");
      assert.equal(get("Echo")[3], "start");
    }
  }
});

test("stage and chart have finite geometry on narrow and wide pages in both themes", () => {
  for (const theme of ["dark", "light"]) {
    for (const picture of ["stage", "chart"]) {
      for (const width of [320, 960]) {
        const height = picture === "chart" ? 180 : 440;
        for (const params of Object.values(lab.presets)) {
          const time = width === 320 ? 20 : 2 * params.tau;
          const svg = still(lab, { theme, picture, width, height, params, time });
          assert.match(svg, /<path d="M/);
          assert.doesNotMatch(svg, /NaN|undefined|Infinity|\b(?:width|height|r)="-/);
        }
      }
    }
  }
});


test("the guide follows a scheduled or hand-timed pulse on both sides of the echo, even on a rewind", () => {
  const at = (t, echo, change = {}) => sequence({ tau: 62.25, flip: 90, echo, spread: 5, ...change }, t, true, lab.params.tau);
  assert.equal(at(24.99, false).waiting, true);
  for (const t of [25, 70.5, 175]) assert.equal(at(t, false).action, "Fire 180° pulse");
  assert.ok(at(175.01, false).missed);
  assert.equal(at(124.5, true).phase, "Echo time");
  assert.equal(at(125, true).phase, "After the echo");
  assert.equal(at(62.25, true).phase, "Refocusing");
  assert.equal(at(1, true).phase, "Before the pulse");
  assert.match(at(1, true).message, /62[.]25 ms.+124[.]5 ms/);
  assert.match(at(65, true, { flip: 180 }).message, /no transverse signal/);
  assert.match(at(200, true, { spread: 0 }).message, /same frequency/);
});


test("guide reacts to playing changes without a new frame and clears held-time restart", () => {
  const heard = {}, seen = [], log = [];
  const view = { params: { echo: false, tau: 62.25, flip: 90, spread: 5 }, t: 10, playing: true,
    on(name, f) { heard[name] = f; }, pause() { this.playing = false; log.push("pause"); heard.play?.(); },
    play() { this.playing = true; heard.play?.(); }, probe(value) { log.push(["probe", value]); },
    reset() { log.push("reset"); }, seek(value) { this.t = value; log.push(["seek", value]); } };
  observeSequence(view, lab.params.tau, state => seen.push(state));
  assert.equal(seen.at(-1).waiting, true);
  view.pause();
  assert.equal(seen.at(-1).waiting, false);
  assert.equal(seen.at(-1).action, "Start free evolution");
  performSequenceAction(view, lab.params.tau);
  assert.equal(seen.at(-1).waiting, true);
  view.t = 200;
  log.length = 0;
  performSequenceAction(view, lab.params.tau);
  assert.deepEqual(log, [["probe", null], "pause", "reset", ["seek", 0]]);
  assert.equal(view.t, 0);
});

test("appearance-only links keep fresh guided starts and restored experiment settings", () => {
  for (const search of ["", "?appearance=dark", "?appearance=light&canvas=dark&panel=left&experience=academic", "?theme=light"]) {
    const { options } = readLink(lab, search);
    assert.equal(explicitSequence(options), false, search);
    const first = initialSequence(options);
    assert.equal(first.guided, true);
    assert.equal(first.config.params.echo, false);
    assert.equal(first.config.play, false);
    const saved = { ...new Run(lab).params, tau: 62.25 };
    const restored = initialSequence(options, saved);
    assert.equal(restored.guided, false);
    assert.deepEqual(restored.config.params, saved);
  }
  for (const search of ["?time=0", "?play=off", "?p.echo=true", "?spread=12", "?yaw=12"]) {
    const { options } = readLink(lab, search);
    assert.equal(explicitSequence(options), true, search);
    const restored = initialSequence(options, { echo: false, tau: 125 });
    assert.equal(restored.guided, false);
    assert.deepEqual(restored.config, options);
  }
});

test("0, tau and 2tau checkpoint controls pause and clear held probes without changing pulse parameters", () => {
  const params = { ...new Run(lab).params, tau: 81.375, echo: false };
  const log = [];
  const view = { params, probe(t) { log.push(["probe", t]); }, pause() { log.push("pause"); },
    seek(t) { this.t = t; log.push(["seek", t]); } };
  for (const i of [0, 1, 2]) {
    log.length = 0;
    seekCheckpoint(view, i);
    assert.deepEqual(log, [["probe", null], "pause", ["seek", i * params.tau]]);
    assert.equal(view.params, params);
    assert.equal(view.params.echo, false);
  }
});

test("the comparison uses identical parameters and exact clocks, changing only the 180 degree pulse", () => {
  for (const tau of [25, 81.375, 175]) {
    const params = { ...new Run(lab).params, tau };
    for (const changed of [params, { ...params, flip: 180 }, { ...params, spread: 0 }]) {
      const run = new Run(lab, changed);
      assert.equal(compareAt(changed, tau / 2).current, compareAt(changed, tau / 2).free);
      const t = 2 * tau;
      run.seek(t);
      const compared = compareAt(changed, t);
      assert.equal(compared.current, run.frame.net.transverse);
      assert.equal(compared.free, sample({ ...changed, echo: false }, t).transverse);
      assert.ok(compared.current >= compared.free);
      if (changed.flip === 90 && changed.spread > 0) assert.ok(compared.current > compared.free);
      for (const i of [0, 50, 400, 800]) assert.equal(run.frame.freeTrace[i], sample({ ...changed, echo: false }, i / 2).transverse);
    }
  }
});

test("wide spin trace has a labeled phase fan and free-decay reference; narrow trace retains receiver labels", () => {
  for (const theme of ["light", "dark"]) {
    const wide = still(lab, { width: 1000, height: 780, theme, params: { echo: true }, time: 200 });
    assert.match(wide, />Phase fan · xy<\/text>/);
    assert.match(wide, />Free decay<\/text>/);
    assert.doesNotMatch(wide, /NaN|undefined|Infinity/);
    const narrow = still(lab, { picture: "chart", width: 270, height: 110, theme, params: { echo: true }, time: 200 });
    assert.match(narrow, />Receiver Mₓ<\/text>/);
    assert.match(narrow, />Envelope<\/text>/);
    assert.doesNotMatch(narrow, />Free decay<\/text>/);
    assert.doesNotMatch(narrow, /NaN|undefined|Infinity/);
  }
});

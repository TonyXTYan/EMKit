import assert from "node:assert/strict";
import test from "node:test";
import { demos, run } from "../labs/index.js";
import { defaults } from "../labs/kit/define.js";
import { read } from "../labs/kit/given.js";
import { Turntable } from "../labs/kit/pictures.js";
import { ratioKeys } from "../labs/parts/ratios.js";
import { asJavaScript, decode, encode, readLink, snapshot } from "../labs/sharing.js";

const [game, echo] = demos;

test("empty settings restore defaults and only changes survive as query parameters", () => {
  for (const d of demos) {
    assert.deepEqual(decode(d, ""), { params: defaults(d) });
    assert.equal(encode(d, decode(d, "?")), "");
  }
  const input = "echo = false, p.tau = 81.375,\nchannel=y\r\nspread=5;seed=0";
  const options = decode(echo, input);
  assert.deepEqual(options, { params: { ...defaults(echo), echo: false, tau: 81.375, channel: "y" }, seed: 0 });
  const query = encode(echo, options);
  assert.equal(query, "p.echo=false&p.tau=81.375&p.channel=y&seed=0");
  assert.deepEqual(decode(echo, "?" + query), options);
  assert.equal(encode(echo, { ...echo.pictures.stage.home(), speed: 1, above: 0 }), "");
  assert.equal(encode(echo, { time: 0, play: false }), "time=0&play=off");
  assert.equal(encode(game, decode(game, "mode=mixture&blend=1%3A1")), "p.mode=mixture");
});

test("a manual edit rejects unknown, duplicate, malformed or unsupported values without clamping", () => {
  const both = ["missing", "seed=", "=0", "seed=0=1", "p.seed=1", "seed=1&&seed=2", "seed=1,",
    "bad%0=10", "p.__proto__=1", "constructor=0", "seed=-1", "seed=4294967296", "seed=2.5",
    "seed=Infinity", "seed=0x12", "seed=1e999", "seed=1&seed=1"];
  const cases = [
    [game, ["family=salts", "mhz=450", "mode=pure&blend=1:1", "mode=ratio&blend=2:1",
      "mode=mixture&blend=5:4", "blend=1:1", "p.mode=ratio&mode=pure", "time=0", "speed=2", "yaw=20"]],
    [echo, ["p.flip=181", "flip=10&%70.flip=40", "p.echo=maybe", "offset=NaN", "tau=24.9", "p.flip=%20",
      "time=-1", "time=400.01", "play=perhaps", "speed=0", "speed=11", "p.time=2",
      "pitch=78", "pitch=-78", "yaw=NaN", "above=2", "blend=1:1"]],
  ];
  for (const [d, invalid] of cases) for (const text of [...both, ...invalid]) {
    assert.throws(() => decode(d, text), e => e instanceof SyntaxError || e instanceof RangeError, text);
  }
});

test("a shared game deals the same compounds and practice amounts without giving away any answers", () => {
  for (const mode of ["pure", "mixture", "ratio"]) {
    for (const ratio of mode === "mixture" ? ratioKeys : [null]) {
      const original = run(game.name, { mode, family: "esters", mhz: 600, integrals: "off" }, { seed: 0xffffffff });
      if (ratio) original.act("blend", ratio);
      const dealt = original.frame;
      for (let i = 0; i < (mode === "pure" ? 1 : 2); i++) original.act("choose", i);
      if (mode === "ratio") original.act("ratio", "2:1");
      original.act("submit");
      assert.ok(original.frame.answers);
      const saved = snapshot({ demo: game, params: original.params, seed: original.sample, shown: { frame: original.frame } });
      assert.deepEqual(saved, { params: original.params, seed: 0xffffffff, ...(ratio && { blend: ratio }) });
      const query = encode(game, saved);
      const options = decode(game, query);
      assert.deepEqual(options, saved);
      const replay = run(game.name, options.params, options);
      if (options.blend) replay.act("blend", options.blend);
      assert.deepEqual(replay.frame.groups, dealt.groups);
      assert.deepEqual(replay.frame.options, dealt.options);
      assert.equal(replay.frame.answers, null);
      assert.equal(replay.frame.score, 0);
    }
  }
});

test("the clock, hand-fired pulse and camera survive a round trip, including both pitch limits", () => {
  const experiment = run(echo.name, { tau: 81.375, spread: 0, offset: -38.5 }, { seed: 17 });
  experiment.seek(162.75);
  const table = new Turntable(echo.pictures.stage);
  table.angles(echo.pictures.stage.home());
  table.goal = 1;
  table.advance(0.2);
  for (const dy of [-9, 9]) {
    table.pitch = dy < 0 ? table.low : table.high;
    table.yaw = dy + 0.123456789;
    const saved = snapshot({ demo: echo, params: experiment.params, seed: experiment.sample, main: { table },
      t: experiment.t, playing: dy > 0, speed: 0.25 });
    const query = encode(echo, saved);
    for (const { params, time, play, speed, pitch, yaw, above, seed } of [decode(echo, query), readLink(echo, query).options]) {
      assert.equal(seed, 17);
      assert.equal(time, 162.75);
      assert.equal(play, dy > 0);
      assert.equal(speed, 0.25);
      assert.equal(above, 1);
      assert.ok(Math.abs(pitch - table.pitch) < 1e-14);
      assert.ok(Math.abs(yaw - table.yaw) < 1e-14);
      const replay = run(echo.name, params, { seed });
      replay.seek(time);
      assert.deepEqual(replay.readings, experiment.readings);
    }
  }
  assert.equal(decode(echo, "pitch=45&yaw=-90").yaw, -Math.PI / 2);
});

test("startup preserves legacy embeds, ignores shell controls and reports bad extras without losing the rest", () => {
  const old = "?echo=false;offset=-4&picture=chart&time=137&play=off&theme=light&controls=on&stay=on&link=off";
  const shell = "&appearance=dark&canvas=plain&panel=on&experience=1&filter=a&group=b";
  assert.deepEqual(readLink(echo, old + shell), read(echo, old));
  assert.deepEqual(readLink(game, "?p.mode=mixture&p.mhz=200&blend=2%3A3&seed=0" + shell), {
    options: { params: { mode: "mixture", mhz: 200 }, seed: 0, blend: "2:3" }, parts: {}, wrong: [],
  });
  const { options, parts, wrong } = readLink(echo,
    "?speed=-2&blend=2:1&p.unknown=1&p.flip=181&play=on&p.channel=y&p.echo=off&buttons=on");
  assert.deepEqual(options, { params: { channel: "y", echo: false }, play: true });
  assert.deepEqual(parts, { buttons: true });
  assert.equal(wrong.length, 4);
  assert.equal(readLink(game, "mode=ratio&blend=2:3").options.blend, undefined);
});

test("copied JavaScript calls mount with radians, waits to resume and applies the blend as a game action", async () => {
  for (const [d, input] of [[game, "mode=mixture&blend=3:2"], [echo, "play=on&time=81.5&yaw=90"]]) {
    const calls = [];
    const element = {};
    function mount(target, name, options) {
      assert.equal(target, element);
      assert.equal(name, d.name);
      assert.equal(options.blend, undefined);
      if (d === game) assert.equal(options.params.mode, "mixture");
      else assert.equal(options.yaw, Math.PI / 2);
      return { act: (...args) => calls.push(args), settled: async () => calls.push("ready"), play: () => calls.push("play") };
    }
    const [first, ...body] = asJavaScript(d, decode(d, input)).split("\n");
    assert.equal(first, 'import { mount } from "./labs/index.js";');
    new Function("mount", "element", body.join("\n"))(mount, element);
    await Promise.resolve();
    assert.deepEqual(calls, d === game ? [["blend", "3:2"]] : ["ready", "play"]);
  }
});


test("shared reading preferences do not change native simulation settings",()=>{
  const native=readLink(game,"?p.mhz=400&seed=42");
  const styled=readLink(game,"?p.mhz=400&seed=42&layout=plain&readingSize=160&readingMotion=reduce&debug=1");
  assert.deepEqual(styled,native);
});

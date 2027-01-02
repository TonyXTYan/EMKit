// Proton NMR in the frame of the radiofrequency drive.
import { larmorMHz, sample, spins } from "../js/nmr.js";
import { STORY, choice, define, range } from "./kit/define.js";
import { percent, signed } from "./kit/draw.js";
import { canvas } from "./kit/pictures.js";
import { drawStage, drawTrace, hand } from "./parts/spins.js";

const field = 3;
const end = 400;
// A pulse fired during playback can fall between the slider's whole milliseconds.
const ms = v => `${+v.toFixed(2)} ms`;
const hz = v => `${v} Hz`;
const start = { echo: true, flip: 90, tau: 100, spread: 5, offset: 24, t1: 800, t2: 450 };

// The trace and short trails depend only on the settings and the clock.
// A jump directly to the echo gives the same picture as a run from zero.
class Experiment {
  t = 0;
  constructor(params) { this.set(params); }
  set(params) {
    this.params = params;
    this.trace = Array.from({ length: 2 * end + 1 }, (_, i) => sample(params, i / 2));
    this.echo = params.echo ? sample(params, 2 * params.tau).transverse : null;
    // Mᵧ changes sign instantly at the second pulse, even between trace samples.
    this.pulse = params.echo ? sample(params, params.tau) : null;
    return true;
  }
  advance(by) { this.seek(this.t + by); }
  seek(t) { this.t = Math.min(end, Math.max(0, t)); }
  frame() {
    const { t, params: p, trace, echo } = this;
    const lastPulse = p.echo && t >= p.tau ? p.tau : 0;
    const span = Math.min(t - lastPulse, 8);
    const trail = Array.from({ length: 13 }, (_, i) => spins(p, Math.max(lastPulse, t - span * ((12 - i) / 12)), 33));
    return {
      t, end, trace, trail, echo, pulse: this.pulse, net: sample(p, t),
      field, frequency: larmorMHz(field),
    };
  }
}

export default define({
  name: "spin-echo",
  title: "Spin echo",
  tab: "Spin echo",
  line: "Tip a proton sample with a radio pulse. Can you bring the signal back?",
  backends: ["js"],
  compact: true,
  shape: "desk",
  params: {
    echo: choice("Pulse sequence", [[false, "Free decay"], [true, "Spin echo"]], start.echo),
    flip: range("Flip angle", [0, 180, 1], start.flip, { text: v => `${v}°` }),
    tau: range("Pulse delay τ", [25, 175, 1], start.tau, { text: ms, off: p => !p.echo }),
    spread: range("Frequency spread σ", [0, 20, 0.5], start.spread, { text: hz }),
    offset: range("Frequency offset", [-50, 50, 1], start.offset, { text: hz }),
    t2: range("Transverse decay T₂", [50, 600, 5], start.t2, { text: ms }),
    t1: range("Recovery T₁", [300, 2000, 10], start.t1, { text: ms }),
    channel: choice("Receiver", [["x", "Mₓ"], ["y", "Mᵧ"]], "x", { look: true, advanced: true }),
  },
  presets: {
    "The spin echo": start,
    "Lose the signal": { ...start, echo: false, spread: 8 },
    "Perfectly in step": { ...start, echo: false, spread: 0, offset: 0 },
    "A weak echo": { ...start, t2: 90 },
    "Inversion recovery": { ...start, echo: false, flip: 180, t1: 350 },
  },
  clock: { end, unit: "ms", step: 1, pace: () => 40, rest: 0.65 },
  scrub: { step: 1, text: ms },
  still: 20,
  simulate: params => new Experiment(params),
  pictures: {
    stage: canvas(drawStage, {
      home: () => ({ yaw: 2.58, pitch: 0.49 }), low: -1.35, high: 1.35, above: true, hand,
      label: "Blue proton packets precess about the field axis. The orange arrow shows the ensemble mean. Drag or use arrow keys to rotate. Home resets the viewing angle. Drag the trace to set the time.",
    }),
    chart: canvas(drawTrace, {
      label: "Normalised receiver signal and its envelope against time in milliseconds.",
      touch: (x, y, state) => hand.time(x, state),
    }),
  },
  readings: ({ t, net, frequency, echo }) => ({
    time_ms: t, x: net.x, y: net.y, z: net.z, transverse: net.transverse,
    larmor_MHz: frequency, echo,
  }),
  tell({ net, t, echo }, p) {
    const story = !net.transverse && (p.flip === 0 || p.flip === 180)
      ? "The arrow stays on the field axis. The receiver sees no sideways magnetisation."
      : !p.spread ? "All packets stay in step. T₂ still makes the signal fade."
      : !p.echo ? "The packets turn at different rates. Their sideways contributions cancel. Try a spin echo with the same settings."
      : t < p.tau ? "The packets are drifting apart. Watch what happens when the second pulse flips them over."
      : t < 2 * p.tau ? "The faster packets are now behind. They catch up at twice the pulse delay."
      : t === 2 * p.tau ? "The packets point the same way again. T₂ decay limits the signal that returns."
      : "The packets met again at the echo. Now they are drifting apart once more.";
    return {
      story, figure: [percent(net.transverse), "transverse magnetisation"],
      rows: [
        ["Along the field  Mz", signed(net.z, 3)],
        ["Receiver  " + (p.channel === "x" ? "Mₓ" : "Mᵧ"), signed(net[p.channel], 3)],
        ["At the echo", echo === null ? null : `${percent(echo)} at ${ms(2 * p.tau)}`],
      ],
    };
  },
  words: [STORY, "Select the signal trace to pause at any time. Drag the sphere to turn it, or use the arrow keys."],
  notes: [
    ["Why radio waves?", "A static field along +z makes proton magnetisation precess. In a 3 tesla field the free proton frequency is about 127.73 MHz. A radiofrequency (RF) pulse tips the magnetisation away from +z. We follow it in a frame rotating close to that frequency."],
    ["Spins and signal", "Each blue dot stands for a packet of protons with the same frequency. The orange arrow shows the mean magnetisation in units of its equilibrium value. The receiver measures its sideways component along x or y. The dashed envelope combines both components as √(Mₓ² + Mᵧ²). At the echo, the sideways magnetisation points along +x, so Mᵧ reads zero."],
    ["How to catch an echo", "Start with a 90° flip. After a delay τ, a 180° pulse about x reverses the phase differences. Each packet keeps turning at its own rate. At 2τ they point the same way. Decay can put the signal maximum slightly earlier. Switch to free decay to see what happens without the second pulse."],
    ["What the sliders change", "Positive offset turns clockwise as seen from +z. Spread is the standard deviation of the static offsets. T₁ sets the return of the vertical component towards one. T₂ sets how fast the sideways components fade. Shorten T₂ and look at the echo again."],
    ["What is computed", "The Bloch equations give the exact average over a Gaussian distribution of offsets for ideal, instantaneous pulses. The drawing samples 33 packets and shows up to 8 ms of their paths. At normal playback speed a second represents 40 ms. The model leaves out diffusion, coupling and noise."],
  ],
  slide: {
    height: 64,
    words: {
      x: "$x$", y: "$y$", B0: "$B_0$", sample: "$^1$H at 3\\,T", packets: "spin packets", mean: "their mean",
      Mx: "receiver, $M_x$", envelope: "envelope", "v-1": "$-1$", v0: "0", v1: "1",
      t0: "0", t100: "100", t200: "200", t300: "300", t400: "400\\,ms", pulse: "$180^\\circ$", echo: "echo",
    },
    at: { echo: true, tau: 100, offset: 24, yaw: 148 },
    steps: [
      { spread: 5, time: 20, say: "A radio pulse has tipped the spins over, and they turn together." },
      { time: 99, seconds: 4, say: "Each packet turns at its own rate. They drift apart, and the signal fades." },
      { time: 200, seconds: 4, say: "A $180^\\circ$ pulse at 100\\,ms puts the fast ones behind. At 200\\,ms all are in step again." },
    ],
    controls: { spread: { panel: true }, t2: { panel: true } },
    notes: "Drag the trace to go to any time, and the sphere to turn it. E has the spread of the frequencies and the decay.",
  },
});

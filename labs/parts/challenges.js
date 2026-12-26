// Targets are game rules. Check them against the same signal that is drawn.
import { sample } from "../../js/nmr.js";

export const challenges = [
  {
    title: "Catch the echo",
    task: "Let the packets fan out and bring them back together at 240 ms. Change the pulse delay, then check your timing.",
    time: 240,
    settings: { tau: 70 },
    test: p => p.echo && p.spread > 0 && 2 * p.tau === 240 && sample(p, 240).transverse > 0,
    hint: "Use a spin echo, a 90° flip and some frequency spread. The packets need as long to catch up as they spent drifting apart.",
    win: "The 180° pulse at 120 ms reverses the phase differences. They cancel at 240 ms.",
  },
  {
    title: "Save the signal",
    task: "Get at least 70% transverse magnetisation at a 180 ms echo. Try a different flip angle and T₂.",
    time: 180,
    settings: { flip: 35, tau: 90, t2: 120 },
    test: p => p.echo && 2 * p.tau === 180 && sample(p, 180).transverse >= 0.7,
    hint: "Keep the delay at 90 ms. A quarter turn gives the strongest start. A longer T₂ keeps more of it.",
    win: "A longer T₂ lets more magnetisation survive. The pulse alone cannot reverse this loss.",
  },
  {
    title: "Freeze the fan",
    task: "In free decay, stop every packet turning in this frame. Keep the sideways signal along +x with at least 50% magnetisation at 200 ms.",
    time: 200,
    settings: { echo: false, offset: -12, spread: 9 },
    test: p => !p.echo && !p.offset && !p.spread && sample(p, 200).x >= 0.5,
    hint: "Choose free decay, a 90° flip and zero frequency spread. Tune the mean offset to zero too.",
    win: "The whole sample turns with the frame. The transverse signal still fades because T₂ is finite.",
  },
];

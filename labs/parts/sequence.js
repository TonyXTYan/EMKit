// The clock can run backwards and a link may start on either side of the pulse.
// Work out what has happened from this frame alone, including a hand-timed fractional delay.
const ms = value => `${+value.toFixed(2)} ms`;

export function sequence({ echo, tau, flip, spread }, t, playing, { min, max }) {
  const at = ms(2 * tau);
  const silent = flip === 0 || flip === 180;
  let phase, step, action, message;
  if (echo) {
    action = "Go to echo";
    if (t < tau) {
      phase = "Before the pulse";
      step = 1;
      message = `The 180° pulse is set for ${ms(tau)}. Look for the echo at ${at}.`;
    } else if (t < 2 * tau) {
      phase = "Refocusing";
      step = 3;
      message = `The 180° pulse at ${ms(tau)} reversed the phase differences. The echo is due at ${at}.`;
    } else {
      phase = t === 2 * tau ? "Echo time" : "After the echo";
      step = 4;
      message = `The packets meet at 2τ = ${at}. T₂ decay limits the signal that returns.`;
    }
    if (spread === 0) message = `All packets have the same frequency. Increase the spread to see them separate and meet again at ${at}.`;
  } else if (t > max) {
    phase = "Pulse window passed";
    step = 2;
    action = "Restart sequence";
    message = `The window closed at ${ms(max)}. Start again or drag the trace back to an earlier time.`;
  } else if (t >= min) {
    phase = "Pulse window open";
    step = 2;
    action = "Fire 180° pulse";
    message = `Fire by ${ms(max)}. The echo will form at twice the delay you choose.`;
  } else {
    phase = playing ? "Free evolution" : "Ready to begin";
    step = t === 0 ? 0 : 1;
    action = playing ? `Pulse opens at ${ms(min)}` : "Start free evolution";
    message = `Let the packets drift apart, then fire the 180° pulse between ${min} and ${ms(max)}.`;
  }
  if (silent) message = `A ${flip}° tip leaves no transverse signal. Try 90° to see the packets fan out.`;
  return { step, phase, action, message, missed: !echo && t > max, waiting: !echo && playing && t < min };
}

/** Keep the live guide in sync even while simulation frames are paused. */
export function observeSequence(view, limits, render) {
  const refresh = () => render(sequence(view.params, view.t, view.playing, limits));
  refresh();
  view.on("frame", refresh);
  view.on("play", refresh);
}

/** A missed window must clear a held-time probe before restarting. */
export function performSequenceAction(view, { min, max }) {
  if (view.params.echo) {
    view.pause();
    view.seek(2 * view.params.tau);
  } else if (view.t > max) {
    view.probe(null);
    view.pause();
    view.reset();
    view.seek(0);
  } else if (view.t < min) {
    if (!view.playing) view.play();
  } else {
    view.set({ echo: true, tau: view.t });
  }
}

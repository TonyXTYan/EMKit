// A split lab page or a picture for an iframe. Like SRKit, the lab keeps
// settings for this tab only. Explicit links always start from clean settings.
import { mount, panel, controls, demos } from "./index.js";
import { readLink } from "./sharing.js";
import { workbench } from "./workbench.js";
import { defaults } from "./kit/define.js";
import { advanced } from "./kit/advanced.js";
import { saving } from "./kit/saving.js";
import { movable } from "./apart.js";
import { detective } from "./detective.js";
import { compareAt, explicitSequence, initialSequence, observeSequence, performSequenceAction, seekCheckpoint } from "./parts/sequence.js";
import { challenges } from "./parts/challenges.js";

const byId = id => document.getElementById(id);
const [mystery, lab] = demos;
const key = `emkit-${lab.name}`;
const requested = document.body.dataset.lab;
const initial = demos.find(d => d.name === location.hash.slice(1))?.name ?? requested;
const embedded = document.body.classList.contains("embed") || document.body.classList.contains("embedded-game");
const query = name => readLink(name, name.name === (embedded ? requested : initial) ? location.search : "");

function embed() {
  const { options, parts, wrong } = query(lab);
  for (const problem of wrong) console.warn("EMKit", problem);
  const view = mount(byId("stage"), lab.name, { buttons: parts.buttons ?? true, caption: parts.caption, ...options });
  if (options.play && options.time !== undefined && !parts.stay) view.settled().then(() => view.play());
  if (parts.controls) controls(view, byId("demo"));
  const more = byId("more");
  if (parts.advanced) {
    advanced(view, more);
    saving(view, more);
  }
  if (parts.stay && options.time !== undefined) view.probe(options.time);
  byId("link").hidden = parts.link === false;
}

// A hand-timed pulse sets the same delay as the slider. The receiver trace,
// packet motion and sequence guide all follow this one clock.
function pulses(view) {
  const section = document.createElement("section");
  section.className = "echo-sequence";
  section.setAttribute("aria-labelledby", "echo-sequence-title");
  section.innerHTML = `
    <h2 id="echo-sequence-title">Bring the signal back</h2>
    <ol class="echo-steps" aria-label="Pulse sequence">
      <li><span class="echo-step-mark">90°</span><span>Tip</span></li>
      <li><span class="echo-step-mark">τ</span><span>Drift</span></li>
      <li><span class="echo-step-mark">180°</span><span>Refocus</span></li>
      <li><span class="echo-step-mark">τ</span><span>Catch up</span></li>
      <li><span class="echo-step-mark">2τ</span><span>Echo</span></li>
    </ol>
    <div class="echo-sequence-readout"><strong id="echo-phase">Ready</strong><output id="echo-clock" aria-live="off">0 ms</output></div>
    <p class="echo-sequence-message" role="status" aria-live="polite" aria-atomic="true"></p>
    <div class="echo-checkpoints" role="group" aria-label="Pause at a checkpoint">
      <button type="button" data-checkpoint="0">Tip · 0</button>
      <button type="button" data-checkpoint="1">Pulse · τ</button>
      <button type="button" data-checkpoint="2">Echo · 2τ</button>
    </div>
    <div class="echo-comparison" role="group" aria-label="Transverse magnetisation at the current time">
      <span class="echo-comparison-title">Transverse magnetisation</span>
      <div><span data-current-label>Sequence</span><output data-current aria-live="off"></output></div>
      <div><span>Without pulse</span><output data-free aria-live="off"></output></div>
    </div>`;
  const steps = [...section.querySelectorAll(".echo-steps li")];
  const phase = section.querySelector("#echo-phase");
  const clock = section.querySelector("#echo-clock");
  const message = section.querySelector(".echo-sequence-message");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "echo-pulse-action";
  section.querySelector("h2").after(button);
  const checkpoints = [...section.querySelectorAll("[data-checkpoint]")];
  const current = section.querySelector("[data-current]");
  const currentLabel = section.querySelector("[data-current-label]");
  const free = section.querySelector("[data-free]");
  const comparison = section.querySelector(".echo-comparison");
  const percent = v => v > 0 && v < 0.0005 ? "<0.05%" : `${(100 * v).toFixed(1)}%`;
  checkpoints.forEach((node, i) => node.addEventListener("click", () => seekCheckpoint(view, i)));
  const tip = steps[0].querySelector(".echo-step-mark");
  const write = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  function refresh(state) {
    write(tip, `${view.params.flip}°`);
    write(button, state.action);
    // Keep keyboard focus on the action while the delay elapses.
    const waiting = String(state.waiting);
    if (button.getAttribute("aria-disabled") !== waiting) button.setAttribute("aria-disabled", waiting);
    write(phase, state.phase);
    write(clock, `${view.t.toFixed(1)} ms`);
    write(message, state.message);
    const tau = view.params.tau;
    for (const [i, name] of ["Excitation", "Pulse delay", "Twice the pulse delay"].entries()) {
      const time = i * tau;
      const label = `${name}: pause at ${+time.toFixed(2)} ms`;
      if (checkpoints[i].getAttribute("aria-label") !== label) {
        checkpoints[i].setAttribute("aria-label", label);
        checkpoints[i].title = `Pause at ${+time.toFixed(2)} ms; does not fire a pulse`;
      }
      const pressed = String(!view.playing && view.t === time);
      if (checkpoints[i].getAttribute("aria-pressed") !== pressed) checkpoints[i].setAttribute("aria-pressed", pressed);
    }
    write(currentLabel, view.params.echo ? "With pulse" : "Free decay");
    comparison.classList.toggle("echo-single", !view.params.echo);
    const values = compareAt(view.params, view.t);
    write(current, percent(values.current));
    write(free, percent(values.free));
    steps.forEach((step, i) => {
      const is = i < state.step ? "complete" : i > state.step ? "upcoming" : state.missed ? "missed" : "current";
      if (step.dataset.state === is) return;
      step.dataset.state = is;
      if (i === state.step) step.setAttribute("aria-current", "step");
      else step.removeAttribute("aria-current");
    });
  }
  button.addEventListener("click", () => performSequenceAction(view, lab.params.tau));
  observeSequence(view, lab.params.tau, refresh);
  return section;
}

function game(view) {
  const card = byId("task");
  const toggle = byId("challenge");
  const check = byId("check");
  const feedback = byId("feedback");
  const roundText = byId("round");
  const aim = byId("aim");
  let round = 0;
  let won = false;
  let before;
  function show() {
    const task = challenges[round];
    won = false;
    roundText.textContent = `${round + 1} / ${challenges.length}   ·   ${task.title}`;
    aim.textContent = task.task;
    check.textContent = "Check";
    feedback.textContent = "";
    view.probe(null);
    view.pause();
    view.set({ ...defaults(lab), ...task.settings });
    view.seek(task.time);
  }
  function close() {
    card.hidden = true;
    toggle.setAttribute("aria-pressed", "false");
    view.probe(null);
    view.pause();
    view.set(before.params);
    view.seek(before.t);
    if (before.probe !== null) view.probe(before.probe);
    if (before.playing) view.play();
    toggle.focus({ preventScroll: true });
  }
  toggle.addEventListener("click", () => {
    if (!card.hidden) return close();
    before = { params: view.params, t: view.t, probe: view.probing, playing: view.playing };
    round = 0;
    card.hidden = false;
    toggle.setAttribute("aria-pressed", "true");
    show();
    card.scrollIntoView({ block: "nearest" });
    check.focus({ preventScroll: true });
  });
  byId("leave").addEventListener("click", close);
  check.addEventListener("click", () => {
    if (won) return ++round === challenges.length ? close() : show();
    const task = challenges[round];
    view.pause();
    view.seek(task.time);
    won = task.test(view.params);
    feedback.textContent = won ? `Solved! ${task.win}` : task.hint;
    if (won) check.textContent = round === challenges.length - 1 ? "Finish" : "Next challenge";
  });
}

function spinEcho(options) {
  const stage = byId("echo-stage");
  let savedSettings = null;
  const explicit = explicitSequence(options);
  if (!explicit) {
    try {
      savedSettings = JSON.parse(sessionStorage.getItem(key));
    } catch { /* Storage may be unavailable for a local file. */ }
  }
  let { config, guided } = initialSequence(options, savedSettings);
  let view;
  try {
    view = mount(stage, lab.name, { buttons: true, ...config });
  } catch (error) {
    if (explicit || !(error instanceof RangeError)) throw error;
    ({ config, guided } = initialSequence(options));
    view = mount(stage, lab.name, { buttons: true, ...config });
  }
  if (guided) {
    view.pause();
    view.seek(0);
  }

  const side = byId("side");
  const column = panel(view, side, { heading: "h1", column: true, more: false });
  const title = column.querySelector(".title");
  movable(byId("echo-demo"), side, title);
  const sequence = pulses(view);
  title.after(sequence);
  column.querySelector(".controls").after(byId("challenge"), byId("task"));
  game(view);
  const time = column.querySelector('[data-param="time"]');
  time.addEventListener("input", () => view.pause());
  let saved = view.params;
  view.on("frame", () => {
    if (view.params === saved || !byId("task")?.hidden) return;
    saved = view.params;
    try { sessionStorage.setItem(key, JSON.stringify(saved)); } catch { /* No storage. */ }
  });
  return view;
}

function pages() {
  const views = new Map();
  const tools = workbench(views);
  let active;
  const activate = () => {
    const name = demos.find(d => "#" + d.name === location.hash)?.name ?? requested;
    if (active === name) return;
    views.get(active)?.pause();
    active = name;
    document.title = demos.find(d => d.name === name).title + " · EMKit";
    for (const demo of demos) {
      const on = demo.name === active;
      byId(demo.name + "-page").hidden = !on;
      const link = byId(demo.name + "-tab");
      if (on) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    const fresh = !views.has(name);
    if (fresh) {
      const { options, wrong } = query(demos.find(d => d.name === name));
      for (const problem of wrong) console.warn("EMKit", problem);
      options.theme = tools.canvas();
      views.set(name, active === mystery.name ? detective(options) : spinEcho(options));
      if (active === lab.name && options.play && options.time !== undefined) {
        const view = views.get(name);
        view.settled().then(() => { if (active === name) view.play(); });
      }
    }
    tools.show(views.get(name), fresh);
    window.scrollTo(0, 0);
  };
  byId("guide").onclick = () => {
    views.get(active).pause();
    byId(active + "-notes").showModal();
  };
  addEventListener("hashchange", activate);
  activate();
}

if (!embedded) pages();
else if (requested === lab.name) embed();
else detective(query(mystery).options);

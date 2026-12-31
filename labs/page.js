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
import { sequence } from "./parts/sequence.js";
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
    <p class="echo-eyebrow">Pulse sequence</p>
    <h2 id="echo-sequence-title">Bring the signal back</h2>
    <ol class="echo-steps" aria-label="Pulse sequence">
      <li><span class="echo-step-mark">90°</span><span>Tip</span></li>
      <li><span class="echo-step-mark">τ</span><span>Drift</span></li>
      <li><span class="echo-step-mark">180°</span><span>Refocus</span></li>
      <li><span class="echo-step-mark">τ</span><span>Catch up</span></li>
      <li><span class="echo-step-mark">2τ</span><span>Echo</span></li>
    </ol>
    <div class="echo-sequence-readout"><strong id="echo-phase">Ready</strong><output id="echo-clock" aria-live="off">0 ms</output></div>
    <p class="echo-sequence-message" role="status" aria-live="polite" aria-atomic="true"></p>`;
  const steps = [...section.querySelectorAll(".echo-steps li")];
  const phase = section.querySelector("#echo-phase");
  const clock = section.querySelector("#echo-clock");
  const message = section.querySelector(".echo-sequence-message");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "echo-pulse-action";
  section.append(button);
  const { min, max } = lab.params.tau;
  const tip = steps[0].querySelector(".echo-step-mark");
  const write = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  function refresh() {
    const state = sequence(view.params, view.t, view.playing, lab.params.tau);
    write(tip, `${view.params.flip}°`);
    write(button, state.action);
    // Keep keyboard focus on the action while the delay elapses.
    const waiting = String(state.waiting);
    if (button.getAttribute("aria-disabled") !== waiting) button.setAttribute("aria-disabled", waiting);
    write(phase, state.phase);
    write(clock, `${view.t.toFixed(1)} ms`);
    write(message, state.message);
    steps.forEach((step, i) => {
      const is = i < state.step ? "complete" : i > state.step ? "upcoming" : state.missed ? "missed" : "current";
      if (step.dataset.state === is) return;
      step.dataset.state = is;
      if (i === state.step) step.setAttribute("aria-current", "step");
      else step.removeAttribute("aria-current");
    });
  }
  button.addEventListener("click", () => {
    if (view.params.echo) {
      view.pause();
      view.seek(2 * view.params.tau);
    } else if (view.t > max) {
      view.pause();
      view.reset();
    } else if (view.t < min) {
      if (!view.playing) view.play();
    } else {
      view.set({ echo: true, tau: view.t });
    }
  });
  refresh();
  view.on("frame", refresh);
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
  const config = { buttons: true, ...options };
  let guidedStart = false;
  if (!location.search) {
    let saved = null;
    try {
      saved = JSON.parse(sessionStorage.getItem(key));
    } catch { /* Storage may be unavailable for a local file. */ }
    if (saved) config.params = saved;
    else {
      config.params = { ...config.params, echo: false };
      guidedStart = true;
    }
  }
  if (guidedStart) config.play = false;
  let view;
  try {
    view = mount(stage, lab.name, config);
  } catch (error) {
    if (location.search || !(error instanceof RangeError)) throw error;
    view = mount(stage, lab.name, { ...config, params: {} });
  }
  if (guidedStart) {
    view.pause();
    view.seek(0);
  }

  const side = byId("side");
  const column = panel(view, side, { heading: "h1", column: true, more: false });
  const title = column.querySelector(".title");
  movable(byId("echo-demo"), side, title);
  const sequence = pulses(view);
  title.after(byId("challenge"), sequence, byId("task"));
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

import { mount } from "./index.js";
import { structure } from "./parts/structures.js";
import { detail } from "./parts/spectrum.js";

const $ = id => document.getElementById(id);
const letters = "ABCD";

// The rack shows which of the five vials have been identified.
function rack({ rounds, round, results }) {
  return Array.from({ length: rounds }, (_, i) => {
    const result = results[i];
    const state = result ? (result.correct ? "right" : "miss") : i === round - 1 ? "current" : "";
    return `<svg viewBox="0 0 22 62" class="${state}" aria-hidden="true">
      <rect x="3" width="16" y="2" height="8" rx="2" fill="currentColor"/>
      <path d="M5 11V52a6 6 0 0 0 12 0V11Z" stroke="currentColor" fill="none" stroke-width="1.4"/>
      <path d="M7 33Q11 35 15 33V52a4 4 0 0 1-8 0Z" fill="currentColor"/>
      <path d="M7.6 14V29M8.5 37V51" stroke="var(--ink)" opacity=".5" stroke-width="1.5"/>
      <path d="M13 18h3M13 23h3M13 28h3" stroke="currentColor"/>
    </svg>`;
  }).join("");
}

function candidates(frame) {
  const { options, selected, answers } = frame;
  return options.map((item, i) => {
    const chosen = selected.includes(i);
    const verdict = !answers ? "" : answers.includes(item) ? "right" : chosen ? "miss" : "";
    const key = verdict === "right" ? "✓" : verdict === "miss" ? "×" : letters[i];
    const mark = verdict ? (verdict === "right" ? ", correct substance" : ", incorrect") : "";
    return `<button data-idx="${i}" class="candidate ${verdict}" aria-pressed="${chosen}"
      aria-label="${letters[i]}. ${item.name}, ${item.structure}${mark}" ${answers ? "disabled" : ""}>
      <span class="letter">${key}</span>
      <span class="name">${item.name}<span class="formula">${item.structure}</span></span>
      ${structure(item.id)}
    </button>`;
  }).join("");
}

function inspection(f, mhz) {
  const { groups, focus, source, mixture, isolated } = f;
  const group = groups[focus];
  const combined = mixture && isolated === null;
  const same = groups.filter(g => g.ppm === group.ppm);
  $("zoom").innerHTML = detail(group, mhz);
  $("sites").innerHTML = source ? structure(source.id, source.groups.indexOf(group)) : "";
  $("instruction").hidden = Boolean(mixture && source);
  $("instruction").textContent = source
    ? "Select a signal to see where its protons sit on the molecule."
    : combined ? "The blue trace adds both spectra. Inspect one proton group at a time."
      : "Select a peak to inspect its splitting and area.";
  $("shift").textContent = `${group.ppm.toFixed(2)} ppm`;
  $("coupling").textContent = group.j ? `${group.j.toFixed(1)} Hz` : "—";
  $("count").textContent = `${group.h} H`;
  $("pattern").textContent = f.splitting;
  $("assignment").textContent = source
    ? (mixture ? source.name + " · " : "") + group.label
    : same.length > 1 ? `Overlap · ${same.reduce((sum, g) => sum + g.h, 0)} H total` : "";
  $("peak").textContent = `${combined ? "Group" : "Signal"} ${focus + 1} of ${groups.length}`;
  $("prev").disabled = $("next").disabled = groups.length === 1;
  for (const b of $("isolate").children) {
    b.setAttribute("aria-pressed", String(b.value === String(isolated ?? "")));
  }
}

// Once marked, each component can be inspected on its own without changing the score.
function feedback({ result, answers, options, mixture }) {
  $("verdict").hidden = !result;
  $("isolate").hidden = !result || !mixture;
  $("isolate").replaceChildren();
  $("why").replaceChildren();
  if (!result) return;
  $("winner").textContent = result.correct ? `Correct!  +${result.points}`
    : mixture ? `${result.matches} of 2 matched` : `It was ${result.name}.`;
  $("winner").className = result.correct ? "right" : "miss";
  if (mixture) {
    $("isolate").innerHTML = '<button value="">Both</button>' +
      answers.map(s => `<button value="${options.indexOf(s)}">${s.name}</button>`).join("");
  }
  for (const s of answers) {
    const p = document.createElement("p");
    if (mixture) {
      const title = document.createElement("strong");
      title.textContent = s.name + " · ";
      p.append(title);
    }
    p.append(s.why);
    $("why").append(p);
  }
}

function settings(view) {
  const { mode, family } = view.demo.params;
  $("mode").innerHTML = mode.options.map(([id, text]) => `<button value="${id}">${text}</button>`).join("");
  $("family").innerHTML = family.options.map(([id, text]) => `<option value="${id}">${text}</option>`).join("");
  function change(key, value) {
    if (view.params[key] === value) return;
    const f = view.shown.frame;
    if (f.finished || !(f.results.length || f.selected.length || f.hint)) {
      view.set({ [key]: value });
      return;
    }
    // A new mode or family creates a fresh deck. Leave the current set intact on Escape.
    $("family").value = view.params.family;
    const dialog = $("restart-set");
    dialog.returnValue = "cancel";
    dialog.onclose = () => {
      if (dialog.returnValue === "start") view.set({ [key]: value });
    };
    dialog.showModal();
  }
  $("family").onchange = e => change("family", e.target.value);
  $("mode").onclick = e => {
    const button = e.target.closest("button");
    if (button) change("mode", button.value);
  };
  $("isolate").onclick = e => {
    const button = e.target.closest("button");
    if (button) view.act("isolate", button.value === "" ? null : Number(button.value));
  };
}

function summary({ results, score, rounds }) {
  const count = results.filter(r => r.correct).length;
  $("total").textContent = `${count} of ${rounds} identified`;
  $("points").textContent = `${score} / ${100 * rounds} points`;
  $("breakdown").innerHTML = results.map((r, i) => `<li>
    <span class="${r.correct ? "right" : "miss"}">${r.correct ? "✓" : "×"}</span>
    <span>${r.name}${r.correct ? "" : `<small>You chose ${r.guess}</small>`}</span>
    <span>+${r.points}</span></li>`).join("");
  $("finish").showModal();
}

export function detective(options) {
  const view = mount($("stage"), "nmr", { ...options, picture: "stage", play: false });
  const frame = () => view.shown.frame;
  let last;
  settings(view);
  function draw() {
    const f = frame();
    const { round, rounds, score, result, selected, hint, mixture } = f;
    const fresh = f.options !== last?.options;
    if (fresh || result !== last.result) {
      $("vials").innerHTML = rack(f);
      $("number").textContent = String(round).padStart(2, "0");
      $("score").textContent = score;
      $("choices").innerHTML = candidates(f);
      $("family").value = view.params.family;
      for (const b of $("mode").children) b.setAttribute("aria-pressed", String(b.value === view.params.mode));
      const size = `${f.total} ${mixture ? "pairs" : "substances"}`;
      $("bank-size").textContent = size;
      $("short-size").textContent = "¹H NMR · " + size;
      $("prompt").textContent = mixture
        ? "Choose both compounds in this 1∶1 molar mixture."
        : "Choose the structure that matches the spectrum.";
      feedback(f);
    }
    const remaining = (mixture ? 2 : 1) - selected.length;
    for (const b of $("choices").children) {
      const pressed = selected.includes(Number(b.dataset.idx));
      b.setAttribute("aria-pressed", String(pressed));
      b.disabled = Boolean(result) || (mixture && !remaining && !pressed);
    }
    $("field").value = view.params.mhz;
    $("area").checked = view.params.integrals === "on";
    inspection(f, view.params.mhz);
    $("help").hidden = Boolean(result);
    $("help").disabled = Boolean(hint);
    $("clue").textContent = result ? "" : hint ?? "";
    $("submit").disabled = remaining > 0;
    $("submit").textContent = result ? (round === rounds ? "See results" : "Next sample →")
      : mixture && remaining ? (remaining === 2 ? "Select two compounds" : "Select one more")
        : "Check answer";
    if (f.finished && !last?.finished) summary(f);
    last = f;
  }
  function step(d) {
    const n = frame().groups.length;
    view.act("inspect", (frame().focus + d + n) % n);
  }
  $("prev").onclick = () => step(-1);
  $("next").onclick = () => step(1);
  $("review").onclick = () => {
    window.scrollTo(0, 0);
    $("stage").querySelector("canvas").focus({ preventScroll: true });
  };
  $("area").onchange = e => view.set({ integrals: e.target.checked ? "on" : "off" });
  $("field").onchange = e => view.set({ mhz: Number(e.target.value) });
  $("help").onclick = () => {
    view.act("hint");
    $("clue").scrollIntoView({ block: "nearest" });
  };
  $("choices").onclick = e => {
    const button = e.target.closest("button");
    if (button) view.act("choose", Number(button.dataset.idx));
  };
  // Touch browsers may count consecutive taps on different controls as
  // multiple clicks. Only guard a rapid second tap on the answer button.
  let checkedAt = -Infinity;
  $("submit").onkeydown = e => {
    if (e.key === "Enter" && e.repeat) e.preventDefault();
  };
  $("submit").onclick = e => {
    if (frame().result) {
      if (e.detail > 1 && e.timeStamp - checkedAt < 500) return;
      view.act("next");
      if (frame().finished) {
        if (!$("finish").open) summary(frame());
      } else {
        $("choices").firstElementChild.focus({ preventScroll: true });
        window.scrollTo(0, 0);
      }
    } else {
      checkedAt = e.timeStamp;
      view.act("submit");
      $("verdict").scrollIntoView({ block: "nearest" });
    }
  };
  $("replay").onclick = () => {
    $("finish").close();
    view.act("again");
    window.scrollTo(0, 0);
    $("choices").firstElementChild.focus({ preventScroll: true });
  };
  document.addEventListener("keydown", e => {
    if ($("demo").closest("[hidden]")) return;
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || document.querySelector("dialog[open]") || e.target.matches("select,input")) return;
    const i = letters.indexOf(e.key.toUpperCase());
    if (i >= 0 && !frame().result) {
      e.preventDefault();
      view.act("choose", i);
      const target = $("submit").disabled ? $("choices").children[i] : $("submit");
      target.focus({ preventScroll: true });
    }
  });
  view.on("frame", draw);
  if (view.shown) draw();
  return view;
}

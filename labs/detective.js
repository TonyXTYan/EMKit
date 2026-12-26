import { mount } from "./index.js";
import { structure } from "./parts/structures.js";
import { area, ratioKeys } from "./parts/ratios.js";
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
  $("sites").innerHTML = source ? structure(source.id, f.sourceIndex) : "";
  $("instruction").hidden = Boolean(mixture && source);
  $("instruction").textContent = source
    ? "Select a signal to see where its protons sit on the molecule."
    : f.relative ? "Divide each group’s relative area by its H count to compare molar amounts."
    : combined ? "The blue trace adds both spectra. Inspect one proton group at a time."
      : "Select a peak to inspect its splitting and area.";
  $("shift").textContent = `${group.ppm.toFixed(2)} ppm`;
  $("coupling").textContent = group.j ? `${group.j.toFixed(1)} Hz` : "—";
  $("area-label").textContent = f.relative ? "Rel. area" : "Area";
  $("count").textContent = f.relative ? area(group) : `${group.h} H`;
  $("pattern").textContent = f.splitting;
  $("assignment").textContent = source
    ? (mixture ? source.name + " · " : "") + group.label + (f.relative ? ` · ${group.h} H` : "")
    : same.length > 1 ? `Overlap · ${same.reduce((sum, g) => sum + area(g), 0)}${f.relative ? "" : " H"} total` : "";
  $("peak").textContent = `${combined ? "Group" : "Signal"} ${focus + 1} of ${groups.length}`;
  $("prev").disabled = $("next").disabled = groups.length === 1;
  for (const b of $("isolate").children) {
    b.setAttribute("aria-pressed", String(b.value === String(isolated ?? "")));
  }
}

const ratioText = key => key.replace(":", "∶");
const percent = x => Number((x * 100).toFixed(1)) + "%";

// Use card order even if the player clicks the lower card first.
function composition({ quantify, mixture, selected, options, ratio, estimate, result }) {
  $("composition").hidden = !mixture || Boolean(result);
  if (!mixture || result) return;
  const ready = selected.length === 2;
  const indices = [...selected].sort((a, b) => a - b);
  const key = quantify ? estimate : ratio;
  $("ratio").disabled = quantify && !ready;
  $("ratio").value = key ?? "";
  $("ratio").setAttribute("aria-label", quantify ? "Guess the molar ratio" : "Practise a molar ratio");
  const [a, b] = key ? key.split(":").map(Number) : [];
  for (const [i, side] of ["first", "second"].entries()) {
    const index = indices[i];
    $(side + "-name").textContent = ready
      ? letters[index] + " · " + options[index].name
      : i ? "Second" : "First";
    $(side + "-share").textContent = key ? percent((i ? b : a) / (a + b)) : "—";
  }
  $("proportions").style.background = key
    ? `linear-gradient(to right, var(--blue) ${100 * a / (a + b)}%, var(--accent) 0)`
    : "var(--line)";
}

function working({ answers, examples, ratio, estimate, result }) {
  $("working").replaceChildren();
  if (!examples) return;
  const title = document.createElement("strong");
  title.textContent = "Molar ratio " + ratioText(ratio);
  if (estimate && !result.correct) title.textContent += " · You chose " + ratioText(estimate);
  $("working").append(title);
  const sum = examples.reduce((total, g) => total + g.weight, 0);
  for (const [i, g] of examples.entries()) {
    const row = document.createElement("p");
    const amount = document.createElement("b");
    amount.textContent = answers[i].name + " · " + percent(g.weight / sum);
    row.append(amount, document.createElement("br"),
      `${g.ppm.toFixed(2)} ppm · area ${area(g)} ÷ ${g.h} H = ${g.weight} ${g.weight === 1 ? "part" : "parts"}`);
    $("working").append(row);
  }
}

// Once marked, each component can be inspected on its own without changing the score.
function feedback(f) {
  const { result, answers, options, mixture } = f;
  working(f);
  $("verdict").hidden = !result;
  $("isolate").hidden = !result || !mixture;
  $("isolate").replaceChildren();
  $("why").replaceChildren();
  if (!result) return;
  $("winner").textContent = result.correct ? `Correct!  +${result.points}`
    : result.matches === 2 ? `Both found, ratio missed · +${result.points}`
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
  $("ratio").innerHTML = '<option value="" disabled>Ratio</option>' +
    ratioKeys.map(key => `<option value="${key}">${ratioText(key)}</option>`).join("");
  $("ratio").onchange = e => view.act(view.shown.frame.quantify ? "ratio" : "blend", e.target.value);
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

function summary({ results, score, rounds, quantify }) {
  const count = results.filter(r => r.correct).length;
  $("total").textContent = `${count} of ${rounds} ${quantify ? "fully correct" : "identified"}`;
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
  if (options.blend) view.act("blend", options.blend);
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
      const size = `${f.total.toLocaleString("en-GB")} ${f.quantify ? "mixes" : mixture ? "pairs" : "substances"}`;
      $("bank-size").textContent = size;
      $("short-size").textContent = "¹H NMR · " + size;
      $("prompt").textContent = f.quantify
        ? "Find both compounds and their molar ratio."
        : mixture ? "Pick two compounds. Try changing the ratio."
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
    composition(f);
    $("help").hidden = Boolean(result);
    $("help").disabled = Boolean(hint);
    $("clue").textContent = result ? "" : hint ?? "";
    const needRatio = f.quantify && !f.estimate;
    $("submit").disabled = remaining > 0 || needRatio;
    $("submit").textContent = result ? (round === rounds ? "See results" : "Next sample")
      : mixture && remaining ? (remaining === 2 ? "Select two compounds" : "Select one more")
        : needRatio ? "Choose a molar ratio" : "Check answer";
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
    // An exported seed must identify this new deal too.
    const practice = frame().ratio;
    view.reset({ seed: null });
    if (view.params.mode === "mixture") view.act("blend", practice);
    window.scrollTo(0, 0);
    $("choices").firstElementChild.focus({ preventScroll: true });
  };
  document.addEventListener("keydown", e => {
    if ($("demo").closest("[hidden]") || document.documentElement.dataset.panel === "hidden") return;
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || document.querySelector("dialog[open]") || e.target.matches("select,input,textarea") || e.target.isContentEditable) return;
    const i = letters.indexOf(e.key.toUpperCase());
    if (i >= 0 && !frame().result) {
      e.preventDefault();
      view.act("choose", i);
      const target = frame().quantify && frame().selected.length === 2 ? $("ratio")
        : $("submit").disabled ? $("choices").children[i] : $("submit");
      target.focus({ preventScroll: true });
    }
  });
  view.on("frame", draw);
  if (view.shown) draw();
  return view;
}

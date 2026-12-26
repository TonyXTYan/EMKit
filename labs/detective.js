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
  const { options, choice, answer } = frame;
  return options.map((item, i) => {
    const verdict = !answer ? "" : item === answer ? "right" : i === choice ? "miss" : "";
    const key = verdict === "right" ? "✓" : verdict === "miss" ? "×" : letters[i];
    return `<button data-idx="${i}" class="candidate ${verdict}" aria-pressed="${choice === i}"
      aria-label="${letters[i]}. ${item.name}, ${item.structure}" ${answer ? "disabled" : ""}>
      <span class="letter">${key}</span>
      <span class="name">${item.name}<span class="formula">${item.structure}</span></span>
      ${structure(item.id)}
    </button>`;
  }).join("");
}

function inspection(f, mhz) {
  const group = f.groups[f.focus];
  $("zoom").innerHTML = detail(group, mhz);
  $("sites").innerHTML = f.answer ? structure(f.answer.id, f.focus) : "";
  $("instruction").textContent = f.answer
    ? "Select a signal to see where its protons sit on the molecule."
    : "Select a peak to inspect its splitting and area.";
  $("shift").textContent = `${group.ppm.toFixed(2)} ppm`;
  $("coupling").textContent = group.j ? `${group.j.toFixed(1)} Hz` : "—";
  $("count").textContent = `${group.h} H`;
  $("pattern").textContent = f.splitting;
  $("assignment").textContent = f.answer ? group.label : "";
  $("peak").textContent = `Signal ${f.focus + 1} of ${f.groups.length}`;
  $("prev").disabled = $("next").disabled = f.groups.length === 1;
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
  function draw() {
    const f = frame();
    const { round, rounds, score, result, answer, choice, hint } = f;
    const fresh = f.options !== last?.options;
    if (fresh || result !== last.result) {
      $("vials").innerHTML = rack(f);
      $("number").textContent = String(round).padStart(2, "0");
      $("score").textContent = score;
      $("choices").innerHTML = candidates(f);
    }
    for (const b of $("choices").children) b.setAttribute("aria-pressed", String(Number(b.dataset.idx) === choice));
    $("field").value = view.params.mhz;
    $("area").checked = view.params.integrals === "on";
    inspection(f, view.params.mhz);
    $("help").hidden = Boolean(result);
    $("help").disabled = Boolean(hint);
    $("clue").textContent = result ? "" : hint ?? "";
    $("submit").disabled = choice === null;
    $("submit").textContent = !result ? "Check answer" : round === rounds ? "See results" : "Next sample →";
    $("verdict").hidden = !result;
    if (result) {
      $("winner").textContent = result.correct ? `Correct!  +${result.points}` : `It was ${answer.name}.`;
      $("winner").className = result.correct ? "right" : "miss";
      $("why").textContent = answer.why;
    }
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
  // The same button advances the round. Keep a double-click from skipping feedback.
  $("submit").onkeydown = e => {
    if (e.key === "Enter" && e.repeat) e.preventDefault();
  };
  $("submit").onclick = e => {
    if (e.detail > 1) return;
    if (frame().result) {
      view.act("next");
      if (frame().finished) {
        if (!$("finish").open) summary(frame());
      } else {
        $("choices").firstElementChild.focus({ preventScroll: true });
        window.scrollTo(0, 0);
      }
    } else {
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
      $("submit").focus({ preventScroll: true });
    }
  });
  view.on("frame", draw);
  if (view.shown) draw();
  return view;
}

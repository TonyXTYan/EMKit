// Follow the kit View contract. Move the live controls, including their
// listeners and current values, and keep the simulation in the lab window.
export function detachableControls(controls) {
  const root = document.documentElement;
  const button = document.getElementById("pop-controls");
  const status = document.getElementById("pop-status");
  const view = document.getElementById("view");
  const panel = document.getElementById("pref-panel");
  const hide = document.getElementById("hide");
  const dock = document.getElementById("redock");
  const home = controls.parentNode;
  const dialog = button.closest("dialog");
  let popup, timer, scroll;
  if (root.dataset.embedded === "true" || window !== window.top) button.hidden = true;

  function sync() {
    if (!popup || popup.closed) return;
    const child = popup.document.documentElement;
    for (const key of ["theme", "layout", "contrast", "previewFont", "largeText", "fontSize", "motion"]) {
      if (root.dataset[key] !== undefined) child.dataset[key] = root.dataset[key];
    }
    child.style.fontSize = root.style.fontSize;
    hide.title = "Return controls to lab";
    hide.setAttribute("aria-label", hide.title);
  }

  function restore(close = true) {
    if (!popup) return;
    const child = popup;
    popup = null;
    clearInterval(timer);
    home.append(controls);
    delete root.dataset.detached;
    controls.scrollTop = scroll;
    dock.textContent = "Dock controls";
    panel.disabled = false;
    button.textContent = "Pop out into new window";
    hide.title = "Hide controls (S)";
    hide.setAttribute("aria-label", "Hide controls");
    hide.setAttribute("aria-controls", controls.id);
    if (close && !child.closed) child.close();
    if (dialog.open) dialog.close();
    view.focus({preventScroll:true});
  }

  function returnHere(event) {
    if (!popup) return;
    event.stopImmediatePropagation();
    restore();
  }
  dock.addEventListener("click", returnHere, true);
  hide.addEventListener("click", returnHere, true);
  addEventListener("pagehide", () => restore());
  button.onclick = () => {
    if (popup) return restore();
    status.textContent = "";
    const child = window.open("", "_blank", "popup,width=440,height=740,resizable,scrollbars");
    if (!child || child.closed) {
      status.textContent = "Could not open a separate window. Allow pop-ups or choose Float controls.";
      return;
    }
    if (panel.value === "hidden") hide.click();
    const doc = child.document;
    doc.title = document.title + " · Controls";
    doc.documentElement.lang = root.lang;
    doc.documentElement.dataset.panel = "window";
    for (const source of document.querySelectorAll('link[rel="stylesheet"]')) {
      const sheet = doc.createElement("link");
      sheet.rel = "stylesheet";
      sheet.href = source.href;
      doc.head.append(sheet);
    }
    scroll = controls.scrollTop;
    popup = child;
    root.dataset.detached = "true";
    panel.disabled = true;
    hide.removeAttribute("aria-controls");
    button.textContent = "Return controls to lab";
    dock.textContent = "Return to lab";
    sync();
    doc.body.append(controls);
    dialog.close();
    child.addEventListener("pagehide", () => restore(false), {once:true});
    child.addEventListener("keydown", event => {
      if (event.key === "Escape" && !event.defaultPrevented && !event.target.closest("select")) restore();
    });
    // Some browsers close a separate window without dispatching pagehide.
    timer = setInterval(() => { if (child.closed) restore(false); }, 400);
    dock.focus({preventScroll:true});
  };
  return sync;
}

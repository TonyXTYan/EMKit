// Keep navigation available without JavaScript. Only start an embedded
// solver when requested and release it when the reader closes the panel.
const topics = document.getElementById("topics");
const phone = matchMedia("(max-width: 760px)");
function adapt() { topics.open = !phone.matches; }
phone.addEventListener("change", adapt);
adapt();
for (const demo of document.querySelectorAll(".demo")) {
  demo.addEventListener("toggle", () => {
    if (demo.open) demo.append(demo.querySelector("template").content.cloneNode(true));
    else demo.querySelector("iframe")?.remove();
  });
}

// Keep native HTML intact. A same-page fragment already retains its query.
function guideDestination(anchor) {
  const href = anchor.getAttribute("href");
  // Shared navigation maps reading preferences to the workbench URL dialect.
  // Leave original labs, embeds, source links and fragments alone.
  if (/^\.\.\/lab\/(?:slab|metasurface|poling|spin-echo|nmr)\/(?:[?#]|$)/.test(href)) {
    anchor.dataset.kitDestination = "lab";
    return;
  }
  if (href === "../" || href === "../docs/") {
    anchor.dataset.kitDestination = href === "../" ? "home" : "docs";
    return;
  }
  if (!href || !/^(?:\.\/|(?:\.\/)?[\w-]+\.html)(?:[?#]|$)/.test(href)) return;
  anchor.dataset.kitDestination = "docs";
  // Retain relative destinations even when the shared module is unavailable
  // on file: URLs. Also support copying a freshly generated search result.
  const target = new URL(href, location.href);
  const current = new URLSearchParams(location.search);
  for (const key of ["layout", "theme", "size", "motion"]) {
    if (current.has(key)) target.searchParams.set(key, current.get(key));
  }
  const path = href.split(/[?#]/)[0];
  anchor.setAttribute("href", (location.protocol === "file:" && path === "./" ? "index.html" : path)
    + target.search + target.hash);
}
document.querySelectorAll("#topics a[href], main a[href]").forEach(guideDestination);

// Guide search and index execute as subsequent deferred scripts, after this adapter.
import("../doc-math-overflow.mjs?v=1").then(m=>m.installDocMathOverflow())
  .catch(error=>console.warn("Documentation equation scrolling:",error.message));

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

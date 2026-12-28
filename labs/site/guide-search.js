// Classic scripts work in a downloaded directory, including file: URLs.
// The host supplies local routes, titles and the original Pandoc heading IDs.
function installGuideSearch(host, guides) {
  const search = document.createElement("div");
  search.innerHTML = `<div role="search" hidden>
    <label for="guide-query">Search guides and sections</label>
    <input id="guide-query" type="search" autocomplete="off" aria-controls="guide-results">
    <div role="status"></div>
  </div>
  <div id="guide-results" data-results hidden></div>`;
  host.querySelector("nav").before(search);
  const input = host.querySelector('input[type="search"]');
  const browse = host.querySelector('nav');
  const results = host.querySelector('[data-results]');
  const status = host.querySelector('[role="status"]');
  const normal = text => text.normalize("NFKD").replace(/\p{M}/gu, "")
    .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const rows = guides.map(({route, title, group, sections}) => {
    const label = normal(title + " " + group);
    return {route, title:group + " · " + title, label, sections: sections.map(([anchor, text]) =>
      ({anchor, text, label:label + " " + normal(text)}))};
  });

  function render() {
    const query = normal(input.value);
    browse.hidden = !!query;
    results.hidden = !query;
    results.replaceChildren();
    status.textContent = "";
    if (!query) return;
    const terms = query.split(" ");
    const matches = label => terms.every(term => label.includes(term));
    function link(href, label) {
      const a = document.createElement("a");
      a.href = href;
      guideDestination(a);
      a.textContent = label;
      results.append(a);
    }
    for (const row of rows) {
      if (matches(row.label)) link(row.route, row.title);
      else for (const section of row.sections) {
        if (matches(section.label)) link(row.route + "#" + section.anchor, row.title + " · " + section.text);
      }
    }
    const count = results.childElementCount;
    status.textContent = count ? count + (count === 1 ? " result" : " results") : "No results. Try a shorter term.";
  }

  input.addEventListener("input", render);
  input.addEventListener("keydown", event => {
    if (event.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      input.value = "";
      render();
    }
    if (event.key === "Enter") results.firstElementChild?.click();
  });
  input.closest("[role=search]").hidden = false;
  render();
}

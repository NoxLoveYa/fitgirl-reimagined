/* FitGirl Reimagined — overlay shell: toolbar, layout skeleton and wiring.
 * Owns the shared DOM refs (root, gridEl, …). Render and sheet fill them in.
 */

let root, gridEl, upcomingEl, popularEl, titleEl, metaEl, moreEl, searchInput;

function injectShell() {
  // floating glass switch, bottom left (always visible, even when the overlay is off). It lives
  // outside #fg-r-root, so reimagined.css gives it its own tokens (light via body.fg-r-light).
  const bar = document.createElement("div");
  bar.id = "fg-r-mini";
  bar.innerHTML = `
      <button type="button" id="fg-r-toggle" role="switch" aria-checked="true" aria-label="Reimagined" aria-describedby="fg-r-count" title="Turn the Reimagined overlay on or off">
        <span class="fg-r-sw" aria-hidden="true"></span>
        <span class="fg-r-mini-t"><span class="fg-r-mini-l">Reimagined</span><span class="fg-r-mini-c" id="fg-r-count"></span></span>
      </button>`;
  document.documentElement.appendChild(bar);
  wireMiniCollapse(bar);
  bar.querySelector("#fg-r-toggle").addEventListener("click", () => {
    state.enabled = !state.enabled;
    persist();
    applyVisibility();
    if (state.enabled) render();
  });

  root = document.createElement("div");
  root.id = "fg-r-root";
  root.innerHTML = `
      <header class="fg-r-top">
        <div class="fg-r-top-in">
          <a class="fg-r-brand" href="${FG_HOME_URL}" title="FitGirl home — unofficial front-end for ${FG_HOST}">
            <span class="fg-r-logo">FG</span>
            <span class="fg-r-title">FitGirl Reimagined</span>
          </a>
          <div class="fg-r-searchwrap">
            <div class="fg-r-cap">
              ${fgIcon("search")}
              <input id="fg-r-search" type="search" placeholder="Search repacks · press Enter" aria-label="Search repacks (press Enter)" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="fg-r-sg-list" />
              <kbd class="fg-r-kbd" aria-hidden="true">/</kbd>
            </div>
            <div class="fg-r-sg" id="fg-r-sg" hidden>
              <div class="fg-r-sg-cap" aria-hidden="true">Repacks</div>
              <div id="fg-r-sg-list" role="listbox" aria-label="Search suggestions"></div>
              <div class="fg-r-sg-status" id="fg-r-sg-status" role="status" hidden></div>
            </div>
          </div>
          <div class="fg-r-controls">
            <div class="fg-r-cap">
              <button id="fg-r-favs" title="Show saved only" aria-pressed="false">${fgIcon("bookmark")}<span class="fg-r-lbl">Saved</span><span class="fg-r-count" id="fg-r-favs-n"></span></button>
            </div>
            <div class="fg-r-cap fg-r-seg" role="group" aria-label="Layout">
              <button data-view="grid" title="Grid view" aria-label="Grid view">${fgIcon("grid")}</button>
              <button data-view="list" title="List view" aria-label="List view">${fgIcon("list")}</button>
            </div>
            <div class="fg-r-cap fg-r-seg" role="group" aria-label="Appearance">
              <button data-theme-opt="system" title="Follow system appearance" aria-label="Follow system appearance">${fgIcon("auto")}</button>
              <button data-theme-opt="light" title="Light appearance" aria-label="Light appearance">${fgIcon("sun")}</button>
              <button data-theme-opt="dark" title="Dark appearance" aria-label="Dark appearance">${fgIcon("moon")}</button>
            </div>
            <div class="fg-r-cap">
              <button id="fg-r-original" title="Show the original site">${fgIcon("external")}<span class="fg-r-lbl">Original</span></button>
            </div>
          </div>
        </div>
      </header>
      <div class="fg-r-filters">
        <div class="fg-r-titles">
          <h1 class="fg-r-h1" id="fg-r-h1">Latest repacks</h1>
          <div class="fg-r-meta" id="fg-r-meta" aria-live="polite"></div>
        </div>
        <div class="fg-r-pops">
          <div class="fg-r-dd" id="fg-r-month-dd" hidden>
            <button class="fg-r-dd-btn" id="fg-r-month-btn" aria-haspopup="listbox" aria-expanded="false" title="Browse a month of the archive"><span>Latest posts</span>${fgIcon("chevD")}</button>
            <div class="fg-r-dd-list" id="fg-r-month-list" role="listbox" aria-label="Archive month" hidden></div>
          </div>
          <div class="fg-r-dd" id="fg-r-genre-dd">
            <button class="fg-r-dd-btn" id="fg-r-genre-btn" aria-haspopup="listbox" aria-expanded="false" title="Filter by genre/tag"><span>All genres</span>${fgIcon("chevD")}</button>
            <div class="fg-r-dd-list" id="fg-r-genre-list" role="listbox" aria-label="Filter by genre" hidden></div>
          </div>
          <div class="fg-r-dd" id="fg-r-sort-dd">
            <button class="fg-r-dd-btn" id="fg-r-sort-btn" aria-haspopup="listbox" aria-expanded="false" title="Sort"><span>Newest</span>${fgIcon("chevD")}</button>
            <div class="fg-r-dd-list" id="fg-r-sort-list" role="listbox" aria-label="Sort" hidden></div>
          </div>
          <div class="fg-r-dd" id="fg-r-hide-dd">
            <button class="fg-r-dd-btn" id="fg-r-hide-btn" aria-haspopup="listbox" aria-expanded="false" title="Hide games by genre or tag"><span>Hide</span>${fgIcon("chevD")}</button>
            <div class="fg-r-dd-list" id="fg-r-hide-list" role="listbox" aria-label="Hide genres" hidden></div>
          </div>
        </div>
      </div>
      <div class="fg-r-layout" id="fg-r-layout">
        <div class="fg-r-main">
          <section class="fg-r-upcoming" id="fg-r-upcoming"></section>
          <main class="fg-r-grid" id="fg-r-grid"></main>
          <div class="fg-r-more" id="fg-r-more" aria-live="polite"></div>
        </div>
        <aside class="fg-r-pop" id="fg-r-pop" aria-label="Most popular repacks"></aside>
      </div>
      <footer class="fg-r-foot">
        <span>Unofficial overlay. All content © FitGirl. Data parsed live from the page — no tracking.</span>
        <span><a href="https://fitgirl-repacks.site/faq/" target="_blank" rel="noopener">FAQ</a> · <a href="https://fitgirl-repacks.site/all-my-repacks-a-z/" target="_blank" rel="noopener">A–Z index</a></span>
      </footer>
      <div class="fg-r-modal-back" id="fg-r-modal-back" hidden><div class="fg-r-modal" id="fg-r-modal" role="dialog" aria-modal="true" aria-labelledby="fg-r-m-title" tabindex="-1"></div></div>
    `;
  document.documentElement.appendChild(root);

  searchInput = root.querySelector("#fg-r-search");
  gridEl = root.querySelector("#fg-r-grid");
  upcomingEl = root.querySelector("#fg-r-upcoming");
  popularEl = root.querySelector("#fg-r-pop");
  titleEl = root.querySelector("#fg-r-h1");
  metaEl = root.querySelector("#fg-r-meta");
  moreEl = root.querySelector("#fg-r-more");
  wireGrid();

  // genre and Hide options are refilled on every render (syncDropdowns): they follow state
  initDropdown("fg-r-genre", [], (v) => v === state.genre, (v) => { state.genre = v; render(); });
  // picking a month loads that archive page (the overlay re-boots on it)
  initDropdown(
    "fg-r-month",
    [{ value: "latest", label: "Latest posts" }, ...state.archives.map((a) => ({ value: a.key, label: a.count ? `${a.label} · ${a.count}` : a.label }))],
    (v) => v === state.month,
    (v) => { location.href = v === "latest" ? FG_HOME_URL : state.archives.find((a) => a.key === v)?.url || FG_HOME_URL; }
  );
  root.querySelector("#fg-r-month-dd").hidden = !state.archives.length;
  initDropdown("fg-r-sort", FG_SORT_OPTS, (v) => v === state.sort, (v) => { state.sort = v; render(); });
  // multi-select: each pick hides or shows every game with that genre
  initDropdown("fg-r-hide", [], isHiddenGenre, (v) => { toggleHiddenGenre(v); render(); }, true);

  // Typing never filters the grid; suggest.js lists matches in a dropdown.
  // It registers first so its keydown can claim Enter for a highlighted row.
  initSuggest();
  // Enter runs a real site-wide search (?s=); the overlay boots on the
  // results page too, so the same UI keeps working there. Enter on an empty
  // box leaves a results page for the main page.
  searchInput.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.defaultPrevented) return;
    const text = searchInput.value.trim();
    if (text) {
      e.preventDefault();
      location.href = fgSearchUrl(text);
    } else if (state.siteQuery) {
      e.preventDefault();
      location.href = FG_HOME_URL;
    }
  });
  // if we landed on a site-search URL, prefill from ?s= and label results. The site already
  // matched the posts (any word order, full text): they are never filtered by it again.
  state.siteQuery = new URLSearchParams(location.search).get("s") || "";
  if (state.siteQuery) searchInput.value = state.siteQuery;
  syncDropdowns();
  root.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => {
    state.view = b.dataset.view; persist(); syncViewSeg(); render();
  }));
  root.querySelectorAll("[data-theme-opt]").forEach((b) => b.addEventListener("click", () => {
    state.theme = b.dataset.themeOpt; persist(); applyTheme();
  }));
  fgDarkQuery?.addEventListener?.("change", () => { if (state.theme === "system") applyTheme(); });
  root.querySelector("#fg-r-favs").addEventListener("click", (e) => {
    state.onlyFavs = !state.onlyFavs;
    e.currentTarget.classList.toggle("on", state.onlyFavs);
    e.currentTarget.setAttribute("aria-pressed", String(state.onlyFavs));
    render();
  });
  root.querySelector("#fg-r-original").addEventListener("click", () => {
    state.enabled = false; persist(); applyVisibility();
  });
  initSheet();
  applyTheme();
  syncViewSeg();
}

/**
 * The mini bar floats over the cards, so while the reader scrolls down it shrinks to its switch
 * (class is-collapsed: the label and count fade out, see the CSS). Scrolling up, hovering or
 * focusing it brings the text back. One passive scroll listener, read once per frame; small
 * movements are ignored so a nudge or a scroll anchor adjustment does not flicker it.
 * @param {HTMLElement} bar
 */
function wireMiniCollapse(bar) {
  let lastY = window.scrollY;
  let frame = 0;
  window.addEventListener("scroll", () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const y = window.scrollY;
      if (Math.abs(y - lastY) < FG_LIMITS.miniScrollDelta) return;
      bar.classList.toggle("is-collapsed", y > lastY && y > FG_LIMITS.miniCollapseFrom);
      lastY = y;
    });
  }, { passive: true });
}

function syncViewSeg() {
  root.querySelectorAll("[data-view]").forEach((b) => {
    b.classList.toggle("on", b.dataset.view === state.view);
    b.setAttribute("aria-pressed", String(b.dataset.view === state.view));
  });
  gridEl.classList.toggle("is-list", state.view === "list");
}

/** The mini switch mirrors state: on/off, and how many repacks are loaded (or "Original site" when off). */
function syncMini() {
  const toggle = document.querySelector("#fg-r-toggle");
  const count = document.querySelector("#fg-r-count");
  toggle?.setAttribute("aria-checked", String(state.enabled));
  if (!count) return;
  const n = state.items.length;
  count.textContent = !state.enabled ? "Original site" : n ? `${n} ${n === 1 ? "repack" : "repacks"} loaded` : "";
}

function applyVisibility() {
  if (state.enabled) {
    document.body.classList.add("fg-r-hide-orig");
    if (root) root.hidden = false;
    feedPoke();
    enrichPoke();
  } else {
    document.body.classList.remove("fg-r-hide-orig");
    if (root) root.hidden = true;
    feedStop(); // a disabled overlay loads nothing
    enrichStop();
  }
  syncMini();
}

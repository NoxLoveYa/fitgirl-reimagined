/* FitGirl Reimagined — data collection, filtering and rendering.
 * Rule R7: render() is the only function that writes to the overlay DOM
 * (besides the details sheet). Everything it shows derives from state.
 */

function collect() {
  const arts = [...document.querySelectorAll("article")];
  const carousel = parseCarousel();
  state.items = arts.map(parseArticle).filter(Boolean);
  // attach latest flag + better cover from carousel if missing
  for (const it of state.items) {
    if (carousel.has(it.url) || carousel.has(it.url + "/")) it.isLatest = true;
    if (!it.cover || it.cover.includes("data:")) {
      const c = carousel.get(it.url);
      if (c?.cover) it.cover = c.cover;
    }
  }
  state.upcoming = parseUpcoming();
  state.popular = parsePopular();
  state.archives = parseArchives();
  const am = location.pathname.match(FG_RE.archive);
  state.month = am ? `${am[1]}/${am[2]}` : "latest";
  // infinite scroll continues from this page's own next link (rolls into the older month at a month's end)
  const after = feedAfter(parseNextLink(), am ? state.month : "", state.archives);
  state.feed.next = after.next;
  state.feed.month = after.month;
  state.feed.listing = isListingPage();
  rememberGenres(state.items.flatMap((i) => i.genres));
}

/**
 * Games to show: hidden ones are removed (unless peeking), then favourites and genre filters.
 * Site-search results are not filtered by the query: the site already matched them.
 * @returns {import("./parse.js").RepackItem[]}
 */
function filtered() {
  let arr = state.peek ? [...state.items] : state.items.filter((i) => !isHidden(i));
  if (state.onlyFavs) arr = arr.filter((i) => state.favs.has(i.id));
  if (state.genre !== "all") {
    const gk = genreKey(state.genre);
    arr = arr.filter((i) => genresOf(i).some((g) => genreKey(g) === gk));
  }
  switch (state.sort) {
    case "name": arr.sort((a, b) => a.name.localeCompare(b.name)); break;
    case "smallest": arr.sort((a, b) => (a.repackGB ?? 1e9) - (b.repackGB ?? 1e9)); break;
    case "saving": arr.sort((a, b) => (b.savedPct ?? -1) - (a.savedPct ?? -1)); break;
    default: arr.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  }
  return arr;
}

/** Full redraw of everything derived from state (filter, sort, hide, theme… changed). */
function render() {
  if (!root) return;
  const arr = filtered();
  renderMeta(arr);
  renderPopular();
  renderUpcoming();
  renderGrid(arr);
  renderMore();
  feedSync();
}

/**
 * A page of posts joined state.items (infinite scroll): update the counters and dropdowns,
 * and add only the new cards. The grid is rebuilt (anchored) only when the new posts sort in
 * among the ones shown. The rail and digest are left alone: a redraw would reset their scroll.
 * @returns {number}  how many cards are visible now
 */
function renderAppended() {
  const arr = filtered();
  renderMeta(arr);
  if (!appendGrid(arr)) renderGrid(arr);
  return arr.length;
}

/**
 * Meta line, dropdowns and the mini pill's count.
 * @param {import("./parse.js").RepackItem[]} arr  the games shown
 */
function renderMeta(arr) {
  syncDropdowns();
  // counts stay against everything loaded; hidden games are counted, never silently dropped
  const hiddenN = state.items.filter(isHidden).length;
  const peekHadFocus = document.activeElement?.id === "fg-r-peek";
  metaEl.innerHTML = escapeHtml(state.siteQuery
    ? `Site results for “${state.siteQuery}” · ${arr.length} / ${state.items.length} loaded`
    : `${arr.length} / ${state.items.length} loaded · sorted by ${sortLabel(state.sort)}`) +
    (hiddenN ? ` · ${hiddenN} hidden <button id="fg-r-peek">${state.peek ? "Hide again" : "Show"}</button>` : "");
  const peekBtn = metaEl.querySelector("#fg-r-peek");
  peekBtn?.addEventListener("click", () => { state.peek = !state.peek; render(); });
  if (peekHadFocus) peekBtn?.focus();
  const count = document.querySelector("#fg-r-count");
  if (count) count.textContent = state.items.length ? `${state.items.length} repacks loaded` : "";
}

/** Status under the grid: loading, end of everything, load error, or paused on a narrow filter. */
function renderMore() {
  const status = feedStatus();
  if (moreEl.dataset.status === status) return;
  moreEl.dataset.status = status;
  moreEl.innerHTML = {
    "": "",
    loading: "Loading…",
    end: "You've reached the end",
    error: `Couldn't load more · <button type="button" data-feed="retry">Retry</button>`,
    stalled: `No more matches in the next pages · <button type="button" data-feed="more">Load more</button>`,
  }[status];
}

function renderPopular() {
  // parsed from the sidebar "Most Popular Repacks of the Week" widget
  const layoutEl = root.querySelector("#fg-r-layout");
  // hidden entries leave the rail as soon as their tags are known (taglookup.js fetches them after paint)
  const pop = state.peek ? state.popular : state.popular.filter((p) => !isPopularHidden(p));
  if (state.showPopular && pop.length && !state.siteQuery && !state.onlyFavs && state.genre === "all") {
    popularEl.hidden = false;
    layoutEl?.classList.remove("no-pop");
    popularEl.innerHTML = `
        <div class="fg-r-pop-head"><span>Most Popular This Week</span>
        <button id="fg-r-pop-hide">Hide</button></div>
        <div class="fg-r-pop-list">${pop.map((p) => `
          <a class="fg-r-pop-item${isPopularHidden(p) ? " is-hidden" : ""}" href="${escapeHtml(safeUrl(p.url))}" data-pop="${escapeHtml(p.url)}" title="${escapeHtml(p.title)}${isPopularHidden(p) ? " (hidden)" : ""}">
            <span class="fg-r-pop-rank">${Number(p.rank)}</span>
            ${safeUrl(p.cover) ? `<img loading="lazy" src="${escapeHtml(safeUrl(p.cover))}" alt="" />` : `<span class="fg-r-pop-nocover">FG</span>`}
            <span class="fg-r-pop-name">${escapeHtml(p.short)}</span>
          </a>`).join("")}</div>`;
    popularEl.querySelector("#fg-r-pop-hide").addEventListener("click", () => { state.showPopular = false; render(); });
    // open the details sheet; modifier-click / middle-click still opens a new tab.
    // hovering or tabbing to a row prefetches its post so the sheet is instant.
    popularEl.querySelectorAll("[data-pop]").forEach((a) => {
      const entry = state.popular.find((x) => x.url === a.dataset.pop);
      if (!entry) return;
      a.addEventListener("mouseenter", () => fetchPopular(entry), { once: true });
      a.addEventListener("focus", () => fetchPopular(entry), { once: true });
      a.addEventListener("click", (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
        e.preventDefault();
        openPopular(entry);
      });
    });
    lookupPopularTags();
  } else {
    popularEl.hidden = true;
    popularEl.innerHTML = "";
    layoutEl?.classList.add("no-pop");
  }
}

function renderUpcoming() {
  // the source post is plain text with no links, so render it as an honest
  // numbered text digest (no chip/click affordance).
  // lines are plain text: only those naming a game hidden by hand are dropped (isUpcomingHidden)
  const list = state.peek ? state.upcoming : state.upcoming.filter((u) => !isUpcomingHidden(u));
  if (state.showUpcoming && list.length && !state.siteQuery) {
    upcomingEl.hidden = false;
    const shown = list.slice(0, FG_LIMITS.upcomingShown);
    const dropped = state.upcoming.length - list.length;
    upcomingEl.innerHTML = `
        <div class="fg-r-up-head">
          <span>Upcoming <span class="fg-r-up-count">${list.length} titles named in the source post${dropped ? ` · ${dropped} hidden` : ""}</span></span>
          <span class="fg-r-up-actions">
            <button id="fg-r-up-copy">Copy list</button>
            <button id="fg-r-up-hide">Hide</button>
          </span>
        </div>
        <ol class="fg-r-up-list">${shown.map((u) => `<li><span class="fg-r-up-index" aria-hidden="true"></span><span>${escapeHtml(u)}</span></li>`).join("")}</ol>
        ${list.length > shown.length ? `<div class="fg-r-up-more">Showing ${shown.length} of ${list.length} — plain text, no links on the original post.</div>` : `<div class="fg-r-up-more">Plain text from the original post — no links to open.</div>`}`;
    upcomingEl.querySelector("#fg-r-up-hide").addEventListener("click", () => { state.showUpcoming = false; render(); });
    const copyBtn = upcomingEl.querySelector("#fg-r-up-copy");
    copyBtn.addEventListener("click", () => {
      navigator.clipboard?.writeText(list.join("\n")).then(() => {
        copyBtn.textContent = "Copied";
        setTimeout(() => { if (copyBtn.isConnected) copyBtn.textContent = "Copy list"; }, 1200);
      });
    });
  } else {
    upcomingEl.hidden = true;
    upcomingEl.innerHTML = "";
  }
}

/**
 * @param {import("./parse.js").RepackItem[]} arr
 */
function renderGrid(arr) {
  const anchor = gridAnchor();
  const hiddenN = state.peek ? 0 : state.items.filter(isHidden).length;
  const more = feedHasMore();
  gridEl.innerHTML = gridHtml(arr) ||
    `<div class="fg-r-empty">No repacks match${more ? " in the pages loaded so far" : ""}.${hiddenN ? ` ${hiddenN} hidden.` : ""} <button id="fg-r-clear">Clear filters</button></div>`;
  restoreAnchor(anchor);

  // keep toolbar Saved button in sync when render is triggered elsewhere
  const favBtn = root.querySelector("#fg-r-favs");
  favBtn?.classList.toggle("on", state.onlyFavs);
  favBtn?.setAttribute("aria-pressed", String(state.onlyFavs));
  syncFavsCount();
}

/**
 * Markup of a run of cards. In Newest order (not for site search, which is by relevance) a month
 * heading goes wherever the month changes between neighbours, so a month archive that runs into
 * the next older one reads as one stream.
 * @param {import("./parse.js").RepackItem[]} arr
 * @param {string} [prev]  month key of the card just before the run
 * @returns {string}
 */
function gridHtml(arr, prev = "") {
  const headings = state.sort === "newest" && !state.siteQuery;
  let out = "";
  for (const it of arr) {
    const k = monthKey(it.date);
    if (headings && k && prev && k !== prev) out += `<h2 class="fg-r-month" data-month="${k}">${escapeHtml(monthLabel(k))}</h2>`;
    if (k) prev = k;
    out += cardHtml(it);
  }
  return out;
}

/**
 * Add the cards of `arr` beyond the ones shown, when the ones shown are still its first cards
 * in the same order (the usual Newest case: older posts go last). Otherwise nothing is touched.
 * @param {import("./parse.js").RepackItem[]} arr  every game that should be visible
 * @returns {boolean}  false when the grid has to be rebuilt instead
 */
function appendGrid(arr) {
  const shown = gridEl.querySelectorAll(".fg-r-card");
  if (!shown.length || arr.length < shown.length) return false;
  for (let i = 0; i < shown.length; i++) if (shown[i].dataset.id !== arr[i].id) return false;
  if (arr.length > shown.length) {
    gridEl.insertAdjacentHTML("beforeend", gridHtml(arr.slice(shown.length), gridEl.lastElementChild?.dataset.month || ""));
  }
  return true;
}

/**
 * Remember which card sits at the top of the viewport (below the sticky header) before the grid
 * is rebuilt, so restoreAnchor() can keep it where it was. null when the page is at the top.
 * @returns {{id: string, y: number}|null}
 */
function gridAnchor() {
  if (!window.scrollY) return null;
  const below = root.querySelector(".fg-r-top").getBoundingClientRect().bottom;
  for (const c of gridEl.querySelectorAll(".fg-r-card")) {
    const r = c.getBoundingClientRect();
    if (r.bottom > below) return { id: c.dataset.id, y: r.top };
  }
  return null;
}

/** @param {{id: string, y: number}|null} anchor from gridAnchor() */
function restoreAnchor(anchor) {
  if (!anchor) return;
  const card = [...gridEl.querySelectorAll(".fg-r-card")].find((c) => c.dataset.id === anchor.id);
  if (card) window.scrollBy(0, card.getBoundingClientRect().top - anchor.y);
}

/** Saved count on the toolbar button. */
function syncFavsCount() {
  root.querySelector("#fg-r-favs-n").textContent = state.favs.size || "";
}

/** @param {boolean} on @returns {{title: string, label: string}} */
function favLabels(on) {
  return on
    ? { title: "Remove from saved", label: "Saved — click to remove" }
    : { title: "Save this repack", label: "Save this repack" };
}

/**
 * One click listener per region instead of one per card, bound once at boot: appended cards
 * work without wiring, and a full redraw costs no listeners. Links inside a card (Open post)
 * keep their default action.
 */
function wireGrid() {
  gridEl.addEventListener("click", (e) => {
    if (e.target.closest("#fg-r-clear")) {
      state.genre = "all"; state.sort = "newest"; state.onlyFavs = false;
      render();
      return;
    }
    const card = e.target.closest(".fg-r-card");
    const btn = e.target.closest("[data-act]");
    if (!card || (!btn && e.target.closest("a,button"))) return;
    const item = state.items.find((x) => x.id === card.dataset.id);
    if (!item) return;
    const act = btn?.dataset.act;
    if (!act || act === "open") openModal(item);
    else if (act === "fav") {
      state.favs.has(item.id) ? state.favs.delete(item.id) : state.favs.add(item.id);
      persist();
      if (state.onlyFavs) { render(); return; } // the card leaves the list
      const on = state.favs.has(item.id);
      const l = favLabels(on);
      btn.classList.toggle("on", on);
      btn.title = l.title;
      btn.setAttribute("aria-label", l.label);
      btn.setAttribute("aria-pressed", String(on));
      syncFavsCount();
    } else if (act === "magnet" && item.magnets[0]) {
      navigator.clipboard?.writeText(item.magnets[0].href).then(() => {
        const label = btn.innerHTML;
        btn.textContent = "Copied";
        setTimeout(() => { if (btn.isConnected) btn.innerHTML = label; }, 900);
      });
    }
  });
  moreEl.addEventListener("click", (e) => {
    const act = e.target.closest("[data-feed]")?.dataset.feed;
    if (act === "retry") feedRetry();
    else if (act === "more") feedLoadMore();
  });
}

/**
 * @param {import("./parse.js").RepackItem} it
 * @returns {string}
 */
function cardHtml(it) {
  const isFav = state.favs.has(it.id);
  const saving = it.savedPct != null ? `<span class="fg-r-badge save">−${Number(it.savedPct)}%</span>` : "";
  const cover = safeUrl(it.cover);
  const postUrl = safeUrl(it.url);
  const ver = it.version ? `<span class="fg-r-badge ver">${escapeHtml(it.version)}</span>` : "";
  const latest = it.isLatest ? `<span class="fg-r-badge new">NEW</span>` : "";
  const fav = favLabels(isFav);
  const hidden = isHidden(it); // only reachable while peeking (filtered() drops hidden games otherwise)
  const hiddenBadge = hidden ? `<span class="fg-r-badge">Hidden</span>` : "";
  const sizeLine = it.repackSizeStr
    ? `<div class="fg-r-sizes"><b>${escapeHtml(it.repackSizeStr.replace("Repack Size:", "").trim() || it.repackSizeStr)}</b>${it.origSizeStr ? `<span>from ${escapeHtml(it.origSizeStr.replace("Original Size:", "").trim())}</span>` : ""}</div>`
    : `<div class="fg-r-sizes"><span>No size parsed</span></div>`;
  return `
    <article class="fg-r-card${hidden ? " is-hidden" : ""}" data-id="${escapeHtml(it.id)}" data-month="${monthKey(it.date)}">
      <div class="fg-r-cover">
        ${cover ? `<img loading="lazy" decoding="async" src="${escapeHtml(cover)}" alt="${escapeHtml(it.name)}" />` : `<div class="fg-r-nocover">FG</div>`}
        <div class="fg-r-badges">${hiddenBadge}${latest}${ver}${saving}</div>
        <button class="fg-r-fav ${isFav ? "on" : ""}" data-act="fav" title="${fav.title}" aria-label="${fav.label}" aria-pressed="${isFav}">${fgIcon("bookmark")}</button>
      </div>
      <div class="fg-r-body">
        <div class="fg-r-cat">${escapeHtml(it.cat)}${it.dateShort ? ` · ${escapeHtml(it.dateShort)}` : ""}</div>
        <h3 class="fg-r-name" title="${escapeHtml(it.titleRaw)}">${escapeHtml(it.name)}</h3>
        ${sizeLine}
        <div class="fg-r-genres">${genreChipsHtml(genresOf(it), it.inferredGenres, FG_LIMITS.genresShown, userExtraTags(it))}</div>
        <p class="fg-r-desc">${escapeHtml(it.desc || "No description parsed from original post.")}</p>
        <div class="fg-r-actions">
          <button data-act="open">Details</button>
          ${it.magnets[0] ? `<button data-act="magnet" title="Copy first magnet link">${fgIcon("copy")}Copy magnet</button>` : ""}
          ${postUrl ? `<a href="${escapeHtml(postUrl)}" target="_blank" rel="noopener" class="fg-r-link">Open post${fgIcon("external")}</a>` : ""}
        </div>
      </div>
    </article>`;
}

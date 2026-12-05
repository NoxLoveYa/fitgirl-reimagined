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
  enrichPoke(); // cards of excerpts (search pages) are completed after this paint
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
  enrichPoke();
  return arr.length;
}

/**
 * Items that were completed from their full post (enrich.js): their cards or rows are redrawn in
 * place, one by one, keeping the scroll position and the focused control. Only when the new
 * genres hide a game or the sort puts one elsewhere is the grid rebuilt (anchored, like any redraw).
 * The counters and dropdowns follow either way. Items that were removed (no Repack Size once their
 * full post was read: enrich.js dropSizeless) leave through the same anchored rebuild: the scroll
 * anchor is the first card still standing, and focus moves to the card after the removed one.
 * @param {import("./parse.js").RepackItem[]} items  completed
 * @param {import("./parse.js").RepackItem[]} [dropped]  already gone from state.items
 */
function refreshItems(items, dropped = []) {
  if (!root || (!items.length && !dropped.length)) return;
  const arr = filtered();
  renderMeta(arr);
  const shown = [...gridEl.querySelectorAll(FG_ITEM_SELECTOR)];
  if (shown.length !== arr.length || shown.some((el, i) => el.dataset.id !== arr[i].id)) {
    const gone = new Set(dropped.map((d) => d.id));
    const at = shown.findIndex((el) => el.contains(document.activeElement));
    const heir = at >= 0 && gone.has(shown[at].dataset.id) ? shown.slice(at + 1).find((el) => !gone.has(el.dataset.id)) : null;
    renderGrid(arr, gone);
    if (heir) gridEl.querySelector(`[data-id="${CSS.escape(heir.dataset.id)}"] [data-act="open"]`)?.focus({ preventScroll: true });
    return;
  }
  const anchor = gridAnchor();
  const itemHtml = state.view === "list" ? rowHtml : cardHtml;
  for (const it of items) {
    const old = shown.find((el) => el.dataset.id === it.id);
    if (!old) continue;
    const focused = old.contains(document.activeElement) ? document.activeElement : null;
    const control = focused?.dataset.act ? `[data-act="${focused.dataset.act}"]` : focused?.tagName === "A" ? "a.fg-r-ib" : "";
    const tpl = document.createElement("template");
    tpl.innerHTML = itemHtml(it);
    old.replaceWith(tpl.content.firstElementChild);
    if (control) gridEl.querySelector(`[data-id="${CSS.escape(it.id)}"] ${control}`)?.focus({ preventScroll: true });
  }
  restoreAnchor(anchor);
}

/** @returns {string} the page's large title: site-search results, the month archive, or the latest posts */
function pageTitle() {
  if (state.siteQuery) return `Results for “${state.siteQuery}”`;
  if (state.month !== "latest") return state.archives.find((a) => a.key === state.month)?.label || monthLabel(state.month.replace("/", "-"));
  return "Latest repacks";
}

/**
 * Title, meta line, dropdowns and the mini pill's count.
 * @param {import("./parse.js").RepackItem[]} arr  the games shown
 */
function renderMeta(arr) {
  syncDropdowns();
  titleEl.textContent = pageTitle(); // text node: never parsed as HTML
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
  syncMini();
}

/** Status under the grid: loading, end of everything, load error, or paused on a narrow filter. */
function renderMore() {
  const status = feedStatus();
  if (moreEl.dataset.status === status) return;
  moreEl.dataset.status = status;
  moreEl.innerHTML = {
    "": "",
    loading: `<span class="fg-r-more-pill"><span class="fg-r-spin" aria-hidden="true"></span>Loading…</span>`,
    end: `<span class="fg-r-more-end">You've reached the end</span>`,
    error: `<span class="fg-r-more-pill">Couldn't load more · <button type="button" data-feed="retry">Retry</button></span>`,
    stalled: `<span class="fg-r-more-pill">No more matches in the next pages · <button type="button" data-feed="more">Load more</button></span>`,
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
        <div class="fg-r-pop-head"><h2 class="fg-r-sec-t">Popular this week</h2>
        <button type="button" class="fg-r-sm-btn" id="fg-r-pop-hide">Hide</button></div>
        <div class="fg-r-pop-list">${pop.map((p) => `
          <a class="fg-r-pop-item${Number(p.rank) <= FG_LIMITS.popularTop ? " is-top" : ""}${isPopularHidden(p) ? " is-hidden" : ""}" href="${escapeHtml(safeUrl(p.url))}" data-pop="${escapeHtml(p.url)}" title="${escapeHtml(p.title)}${isPopularHidden(p) ? " (hidden)" : ""}">
            <span class="fg-r-pop-rank">${Number(p.rank)}</span>
            ${safeUrl(p.cover) ? `<img loading="lazy" decoding="async" src="${escapeHtml(safeUrl(p.cover))}" alt="" />` : `<span class="fg-r-pop-nocover">FG</span>`}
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
    const extra = list.length > FG_LIMITS.upcomingShown;
    const open = state.upcomingOpen && extra;
    const shown = open ? list : list.slice(0, FG_LIMITS.upcomingShown);
    const dropped = state.upcoming.length - list.length;
    upcomingEl.innerHTML = `
        <div class="fg-r-up-head">
          <h2 class="fg-r-sec-t">Upcoming</h2>
          <span class="fg-r-up-count">${list.length} titles named in the source post${dropped ? ` · ${dropped} hidden` : ""}</span>
          <span class="fg-r-up-actions">
            <button type="button" class="fg-r-sm-btn" id="fg-r-up-copy">Copy list</button>
            <button type="button" class="fg-r-sm-btn" id="fg-r-up-hide">Hide</button>
          </span>
        </div>
        <ol class="fg-r-up-list" id="fg-r-up-list">${shown.map((u) => `<li><span class="fg-r-up-index" aria-hidden="true"></span><span>${escapeHtml(u)}</span></li>`).join("")}</ol>
        <div class="fg-r-up-foot">
          ${extra ? `<button type="button" class="fg-r-sm-btn" id="fg-r-up-toggle" aria-expanded="${open}" aria-controls="fg-r-up-list">${open ? "Show fewer" : `Show all (${list.length})`}</button>` : ""}
          <span>${extra ? (open ? `Showing all ${list.length}. ` : `Showing ${shown.length} of ${list.length}. `) : ""}Plain text from the original post, no links to open.</span>
        </div>`;
    upcomingEl.querySelector("#fg-r-up-hide").addEventListener("click", () => { state.showUpcoming = false; render(); });
    upcomingEl.querySelector("#fg-r-up-toggle")?.addEventListener("click", () => {
      state.upcomingOpen = !open;
      renderUpcoming();
      upcomingEl.querySelector("#fg-r-up-toggle").focus(); // the redraw replaced the button the reader was on
    });
    const copyBtn = upcomingEl.querySelector("#fg-r-up-copy");
    copyBtn.addEventListener("click", () => {
      navigator.clipboard?.writeText(list.join("\n")).then(() => {
        copyBtn.textContent = "Copied";
        copyBtn.classList.add("done");
        setTimeout(() => { if (copyBtn.isConnected) { copyBtn.textContent = "Copy list"; copyBtn.classList.remove("done"); } }, 1200);
      });
    });
  } else {
    upcomingEl.hidden = true;
    upcomingEl.innerHTML = "";
  }
}

/**
 * @param {import("./parse.js").RepackItem[]} arr
 * @param {Set<string>} [gone]  ids of cards about to disappear: never the scroll anchor
 */
function renderGrid(arr, gone) {
  const anchor = gridAnchor(gone);
  const hiddenN = state.peek ? 0 : state.items.filter(isHidden).length;
  const more = feedHasMore();
  gridEl.innerHTML = gridHtml(arr) ||
    `<div class="fg-r-empty"><p>No repacks match${more ? " in the pages loaded so far" : ""}.${hiddenN ? ` ${hiddenN} hidden.` : ""}</p><button type="button" id="fg-r-clear">Clear filters</button></div>`;
  restoreAnchor(anchor);

  // keep toolbar Saved button in sync when render is triggered elsewhere
  const favBtn = root.querySelector("#fg-r-favs");
  favBtn?.classList.toggle("on", state.onlyFavs);
  favBtn?.setAttribute("aria-pressed", String(state.onlyFavs));
  syncFavsCount();
}

/**
 * Markup of a run of cards (grid view) or rows (list view). In Newest order (not for site search,
 * which is by relevance) a month heading goes wherever the month changes between neighbours, so a
 * month archive that runs into the next older one reads as one stream.
 * @param {import("./parse.js").RepackItem[]} arr
 * @param {string} [prev]  month key of the item just before the run
 * @returns {string}
 */
function gridHtml(arr, prev = "") {
  const headings = state.sort === "newest" && !state.siteQuery;
  const itemHtml = state.view === "list" ? rowHtml : cardHtml;
  let out = "";
  for (const it of arr) {
    const k = monthKey(it.date);
    if (headings && k && prev && k !== prev) out += `<h2 class="fg-r-month" data-month="${k}">${escapeHtml(monthLabel(k))}</h2>`;
    if (k) prev = k;
    out += itemHtml(it);
  }
  return out;
}

/**
 * Add the cards or rows of `arr` beyond the ones shown, when the ones shown are still its first
 * items in the same order (the usual Newest case: older posts go last). Otherwise nothing is touched.
 * @param {import("./parse.js").RepackItem[]} arr  every game that should be visible
 * @returns {boolean}  false when the grid has to be rebuilt instead
 */
function appendGrid(arr) {
  const shown = gridEl.querySelectorAll(FG_ITEM_SELECTOR);
  if (!shown.length || arr.length < shown.length) return false;
  for (let i = 0; i < shown.length; i++) if (shown[i].dataset.id !== arr[i].id) return false;
  if (arr.length > shown.length) {
    gridEl.insertAdjacentHTML("beforeend", gridHtml(arr.slice(shown.length), gridEl.lastElementChild?.dataset.month || ""));
  }
  return true;
}

/**
 * Remember which card or row sits at the top of the viewport (below the sticky toolbar) before the
 * grid is rebuilt, so restoreAnchor() can keep it where it was. null when the page is at the top.
 * @param {Set<string>} [gone]  ids of cards that will not be there after the rebuild
 * @returns {{id: string, y: number}|null}
 */
function gridAnchor(gone) {
  if (!window.scrollY) return null;
  const below = root.querySelector(".fg-r-top").getBoundingClientRect().bottom;
  for (const c of gridEl.querySelectorAll(FG_ITEM_SELECTOR)) {
    const r = c.getBoundingClientRect();
    if (r.bottom > below && !gone?.has(c.dataset.id)) return { id: c.dataset.id, y: r.top };
  }
  return null;
}

/** @param {{id: string, y: number}|null} anchor from gridAnchor() */
function restoreAnchor(anchor) {
  if (!anchor) return;
  const card = [...gridEl.querySelectorAll(FG_ITEM_SELECTOR)].find((c) => c.dataset.id === anchor.id);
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
  root.addEventListener("error", coverFailed, true);
  gridEl.addEventListener("click", (e) => {
    if (e.target.closest("#fg-r-clear")) {
      state.genre = "all"; state.sort = "newest"; state.onlyFavs = false;
      render();
      return;
    }
    const card = e.target.closest(FG_ITEM_SELECTOR);
    const btn = e.target.closest("[data-act]");
    if (!card || (!btn && e.target.closest("a,button"))) return;
    const item = state.items.find((x) => x.id === card.dataset.id);
    if (!item) return;
    const act = btn?.dataset.act;
    if (!act || act === "open") openModal(item, card.querySelector('[data-act="open"]'));
    else if (act === "fav") {
      const on = toggleFav(item.id);
      if (state.onlyFavs) { render(); return; } // the card leaves the list
      const l = favLabels(on);
      btn.classList.toggle("on", on);
      btn.title = l.title;
      btn.setAttribute("aria-label", l.label);
      btn.setAttribute("aria-pressed", String(on));
      syncFavsCount();
    } else if (act === "magnet" && item.magnets[0]) {
      navigator.clipboard?.writeText(item.magnets[0].href).then(() => {
        const icon = btn.innerHTML;
        const label = btn.getAttribute("aria-label");
        btn.textContent = "Copied";
        btn.classList.add("done");
        btn.setAttribute("aria-label", "Copied");
        setTimeout(() => {
          if (!btn.isConnected) return;
          btn.innerHTML = icon;
          btn.classList.remove("done");
          btn.setAttribute("aria-label", label);
        }, 900);
      });
    }
  });
  moreEl.addEventListener("click", (e) => {
    const act = e.target.closest("[data-feed]")?.dataset.feed;
    if (act === "retry") feedRetry();
    else if (act === "more") feedLoadMore();
  });
}

/** @param {import("./parse.js").RepackItem} it @returns {string} the "−61%" badge, "" when the saving is unknown */
function savingBadgeHtml(it) {
  return it.savedPct != null
    ? `<span class="fg-r-badge save" title="Repack is ${Number(it.savedPct)}% smaller than the original">−${Number(it.savedPct)}%</span>`
    : "";
}

/**
 * Text badges of a card or row (never colour alone): Hidden (only while peeking: filtered() drops
 * hidden games otherwise) and New.
 * @param {import("./parse.js").RepackItem} it
 * @param {boolean} hidden
 * @returns {string}
 */
function flagBadgesHtml(it, hidden) {
  return `${hidden ? `<span class="fg-r-badge">Hidden</span>` : ""}${it.isLatest ? `<span class="fg-r-badge new">New</span>` : ""}`;
}

/**
 * Attributes of a cover <img>: its address, plus what coverFailed() needs when the image does not
 * load: `data-fgc` (0 = nothing failed yet, the marker of a cover) and `data-alt` (the post's other
 * images, space separated). Addresses are safe URLs (no spaces: the browser encodes them).
 * @param {string} cover
 * @param {string[]} [alternates]
 * @returns {string}  "" when there is no usable cover
 */
function coverAttrs(cover, alternates = []) {
  const src = safeUrl(cover);
  const alt = alternates.map((u) => safeUrl(u)).filter(Boolean).join(" ");
  return src ? `src="${escapeHtml(src)}" data-fgc="0"${alt ? ` data-alt="${escapeHtml(alt)}"` : ""}` : "";
}

/** @param {import("./parse.js").RepackItem} it @returns {string} cover image (lazy, safe URL) or the FG placeholder */
function coverHtml(it) {
  const attrs = coverAttrs(it.cover, it.covers);
  return attrs ? `<img loading="lazy" decoding="async" ${attrs} alt="" />` : `<div class="fg-r-nocover">FG</div>`;
}

/**
 * The one error listener of every cover image (cards, rows, the sheet, suggestions): capturing on
 * the overlay root, because an image's error event does not bubble, and no inline handler (the page's
 * CSP). A failed image gets its own address once more (the image hosts drop a connection now and
 * then: a retry recovered every failure measured), then the post's next image once, then the placeholder.
 * @param {Event} e
 */
function coverFailed(e) {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !("fgc" in img.dataset)) return;
  const alts = (img.dataset.alt || "").split(" ").filter(Boolean);
  if (img.dataset.fgc === "0") {
    img.dataset.fgc = "1";
    const src = img.getAttribute("src");
    setTimeout(() => { if (img.isConnected) img.src = src; }, FG_LIMITS.coverRetryMs);
  } else if (img.dataset.fgc === "1" && alts.length) {
    img.dataset.fgc = "2";
    img.dataset.alt = alts.slice(1).join(" ");
    img.src = alts[0];
  } else {
    const thumb = img.classList.contains("fg-r-sg-thumb");
    if (img.classList.contains("fg-r-m-bg")) {
      img.closest(".fg-r-m-bgw")?.remove(); // the blurred hero background is decoration: no placeholder
      return;
    }
    const placeholder = document.createElement(thumb ? "span" : "div");
    placeholder.className = thumb ? "fg-r-sg-thumb" : "fg-r-nocover";
    if (!thumb) placeholder.textContent = "FG";
    img.replaceWith(placeholder);
  }
}

/**
 * Repack size in green, then the original as a caption ("8.4 GB · of 21.7 GB", "from 75.8 GB · of 128.5 GB";
 * the dot is CSS). Only an excerpt not yet completed (or whose request failed) can lack a size here: a
 * complete post without one is dropped by the parser, an excerpt by enrich.js (isSizeless).
 * @param {import("./parse.js").RepackItem} it
 * @returns {string}
 */
function sizesHtml(it) {
  const caption = sizeCaption(it.origSizeStr);
  return it.repackSizeStr
    ? `<div class="fg-r-sizes"><b>${escapeHtml(it.repackSizeStr)}</b>${caption ? `<span class="fg-r-from">${escapeHtml(caption)}</span>` : ""}</div>`
    : `<div class="fg-r-sizes"><span>No size parsed</span></div>`;
}

/**
 * Genre chips of a card or row: official tags first, then inferred, then the user's own.
 * @param {import("./parse.js").RepackItem} it
 * @param {number} limit
 * @returns {string}
 */
function itemChipsHtml(it, limit) {
  const own = userExtraTags(it);
  return genreChipsHtml(officialFirst(genresOf(it), it.inferredGenres, own), it.inferredGenres, limit, own);
}

/**
 * Save toggle. `cls` is the look: the faux-glass button on a cover or an icon button in a row.
 * @param {import("./parse.js").RepackItem} it
 * @param {string} cls
 * @returns {string}
 */
function favBtnHtml(it, cls) {
  const on = state.favs.has(it.id);
  const l = favLabels(on);
  return `<button type="button" class="${cls}${on ? " on" : ""}" data-act="fav" title="${l.title}" aria-label="${l.label}" aria-pressed="${on}">${fgIcon("bookmark")}</button>`;
}

/** @param {import("./parse.js").RepackItem} it @returns {string} copy-first-magnet and open-post icon buttons */
function linkBtnsHtml(it) {
  const postUrl = safeUrl(it.url);
  return `${it.magnets[0] ? `<button type="button" class="fg-r-ib" data-act="magnet" title="Copy first magnet link" aria-label="Copy first magnet link">${fgIcon("copy")}</button>` : ""}
          ${postUrl ? `<a class="fg-r-ib" href="${escapeHtml(postUrl)}" target="_blank" rel="noopener" title="Open post on the original site" aria-label="Open post in a new tab">${fgIcon("external")}</a>` : ""}`;
}

/**
 * Poster card of the grid view. Tab order: title (opens the details), save, copy magnet, open post.
 * @param {import("./parse.js").RepackItem} it
 * @returns {string}
 */
function cardHtml(it) {
  const hidden = isHidden(it);
  const date = shortDate(it.date, it.dateShort);
  return `
    <article class="fg-r-card${hidden ? " is-hidden" : ""}" data-id="${escapeHtml(it.id)}" data-month="${monthKey(it.date)}">
      <div class="fg-r-cw">
        <div class="fg-r-cover">${coverHtml(it)}</div>
        <div class="fg-r-badges">${flagBadgesHtml(it, hidden)}${savingBadgeHtml(it)}</div>
      </div>
      <div class="fg-r-body">
        <h3 class="fg-r-name"><button type="button" data-act="open" title="${escapeHtml(it.titleRaw)}"><span>${escapeHtml(it.name)}</span></button></h3>
        ${favBtnHtml(it, "fg-r-fav")}
        ${it.version ? `<div class="fg-r-ver" title="${escapeHtml(it.version)}">${escapeHtml(it.version)}</div>` : ""}
        ${sizesHtml(it)}
        <div class="fg-r-genres">${itemChipsHtml(it, FG_LIMITS.genresShownCard)}</div>
        <div class="fg-r-cf">
          <span class="fg-r-date" title="${escapeHtml(it.dateShort)}">${escapeHtml(date)}</span>
          ${linkBtnsHtml(it)}
        </div>
      </div>
    </article>`;
}

/**
 * One row of the list view (inside a single solid list box).
 * @param {import("./parse.js").RepackItem} it
 * @returns {string}
 */
function rowHtml(it) {
  const hidden = isHidden(it);
  const meta = [it.version, shortDate(it.date, it.dateShort)].filter(Boolean).join(" · ");
  return `
    <article class="fg-r-row${hidden ? " is-hidden" : ""}" data-id="${escapeHtml(it.id)}" data-month="${monthKey(it.date)}">
      <div class="fg-r-thumb">${coverHtml(it)}</div>
      <div class="fg-r-rt">
        <h3 class="fg-r-name"><button type="button" data-act="open" title="${escapeHtml(it.titleRaw)}"><span>${escapeHtml(it.name)}</span></button>${flagBadgesHtml(it, hidden)}</h3>
        <div class="fg-r-ver" title="${escapeHtml(meta)}">${escapeHtml(meta)}</div>
      </div>
      <div class="fg-r-genres">${itemChipsHtml(it, FG_LIMITS.genresShownRow)}</div>
      <div class="fg-r-rsz">${sizesHtml(it)}${savingBadgeHtml(it) || "<span></span>"}</div>
      <div class="fg-r-acts">
        ${favBtnHtml(it, "fg-r-ib")}
        ${linkBtnsHtml(it)}
      </div>
    </article>`;
}

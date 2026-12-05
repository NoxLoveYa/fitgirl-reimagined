/* FitGirl Reimagined — infinite scroll: prefetch, buffer, reveal, back-navigation snapshot.
 * Data side only (R2): this file fetches and parses the site's next pages into state.feed;
 * render.js (R7) draws them. Flow: when the browser is idle the next page is fetched into
 * state.feed.buffer (at most FG_LIMITS.scrollAhead pages, one request at a time, never while the
 * tab is hidden); when the sentinel under the grid comes within FG_LIMITS.scrollMarginPct of the
 * viewport the oldest buffered page is shown at once and the next prefetch starts (R8: the UI
 * never waits on a request unless the buffer ran dry).
 */

/** The in-flight request's controller, so navigation, disabling and pagehide cancel it. */
let feedAbort = null;
let feedObserver = null;
/** The sentinel is within the observer margin. */
let feedInView = false;
/** Pending idle callback (0 = none). */
let feedIdle = 0;
/** Filters at the last render: a change gives a stalled feed a fresh empty-page budget. */
let feedSig = "";

/** Observe the sentinel, restore a back-navigation snapshot, start prefetching. Called once by main.js. */
function feedStart() {
  if (!("IntersectionObserver" in window)) return;
  feedObserver = new IntersectionObserver((entries) => {
    feedInView = entries[entries.length - 1].isIntersecting;
    renderMore();
    feedPoke();
  }, { rootMargin: `0px 0px ${FG_LIMITS.scrollMarginPct}% 0px` });
  feedObserver.observe(moreEl);
  // the reader scrolled by hand: the burst of pages shown without any input starts over
  for (const type of ["wheel", "touchmove", "keydown", "pointerdown"]) {
    window.addEventListener(type, feedInput, { passive: true });
  }
  document.addEventListener("visibilitychange", feedPoke);
  window.addEventListener("pagehide", () => { feedSave(); feedStop(); });
  // bfcache keeps the whole page alive on Back: nothing to restore, only resume
  window.addEventListener("pageshow", (e) => { if (e.persisted) feedPoke(); });
  feedRestore();
  feedSig = feedSignature();
  feedPoke();
}

/** Reader input (wheel, touch, key, pointer): pages shown from here on are a new burst. */
function feedInput() {
  state.feed.burst = 0;
}

/** Whether a page is still to come: buffered, or reachable by the next link. */
function feedHasMore() {
  return state.feed.buffer.length > 0 || !!state.feed.next;
}

/**
 * What the status line under the grid says. Derived, never stored (R7).
 * @returns {""|"loading"|"end"|"error"|"stalled"}
 */
function feedStatus() {
  const f = state.feed;
  if (!state.items.length) return "";
  if (f.stalled) return "stalled";
  if (f.buffer.length) return "";
  if (f.failed) return "error";
  if (!f.next) return f.listing ? "end" : ""; // a single post has no "end" to reach
  return f.busy && feedInView ? "loading" : "";
}

/** Everything in state that decides which posts are visible (a change resets the empty-page budget). */
function feedSignature() {
  return [
    state.genre, state.onlyFavs, state.peek,
    state.hiddenGenres.join("\n"), state.hiddenPosts.size, JSON.stringify(state.userTags),
  ].join("\t");
}

/** After a full render: a new filter resets a stalled feed, and the grid height changed, so look again. */
function feedSync() {
  if (!feedObserver) return;
  const sig = feedSignature();
  if (sig !== feedSig) {
    feedSig = sig;
    state.feed.empty = 0;
    state.feed.burst = 0;
    state.feed.stalled = false;
    renderMore();
  }
  feedRecheck();
}

/** Ask the observer for a fresh reading of the sentinel (observing again delivers one at once). */
function feedRecheck() {
  if (!feedObserver) return;
  feedObserver.unobserve(moreEl);
  feedObserver.observe(moreEl);
}

/**
 * Do whatever is due now: show a buffered page when the reader is at the sentinel, and keep the
 * buffer topped up. Safe to call at any time; every guard lives here.
 */
function feedPoke() {
  const f = state.feed;
  if (!feedObserver || !state.enabled) return;
  if (feedInView && !f.stalled && f.buffer.length) { feedReveal(); return; }
  if (f.busy || f.failed || !f.next || f.buffer.length >= FG_LIMITS.scrollAhead || document.hidden) return;
  if (feedInView && !f.stalled) { feedCancelIdle(); feedFetch(); return; } // the reader is waiting: no idle delay
  if (feedIdle) return;
  feedIdle = window.requestIdleCallback
    ? window.requestIdleCallback(feedIdleRun, { timeout: FG_LIMITS.scrollIdleTimeoutMs })
    : setTimeout(feedIdleRun, FG_LIMITS.scrollIdleFallbackMs);
}

/** The idle moment of a prefetch has come (not while the tab is hidden: visibilitychange pokes again). */
function feedIdleRun() {
  feedIdle = 0;
  if (!document.hidden) feedFetch();
}

function feedCancelIdle() {
  if (!feedIdle) return;
  window.cancelIdleCallback ? window.cancelIdleCallback(feedIdle) : clearTimeout(feedIdle);
  feedIdle = 0;
}

/** Cancel the in-flight request and pending prefetch (disabled overlay, navigation). */
function feedStop() {
  feedAbort?.abort();
  feedAbort = null;
  feedCancelIdle();
  state.feed.busy = false;
}

/**
 * Fetch one listing page and parse it in a detached document (no scripts run, no images load).
 * @param {string} url
 * @param {AbortSignal} signal
 * @returns {Promise<{items: import("./parse.js").RepackItem[], next: string}|null>}  null on any failure
 */
function fetchListing(url, signal) {
  return fetch(url, { credentials: "same-origin", signal })
    .then((r) => { if (!r.ok) throw new Error("http " + r.status); return r.text(); })
    .then((html) => parseListing(new DOMParser().parseFromString(html, "text/html")))
    .catch(() => null);
}

/** Fetch the next page into the buffer. One request at a time. */
async function feedFetch() {
  const f = state.feed;
  if (f.busy || !f.next || !state.enabled) return;
  f.busy = true;
  f.failed = false;
  feedAbort = new AbortController();
  const { signal } = feedAbort;
  const month = f.month;
  renderMore();
  const page = await fetchListing(f.next, signal);
  if (signal.aborted) return; // feedStop already reset busy; a newer request may be running
  f.busy = false;
  if (page) {
    const after = feedAfter(page.next, month, state.archives);
    f.buffer.push({ items: page.items, next: after.next, month: after.month });
    f.next = after.next;
    f.month = after.month;
  } else {
    f.failed = true;
  }
  renderMore();
  feedPoke();
}

/**
 * Show the oldest buffered page: dedupe it into state.items, add its cards, count it as empty
 * when it brought no visible card. Then look at the sentinel again: still in view shows the next,
 * until FG_LIMITS.scrollBurstMax pages came with no reader input in between (sparse filter).
 */
function feedReveal() {
  const f = state.feed;
  const page = f.buffer.shift();
  const items = freshItems(state.items, page.items);
  const before = filtered().length;
  state.items.push(...items);
  f.loaded.push({ items, next: page.next, month: page.month });
  rememberGenres(items.flatMap((i) => i.genres));
  f.empty = renderAppended() > before ? 0 : f.empty + 1;
  f.burst++;
  if (f.empty >= FG_LIMITS.scrollEmptyBurst || f.burst >= FG_LIMITS.scrollBurstMax) f.stalled = true;
  renderMore();
  feedRecheck();
}

/** Retry button after a failed request. */
function feedRetry() {
  state.feed.failed = false;
  renderMore();
  feedPoke();
}

/** "Load more" button after a narrow filter stopped auto-loading. */
function feedLoadMore() {
  state.feed.stalled = false;
  state.feed.empty = 0;
  state.feed.burst = 0;
  renderMore();
  feedPoke();
}

/** @returns {string} path and query of this listing (the origin is fixed): what a snapshot belongs to */
function feedPath() {
  return location.pathname + location.search;
}

/** @returns {string} the listing the stored snapshot belongs to, "" when there is none or it is unreadable */
function feedStoredPath() {
  try {
    return JSON.parse(sessionStorage.getItem(FG_SNAPSHOT.key) || "null")?.path || "";
  } catch {
    return "";
  }
}

/**
 * A repack as stored in the snapshot: screenshots are left out. They are cheap to lose (the
 * sheet simply has no Screenshots block) and take a share of the quota; magnets and torrent
 * pages stay, because the card's "Copy magnet" button and the sheet read them straight from
 * the item and would show a wrong "No magnet parsed" without them.
 * @param {import("./parse.js").RepackItem} it
 * @returns {import("./parse.js").RepackItem}
 */
function feedSlim(it) {
  return { ...it, screenshots: [] };
}

/**
 * Save the pages loaded so far and the scroll position for Back (session only). Whole pages,
 * at most FG_LIMITS.snapshotItems items; halved until it fits the storage quota. There is ONE
 * snapshot for the site, so a listing that has pages to save replaces the previous one; a page
 * with nothing to save (the first page only, a single post) clears only its own. The first page
 * is not saved: Back reloads it from the site.
 */
function feedSave() {
  try {
    let pages = [];
    let n = 0;
    for (const p of state.feed.loaded) {
      if (n + p.items.length > FG_LIMITS.snapshotItems) break;
      pages.push({ items: p.items.map(feedSlim), next: p.next, month: p.month });
      n += p.items.length;
    }
    if (!pages.length) {
      if (feedStoredPath() === feedPath()) sessionStorage.removeItem(FG_SNAPSHOT.key);
      return;
    }
    sessionStorage.removeItem(FG_SNAPSHOT.key); // frees the old snapshot's share of the quota first
    while (pages.length) {
      try {
        sessionStorage.setItem(FG_SNAPSHOT.key, JSON.stringify({ v: FG_SNAPSHOT.version, path: feedPath(), pages, y: Math.round(window.scrollY) }));
        return;
      } catch { // quota: keep fewer pages
        pages = pages.slice(0, pages.length >> 1);
      }
    }
  } catch { /* storage blocked: Back simply starts at the first page */ }
}

/**
 * Whether a value parsed from storage has the full shape of a RepackItem (parse.js typedef).
 * The field lists are in FG_SNAPSHOT.fields: a new item field means a new entry there and a new
 * FG_SNAPSHOT.version.
 * @param {any} it
 * @returns {boolean}
 */
function feedValidItem(it) {
  const f = FG_SNAPSHOT.fields;
  const isLinks = (v) => Array.isArray(v) && v.every((l) => l && typeof l.label === "string" && typeof l.href === "string");
  return !!it && typeof it === "object"
    && f.text.every((k) => typeof it[k] === "string")
    && f.textOrNull.every((k) => it[k] === null || typeof it[k] === "string")
    && f.textLists.every((k) => Array.isArray(it[k]) && it[k].every((s) => typeof s === "string"))
    && f.linkLists.every((k) => isLinks(it[k]))
    && f.numberOrNull.every((k) => it[k] === null || (typeof it[k] === "number" && Number.isFinite(it[k])))
    && f.flags.every((k) => typeof it[k] === "boolean")
    && (it.isLatest === undefined || typeof it.isLatest === "boolean");
}

/**
 * @param {any} p  a stored page
 * @returns {boolean}
 */
function feedValidPage(p) {
  return !!p && Array.isArray(p.items) && p.items.every(feedValidItem)
    && (p.next === "" || isSiteUrl(p.next)) && typeof p.month === "string";
}

/**
 * On Back/Forward: put the saved pages back and the scroll position. A normal visit or reload
 * ignores the snapshot, as does one of another listing or of an older format. Every item is
 * validated and the new state is built apart from `state`: it is committed only when all of it
 * passed AND render() worked, else state is rolled back and the snapshot dropped. Never throws.
 */
function feedRestore() {
  try {
    if (performance.getEntriesByType("navigation")[0]?.type !== "back_forward") return;
    const snap = JSON.parse(sessionStorage.getItem(FG_SNAPSHOT.key) || "null");
    if (snap?.v !== FG_SNAPSHOT.version || snap.path !== feedPath()) return;
    if (!Array.isArray(snap.pages) || !snap.pages.length) return;
    const f = state.feed;
    const before = { items: state.items, loaded: f.loaded, next: f.next, month: f.month };
    const items = [...state.items];
    const loaded = [];
    let next = f.next;
    let month = f.month;
    for (const p of snap.pages) {
      if (!feedValidPage(p)) throw new Error("invalid snapshot page");
      const fresh = freshItems(items, p.items);
      items.push(...fresh);
      loaded.push({ items: fresh, next: p.next, month: p.month });
      next = p.next;
      month = p.month;
    }
    state.items = items;
    f.loaded = loaded;
    f.next = next;
    f.month = month;
    try {
      render();
    } catch (e) {
      state.items = before.items;
      f.loaded = before.loaded;
      f.next = before.next;
      f.month = before.month;
      try { render(); } catch { /* the first page's own render failed too: nothing more to do */ }
      throw e;
    }
    rememberGenres(state.items.flatMap((i) => i.genres));
    // the browser's own restore would run before the cards exist
    history.scrollRestoration = "manual";
    requestAnimationFrame(() => { window.scrollTo(0, Number(snap.y) || 0); history.scrollRestoration = "auto"; });
  } catch (e) {
    console.warn("[FG-R] snapshot dropped:", e);
    try { sessionStorage.removeItem(FG_SNAPSHOT.key); } catch { /* storage blocked */ }
  }
}

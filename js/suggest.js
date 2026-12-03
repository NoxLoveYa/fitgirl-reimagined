/* FitGirl Reimagined — search suggestions.
 * Live dropdown under the overlay search box. Typing never filters the grid:
 * once the box holds FG_LIMITS.suggestMinChars characters, the site's REST
 * API (HTML search page as fallback) is queried in the background, parsed in a
 * detached document and listed here with cover thumbs. Focusing or clicking
 * the box re-shows the matches for its text. Picking a row opens the post in
 * the details sheet (sheet.js). Hidden games are left out (suggestVisible).
 * Rule R8: the dropdown opens instantly ("Searching…"), data fills in later,
 * suggestSeq discards stale answers, suggestCache holds one promise per query.
 */

/** @type {Map<string, Promise<import("./parse.js").RepackItem[]>>} */
const suggestCache = new Map();
/**
 * Resolved results per lower-cased query (successes only), for synchronous re-show.
 * @type {Map<string, import("./parse.js").RepackItem[]>}
 */
const suggestDone = new Map();

/** The dropdown panel, its status line (aria-live, outside the listbox) and the listbox of options. */
let suggestEl;
let suggestStatusEl;
let suggestList;
let suggestSeq = 0;
let suggestTimer = 0;
/** @type {import("./parse.js").RepackItem[]} */
let suggestItems = [];
let suggestActive = -1;
let suggestQuery = "";
/** How many matches the last list left out because their game is hidden. */
let suggestHidden = 0;

/**
 * Hidden games are not suggested (unless peeking); the count is kept for the list's footer.
 * @param {import("./parse.js").RepackItem[]} items
 * @returns {import("./parse.js").RepackItem[]}
 */
function suggestVisible(items) {
  const shown = state.peek ? items : items.filter((it) => !isHidden(it));
  suggestHidden = items.length - shown.length;
  return shown;
}

/** Wire the combobox. Needs the shell's #fg-r-search, #fg-r-sg, #fg-r-sg-status and #fg-r-sg-list. */
function initSuggest() {
  suggestEl = root.querySelector("#fg-r-sg");
  suggestStatusEl = root.querySelector("#fg-r-sg-status");
  suggestList = root.querySelector("#fg-r-sg-list");
  searchInput.addEventListener("input", lookupSuggest);
  searchInput.addEventListener("keydown", onSuggestKey);
  searchInput.addEventListener("blur", closeSuggest);
  // re-show the matches for the text already typed: on focus (click, Tab, "/"),
  // and on a click while still focused with the list closed (after Esc / outside click)
  searchInput.addEventListener("focus", lookupSuggest);
  searchInput.addEventListener("click", () => { if (suggestEl.hidden) lookupSuggest(); });
  // mousedown (not click) so the input keeps focus: no blur closes the list first
  suggestEl.addEventListener("mousedown", (e) => {
    e.preventDefault();
    const row = e.target.closest('[role="option"]');
    if (row) pickSuggest(Number(row.dataset.i));
  });
  suggestEl.addEventListener("mouseover", (e) => {
    const row = e.target.closest('[role="option"]');
    if (row) setSuggestActive(Number(row.dataset.i));
  });
}

/**
 * Collapse whitespace so "elden  ring" and "elden ring" share one request.
 * @param {string} s
 * @returns {string}
 */
function suggestNormalize(s) {
  return s.replace(/\s+/g, " ").trim();
}

/**
 * Keep only repack posts, capped at the list size.
 * @param {(import("./parse.js").RepackItem|null)[]} items
 * @returns {import("./parse.js").RepackItem[]}
 */
function suggestKeep(items) {
  return items.filter((it) => it && !FG_RE.nonRepackTitle.test(it.titleRaw)).slice(0, FG_LIMITS.suggestMax);
}

/**
 * Primary source: the REST API returns each post's full HTML, cover included.
 * Each post is wrapped in a detached <article> shaped like the site's own, so
 * parseArticle (the one parser) reads it. The HTML is only parsed in a
 * detached document, never injected into the page. Rejects on any failure.
 * Parsed items carry the same fields fetchPopular would produce for the post,
 * so they seed popCache: picking a row opens the sheet without a second fetch.
 * @param {string} q  normalized query
 * @returns {Promise<import("./parse.js").RepackItem[]>}
 */
function fetchSuggestionsRest(q) {
  return fetch(fgSuggestUrl(q), { credentials: "same-origin" })
    .then((r) => { if (!r.ok) throw new Error("http " + r.status); return r.json(); })
    .then((posts) => {
      if (!Array.isArray(posts)) throw new Error("unexpected REST payload");
      const items = posts.map((post) => {
        const dateText = new Date(post.date).toLocaleDateString(FG_LOCALE, FG_DATE_FORMAT);
        const doc = new DOMParser().parseFromString(
          `<article><h1 class="entry-title"><a href="${escapeHtml(post.link)}">${post.title.rendered}</a></h1>` +
          `<time datetime="${escapeHtml(post.date)}">${escapeHtml(dateText)}</time>` +
          `<div class="entry-content">${post.content.rendered}</div></article>`,
          "text/html"
        );
        return parseArticle(doc.querySelector("article"));
      });
      const kept = suggestKeep(items);
      for (const it of kept) if (!popCache.has(it.url)) popCache.set(it.url, Promise.resolve(it));
      return kept;
    });
}

/**
 * Fallback source: the site's HTML search page. Excerpts only, so no covers
 * and no magnets: these items must not seed popCache. Rejects on any failure.
 * @param {string} q  normalized query
 * @returns {Promise<import("./parse.js").RepackItem[]>}
 */
function fetchSuggestionsHtml(q) {
  return fetch(fgSearchUrl(q), { credentials: "same-origin" })
    .then((r) => { if (!r.ok) throw new Error("http " + r.status); return r.text(); })
    .then((html) => {
      const doc = new DOMParser().parseFromString(html, "text/html");
      return suggestKeep([...doc.querySelectorAll("article")].map((a) => parseArticle(a)));
    });
}

/**
 * Fetch + parse matches, cached per query (REST first, HTML search page if
 * REST fails). Never rejects: a total failure resolves to [] and is evicted
 * so a retry can succeed. Successes are also kept in suggestDone, so a known
 * query can be painted synchronously. An empty answer from the HTML fallback is
 * not trusted (it may be a block page or a markup change): shown, never cached.
 * @param {string} q  normalized query
 * @returns {Promise<import("./parse.js").RepackItem[]>}
 */
function fetchSuggestions(q) {
  const key = q.toLowerCase();
  if (!suggestCache.has(key)) {
    suggestCache.set(key, fetchSuggestionsRest(q)
      .then((items) => ({ items, fallback: false }))
      .catch(() => fetchSuggestionsHtml(q).then((items) => ({ items, fallback: true })))
      .then(({ items, fallback }) => {
        if (fallback && !items.length) {
          suggestCache.delete(key);
          return items;
        }
        suggestDone.set(key, items);
        rememberGenres(items.flatMap((it) => it.genres));
        return items;
      })
      .catch(() => { suggestCache.delete(key); return []; }));
  }
  return suggestCache.get(key);
}

/**
 * Show the dropdown for the box's current text (typing, focus, click, ↓).
 * A query already answered paints at once with no "Searching…" flash.
 */
function lookupSuggest() {
  clearTimeout(suggestTimer);
  const token = ++suggestSeq;
  const q = suggestNormalize(searchInput.value);
  if (q.length < FG_LIMITS.suggestMinChars) { closeSuggest(); return; }
  suggestQuery = q;
  const key = q.toLowerCase();
  if (suggestDone.has(key)) {
    suggestItems = suggestVisible(suggestDone.get(key));
    paintSuggest(false);
    return;
  }
  suggestItems = [];
  suggestHidden = 0;
  paintSuggest(true);
  // a query already in flight needs no debounce
  const wait = suggestCache.has(key) ? 0 : FG_SUGGEST_DEBOUNCE_MS;
  suggestTimer = setTimeout(() => {
    fetchSuggestions(q).then((items) => {
      if (token !== suggestSeq) return; // a newer keystroke (or a close) won
      suggestItems = suggestVisible(items);
      paintSuggest(false);
    });
  }, wait);
}

/**
 * Render the dropdown. Sole writer of #fg-r-sg-status and #fg-r-sg-list: the status text lives
 * outside the listbox (a listbox holds options only), the options inside it.
 * @param {boolean} loading
 */
function paintSuggest(loading) {
  suggestActive = -1;
  const q = escapeHtml(suggestQuery);
  let html = "";
  let status;
  if (loading) {
    status = "Searching…";
  } else {
    status = [suggestItems.length ? "" : "No matches", suggestHidden ? `${suggestHidden} hidden` : ""].filter(Boolean).join(" · ");
    html += suggestItems.map((it, i) => {
      // excerpts (fallback source) run the size field into the next sentence: keep only the size itself
      const size = it.repackSizeStr?.match(FG_RE.sizeToken)?.[0];
      // a row without a cover keeps an empty box so titles stay aligned
      const cover = safeUrl(it.cover);
      const thumb = cover
        ? `<img class="fg-r-sg-thumb" src="${escapeHtml(cover)}" alt="" loading="lazy" />`
        : `<span class="fg-r-sg-thumb"></span>`;
      return `
      <div class="fg-r-sg-row" role="option" id="fg-r-sg-${i}" data-i="${i}" aria-selected="false">
        ${thumb}
        <span class="fg-r-sg-title">${escapeHtml(it.titleRaw)}</span>
        ${size ? `<span class="fg-r-sg-size">${escapeHtml(size)}</span>` : ""}
      </div>`;
    }).join("");
    const n = suggestItems.length;
    html += `<div class="fg-r-sg-row fg-r-sg-all" role="option" id="fg-r-sg-${n}" data-i="${n}" aria-selected="false">Search all results for “${q}”</div>`;
  }
  suggestStatusEl.textContent = status;
  suggestStatusEl.hidden = !status;
  suggestList.setAttribute("aria-busy", String(loading));
  suggestList.innerHTML = html;
  suggestEl.hidden = false;
  searchInput.setAttribute("aria-expanded", "true");
  searchInput.removeAttribute("aria-activedescendant");
}

function closeSuggest() {
  suggestSeq++; // drop any answer still in flight
  clearTimeout(suggestTimer);
  if (!suggestEl) return;
  suggestEl.hidden = true;
  suggestActive = -1;
  searchInput.setAttribute("aria-expanded", "false");
  searchInput.removeAttribute("aria-activedescendant");
}

/** @param {number} i  option index, -1 for none */
function setSuggestActive(i) {
  suggestActive = i;
  suggestList.querySelectorAll('[role="option"]').forEach((row) => {
    const on = Number(row.dataset.i) === i;
    row.setAttribute("aria-selected", String(on));
    if (on) {
      searchInput.setAttribute("aria-activedescendant", row.id);
      row.scrollIntoView({ block: "nearest" });
    }
  });
  if (i < 0) searchInput.removeAttribute("aria-activedescendant");
}

/** @param {number} i  option index; past the last result = "search all" */
function pickSuggest(i) {
  const it = suggestItems[i];
  closeSuggest();
  if (!it) {
    location.href = fgSearchUrl(suggestQuery);
    return;
  }
  openPopular({ rank: 0, title: it.titleRaw, short: it.name, cover: it.cover, url: it.url });
}

/** @param {KeyboardEvent} e */
function onSuggestKey(e) {
  const open = !suggestEl.hidden;
  if (e.key === "Escape" && open) {
    // closes the list first; keep it from clearing the box or reaching main.js's closeModal
    e.preventDefault();
    e.stopPropagation();
    closeSuggest();
  } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    if (!open) {
      if (e.key === "ArrowDown" && suggestNormalize(searchInput.value).length >= FG_LIMITS.suggestMinChars) {
        e.preventDefault();
        lookupSuggest();
      }
      return;
    }
    const count = suggestList.querySelectorAll('[role="option"]').length;
    if (!count) return;
    e.preventDefault();
    const step = e.key === "ArrowDown" ? 1 : -1;
    setSuggestActive((suggestActive + step + count + (suggestActive < 0 && step < 0 ? 1 : 0)) % count);
  } else if (e.key === "Enter" && open && suggestActive >= 0) {
    // highlighted row wins; shell.js skips Enter once defaultPrevented
    e.preventDefault();
    pickSuggest(suggestActive);
  }
}

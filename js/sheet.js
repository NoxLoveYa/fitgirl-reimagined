/* FitGirl Reimagined — details sheet (modal).
 * Rule R8: the sheet opens instantly in all cases. Same-page posts render
 * immediately; off-page posts show a skeleton that fills in on fetch, with
 * hover-prefetch making most clicks instant. sheetToken discards stale fills.
 * While it is open the page behind is inert and cannot scroll, Tab stays inside the sheet, and
 * closing it returns focus to whatever opened it.
 */

/** @type {Map<string, Promise<import("./parse.js").RepackItem|null>>} */
const popCache = new Map();

/**
 * Fetch + parse a popular post, cached per URL. Never rejects (null on failure).
 * @param {import("./parse.js").PopularEntry} p
 * @returns {Promise<import("./parse.js").RepackItem|null>}
 */
function fetchPopular(p) {
  if (!popCache.has(p.url)) {
    popCache.set(p.url, fetch(p.url, { credentials: "same-origin" })
      .then((r) => { if (!r.ok) throw new Error("http " + r.status); return r.text(); })
      .then((html) => {
        const doc = new DOMParser().parseFromString(html, "text/html");
        const art = [...doc.querySelectorAll("article")].find(
          (a) => !FG_RE.upcomingTitle.test(a.querySelector("h1")?.innerText || "")
        );
        return (art && parseArticle(art)) || null;
      })
      .catch(() => null));
  }
  return popCache.get(p.url);
}

let sheetToken = 0;
/**
 * What opened the sheet, so closing can give focus back. `sel` finds it again when a redraw
 * (hiding or saving from the sheet re-renders the grid and the rail) replaced the element.
 * @type {{el: Element|null, sel: string}}
 */
let sheetOpener = { el: null, sel: "" };

/** Wire the sheet's backdrop click and keyboard (Tab trap, Escape in the tag box). Needs the shell's #fg-r-modal-back. */
function initSheet() {
  const back = root.querySelector("#fg-r-modal-back");
  back.addEventListener("click", (e) => { if (e.target === back) closeModal(); });
  back.addEventListener("keydown", onSheetKey);
}

/** @param {KeyboardEvent} e */
function onSheetKey(e) {
  if (e.key === "Escape" && e.target.id === "fg-r-m-tag" && e.target.value) {
    // the tag box needs Escape first: it clears the text; the next Escape closes the sheet
    e.preventDefault();
    e.stopPropagation();
    e.target.value = "";
    return;
  }
  if (e.key !== "Tab") return;
  const modal = root.querySelector("#fg-r-modal");
  const stops = [...modal.querySelectorAll(FG_FOCUSABLE)].filter((el) => el.getClientRects().length);
  if (!stops.length) { e.preventDefault(); return; }
  const active = document.activeElement;
  const first = stops[0];
  const last = stops[stops.length - 1];
  const outside = !modal.contains(active) || active === modal;
  if (e.shiftKey && (active === first || outside)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (active === last || outside)) { e.preventDefault(); first.focus(); }
}

/**
 * Remember what to focus when the sheet closes.
 * @param {Element|null} [hint]  the opener when the click did not focus it (a card cover)
 */
function rememberOpener(hint = null) {
  const el = hint || document.activeElement;
  if (!el || el === document.body || el === document.documentElement) { sheetOpener = { el: null, sel: "" }; return; }
  const item = el.closest?.(FG_ITEM_SELECTOR);
  const pop = el.closest?.("[data-pop]");
  const sel = item ? `[data-id="${CSS.escape(item.dataset.id)}"] [data-act="open"]`
    : pop ? `[data-pop="${CSS.escape(pop.dataset.pop)}"]` : "";
  sheetOpener = { el, sel };
}

/** Give focus back to the opener (found again by selector if it was redrawn), else the first card or row. */
function restoreOpener() {
  const { el, sel } = sheetOpener;
  sheetOpener = { el: null, sel: "" };
  const target = (el?.isConnected ? el : sel && root.querySelector(sel)) || gridEl.querySelector('[data-act="open"]');
  target?.focus({ preventScroll: true });
  // focusing the search box re-lists its matches; coming back from a picked suggestion should not pop that open
  if (target === searchInput) closeSuggest();
}

/**
 * Lock or release the page behind the sheet: no scroll (the scrollbar's gutter stays, so nothing
 * shifts) and inert, so Tab, clicks and assistive tech stay in the sheet.
 * @param {boolean} on
 */
function setSheetLock(on) {
  document.documentElement.classList.toggle("fg-r-lock", on);
  root.querySelectorAll(":scope > :not(#fg-r-modal-back)").forEach((el) => { el.inert = on; });
  const mini = document.querySelector("#fg-r-mini"); // outside root, so it is locked by hand
  if (mini) mini.inert = on;
}

/**
 * @param {string} html
 * @param {import("./parse.js").RepackItem|null} [it]  the post shown, for its save, hide and tag controls
 * @param {Element|null} [opener]  what to focus on close when the click did not focus it
 * @returns {Element} the modal element
 */
function openSheet(html, it = null, opener = null) {
  const back = root.querySelector("#fg-r-modal-back");
  const modal = root.querySelector("#fg-r-modal");
  if (back.hidden) {
    rememberOpener(opener);
    setSheetLock(true);
  }
  back.hidden = false;
  modal.innerHTML = html;
  wireModal(modal, it);
  return modal;
}

/**
 * @param {Element} modal
 * @param {import("./parse.js").RepackItem|null} [it]
 */
function wireModal(modal, it = null) {
  const close = modal.querySelector("#fg-r-m-close");
  close?.addEventListener("click", closeModal);
  // on open focus goes to Close; when the skeleton is swapped for the post, only if it lost focus
  if (!modal.contains(document.activeElement) || document.activeElement === modal) close?.focus();
  modal.querySelectorAll("[data-mag]").forEach((b) => b.addEventListener("click", () => copyMagnet(b)));
  if (!it) return;
  const save = modal.querySelector("[data-save]");
  save?.addEventListener("click", () => {
    syncSaveBtn(save, toggleFav(it.id));
    render(); // the card, row and Saved count behind the sheet follow
  });
  wireManage(modal, it);
}

/**
 * Copy a magnet link and confirm in place for a moment ("Copied", like the cards).
 * @param {HTMLElement} btn  carries the link in data-mag
 */
function copyMagnet(btn) {
  if (btn.classList.contains("done")) return;
  navigator.clipboard?.writeText(btn.dataset.mag).then(() => {
    const label = btn.innerHTML;
    btn.textContent = "Copied";
    btn.classList.add("done");
    setTimeout(() => {
      if (!btn.isConnected) return;
      btn.innerHTML = label;
      btn.classList.remove("done");
    }, FG_COPIED_MS);
  }).catch(() => {});
}

/**
 * Chips of the sheet header: the game's genres plus the user's own tags.
 * @param {import("./parse.js").RepackItem} it
 * @returns {string}
 */
function sheetChipsHtml(it) {
  const genres = genresOf(it);
  return genreChipsHtml(genres, it.inferredGenres, genres.length, userExtraTags(it));
}

/**
 * Save toggle of the hero: a pressed button, text and filled icon on top of the colour.
 * @param {import("./parse.js").RepackItem} it
 * @returns {string}
 */
function saveBtnHtml(it) {
  const on = state.favs.has(it.id);
  const l = favLabels(on);
  return `<button type="button" class="fg-r-m-btn${on ? " on" : ""}" data-save title="${l.title}" aria-label="${l.label}" aria-pressed="${on}">${fgIcon("bookmark")}<span>${on ? "Saved" : "Save"}</span></button>`;
}

/** @param {HTMLElement} btn  the save toggle @param {boolean} on */
function syncSaveBtn(btn, on) {
  const l = favLabels(on);
  btn.classList.toggle("on", on);
  btn.title = l.title;
  btn.setAttribute("aria-label", l.label);
  btn.setAttribute("aria-pressed", String(on));
  btn.querySelector("span").textContent = on ? "Saved" : "Save";
}

/**
 * Hide / Unhide button and the tag editor: the user's tags with a remove button each, and an
 * input suggesting every known genre. Contents of #fg-r-m-manage.
 * @param {import("./parse.js").RepackItem} it
 * @returns {string}
 */
function manageHtml(it) {
  const key = normUrl(it.url);
  const manual = state.hiddenPosts.has(key);
  const byGenre = !manual && isHidden(it) ? genresOf(it).filter(isHiddenGenre) : [];
  const own = state.userTags[key] || [];
  const mine = new Set(genresOf(it).map(genreKey));
  return `
      <div class="fg-r-m-mrow">
        <button type="button" class="fg-r-m-btn" data-hide>${manual ? "Unhide" : "Hide this game"}</button>
        ${byGenre.length ? `<span class="fg-r-muted">Hidden by genre: ${escapeHtml(byGenre.join(", "))}. Change it in the Hide menu.</span>` : ""}
      </div>
      <div class="fg-r-m-mrow">
        <span class="fg-r-m-mlabel">Your tags</span>
        <div class="fg-r-genres">${own.map((t) => `<span class="fg-r-genre-user" title="Your tag">${escapeHtml(t)}<button type="button" data-untag="${escapeHtml(t)}" aria-label="Remove tag ${escapeHtml(t)}" title="Remove tag">${fgIcon("close")}</button></span>`).join("")}</div>
        <input id="fg-r-m-tag" class="fg-r-m-input" list="fg-r-tag-list" maxlength="${FG_LIMITS.userTagChars}" placeholder="Add your own tag" aria-label="Add your own tag" autocomplete="off" />
        <button type="button" class="fg-r-m-btn" data-addtag>Add tag</button>
      </div>
      <datalist id="fg-r-tag-list">${knownGenreList().filter((g) => !mine.has(genreKey(g))).map((g) => `<option value="${escapeHtml(g)}"></option>`).join("")}</datalist>`;
}

/**
 * Wire the hide button and the tag editor of the open sheet. Each change is saved by the
 * store, the sheet's chips and controls are redrawn in place (focus kept) and render() runs so
 * the grid, rail and counters behind the sheet follow.
 * @param {Element} modal
 * @param {import("./parse.js").RepackItem} it
 */
function wireManage(modal, it) {
  const box = modal.querySelector("#fg-r-m-manage");
  if (!box) return;
  const changed = (focusSel) => {
    box.innerHTML = manageHtml(it);
    modal.querySelector("#fg-r-m-chips").innerHTML = sheetChipsHtml(it);
    wireManage(modal, it);
    render();
    box.querySelector(focusSel)?.focus();
  };
  box.querySelector("[data-hide]").addEventListener("click", () => { toggleHiddenPost(it.url); changed("[data-hide]"); });
  box.querySelectorAll("[data-untag]").forEach((b) => b.addEventListener("click", () => {
    removeUserTag(it.url, b.dataset.untag);
    changed("#fg-r-m-tag");
  }));
  const input = box.querySelector("#fg-r-m-tag");
  const add = () => { if (addUserTag(it.url, input.value)) changed("#fg-r-m-tag"); };
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); add(); }
  });
  box.querySelector("[data-addtag]").addEventListener("click", add);
}

/**
 * Popular rail click → details sheet, opened instantly.
 * @param {import("./parse.js").PopularEntry} p
 */
function openPopular(p, opener = null) {
  const token = ++sheetToken;
  const direct = state.items.find((x) => normUrl(x.url) === normUrl(p.url));
  if (direct && !direct.partial) { openModal(direct, opener); return; }
  const modal = openSheet(loadingSheetHtml(p), null, opener);
  fetchPopular(p).then((parsed) => {
    // a listed post that was only an excerpt is completed by what was fetched: its card follows
    const done = parsed && direct ? mergeEnriched([parsed]) : [];
    if (done.length) refreshItems(done);
    if (token !== sheetToken || !isModalOpen()) return;
    const it = parsed && direct ? direct : parsed;
    modal.innerHTML = it ? modalBodyHtml(it) : errorSheetHtml(p);
    wireModal(modal, it);
  });
}

/**
 * A post listed only as an excerpt (a search page, enrichment still pending) has no magnets or
 * description to show: it opens as the loading skeleton and fills in from the fetched post, never
 * as a sheet claiming "No magnet parsed".
 * @param {import("./parse.js").RepackItem} it
 * @param {Element|null} [opener]  the control that was used, when a click does not focus it
 */
function openModal(it, opener = null) {
  if (it.partial) {
    openPopular({ rank: 0, title: it.titleRaw, short: it.name, cover: it.cover, url: it.url }, opener);
    return;
  }
  sheetToken++;
  openSheet(modalBodyHtml(it), it, opener);
}

/**
 * The frame the three sheet states (post, skeleton, error) share: Close, the hero with its
 * blurred cover background, the cover, kicker and title, then whatever each state puts after them.
 * @param {{cover: string, covers?: string[], kicker: string, title: string, info: string, body?: string, busy?: boolean}} o
 * @returns {string}
 */
function sheetFrameHtml({ cover, covers = [], kicker, title, info, body = "", busy = false }) {
  const attrs = coverAttrs(cover, covers);
  return `
      <button type="button" class="fg-r-m-close" id="fg-r-m-close" aria-label="Close dialog" title="Close (Esc)">${fgIcon("close")}</button>
      <div class="fg-r-m-scroll"${busy ? ' aria-busy="true"' : ""}>
        <div class="fg-r-m-hero">
          ${attrs ? `<div class="fg-r-m-bgw" aria-hidden="true"><img class="fg-r-m-bg" ${attrs} alt="" /></div>` : ""}
          <div class="fg-r-m-cover">${attrs ? `<img ${attrs} alt="" />` : `<div class="fg-r-nocover">FG</div>`}</div>
          <div class="fg-r-m-info">
            <div class="fg-r-m-kicker">${escapeHtml(kicker)}</div>
            <h2 class="fg-r-m-title" id="fg-r-m-title">${escapeHtml(title)}</h2>
            ${info}
          </div>
        </div>
        ${body}
      </div>`;
}

/**
 * The five spec tiles; a tile without a value is left out.
 * @param {import("./parse.js").RepackItem} it
 * @returns {string}
 */
function sheetTilesHtml(it) {
  const tiles = [
    ["Repack", it.repackSizeStr, true],
    ["Original", it.origSizeStr, false],
    ["You save", it.savedPct != null && `${Number(it.savedPct)}%`, false],
    ["Studio", it.company, false],
    ["Languages", it.languages, false],
  ].filter(([, v]) => v);
  return tiles.length
    ? `<dl class="fg-r-m-tiles">${tiles.map(([k, v, green]) => `<div class="fg-r-m-tile"><dt>${k}</dt><dd${green ? ' class="g"' : ""} title="${escapeHtml(v)}">${escapeHtml(v)}</dd></div>`).join("")}</dl>`
    : "";
}

/**
 * @param {import("./parse.js").RepackItem} it
 * @returns {string}
 */
function modalBodyHtml(it) {
  // every link comes from parsed or fetched content: only safe schemes reach an href/src
  const postUrl = safeUrl(it.url);
  const magnets = it.magnets.filter((m) => safeUrl(m.href, FG_MAGNET_PROTOCOLS));
  const torrents = it.torrents.filter((t) => safeUrl(t.href));
  const shots = it.screenshots.filter((s) => safeUrl(s));
  const left = !!it.desc || shots.length > 0;
  const info = `
            ${sheetTilesHtml(it)}
            <div class="fg-r-genres big" id="fg-r-m-chips">${sheetChipsHtml(it)}</div>
            <div class="fg-r-m-act">
              ${magnets[0] ? `<button type="button" class="fg-r-m-btn primary" data-mag="${escapeHtml(magnets[0].href)}">${fgIcon("copy")}<span>Copy magnet</span></button>` : ""}
              ${saveBtnHtml(it)}
              ${postUrl ? `<a class="fg-r-m-btn" href="${escapeHtml(postUrl)}" target="_blank" rel="noopener">${fgIcon("external")}<span>Open post</span></a>` : ""}
            </div>`;
  const body = `
        <div class="fg-r-m-body${left ? "" : " is-solo"}">
          ${left ? `<div class="fg-r-m-col">
            ${it.desc ? `<h3 class="fg-r-m-h">About</h3><p class="fg-r-m-desc">${escapeHtml(it.desc)}</p>` : ""}
            ${shots.length ? `<h3 class="fg-r-m-h">Screenshots</h3><div class="fg-r-m-shots">${shots.map((s, i) => `<a href="${escapeHtml(s)}" target="_blank" rel="noopener" aria-label="Screenshot ${i + 1} (opens in a new tab)"><img loading="lazy" src="${escapeHtml(s)}" alt="" /></a>`).join("")}</div>` : ""}
          </div>` : ""}
          <div class="fg-r-m-col">
            <h3 class="fg-r-m-h">Magnets</h3>
            ${magnets.length
              ? `<div class="fg-r-m-rows">${magnets.map((m) => {
                const label = escapeHtml(m.label.slice(0, FG_LIMITS.magnetLabelChars));
                return `<div class="fg-r-m-row"><span title="${label}">${label}</span><button type="button" class="fg-r-m-copy" data-mag="${escapeHtml(m.href)}" aria-label="Copy magnet: ${label}">Copy</button><a href="${escapeHtml(m.href)}" aria-label="Open magnet: ${label}">Open</a></div>`;
              }).join("")}</div>`
              : `<p class="fg-r-muted">No magnet parsed on the list page. Open the post.</p>`}
            <h3 class="fg-r-m-h">Torrent pages</h3>
            ${torrents.length
              ? `<div class="fg-r-m-rows">${torrents.map((t) => `<a class="fg-r-m-row" href="${escapeHtml(t.href)}" target="_blank" rel="noopener"><span>${escapeHtml(t.label)}</span>${fgIcon("external")}</a>`).join("")}</div>`
              : `<p class="fg-r-muted">None listed.</p>`}
            ${postUrl ? `<a class="fg-r-m-open" href="${escapeHtml(postUrl)}" target="_blank" rel="noopener">Open full original post (mirrors, install notes)${fgIcon("external")}</a>` : ""}
          </div>
          <section class="fg-r-m-group" aria-labelledby="fg-r-m-manage-h">
            <h3 class="fg-r-m-h" id="fg-r-m-manage-h">Manage</h3>
            <div class="fg-r-m-manage" id="fg-r-m-manage">${manageHtml(it)}</div>
          </section>
        </div>`;
  return sheetFrameHtml({ cover: it.cover, covers: it.covers, kicker: `${it.cat}${it.dateShort ? ` · ${it.dateShort}` : ""}`, title: it.titleRaw, info, body });
}

/**
 * Skeleton of a post being fetched: the loaded sheet's layout with shimmer blocks.
 * @param {import("./parse.js").PopularEntry} p
 * @returns {string}
 */
function loadingSheetHtml(p) {
  const sk = (cls) => `<div class="fg-r-sk ${cls}"></div>`;
  const postUrl = safeUrl(p.url);
  const info = `
            <p class="fg-r-muted" role="status">Fetching post details…</p>
            <div class="fg-r-m-tiles" aria-hidden="true">${sk("fg-r-sk-tile").repeat(5)}</div>
            <div class="fg-r-m-act">
              ${sk("fg-r-sk-btn")}${sk("fg-r-sk-btn")}
              ${postUrl ? `<a class="fg-r-m-btn" href="${escapeHtml(postUrl)}" target="_blank" rel="noopener">${fgIcon("external")}<span>Open post</span></a>` : ""}
            </div>`;
  const body = `
        <div class="fg-r-m-body" aria-hidden="true">
          <div class="fg-r-m-col">
            ${sk("fg-r-sk-h")}${sk("fg-r-sk-line")}${sk("fg-r-sk-line")}${sk("fg-r-sk-line short")}
          </div>
          <div class="fg-r-m-col">
            ${sk("fg-r-sk-h")}${sk("fg-r-sk-row")}${sk("fg-r-sk-row")}
            ${sk("fg-r-sk-h")}${sk("fg-r-sk-row")}
          </div>
        </div>`;
  return sheetFrameHtml({ cover: p.cover, kicker: sheetKicker(p), title: p.title, info, body, busy: true });
}

/**
 * Same frame as the post, with a message and the way out: the original post.
 * @param {import("./parse.js").PopularEntry} p
 * @returns {string}
 */
function errorSheetHtml(p) {
  const postUrl = safeUrl(p.url);
  const info = `
            <p class="fg-r-muted" role="alert">Could not load the post details.${postUrl ? " Open the original post instead." : ""}</p>
            ${postUrl ? `<div class="fg-r-m-act"><a class="fg-r-m-btn primary" href="${escapeHtml(postUrl)}" target="_blank" rel="noopener">${fgIcon("external")}<span>Open post</span></a></div>` : ""}`;
  return sheetFrameHtml({ cover: p.cover, kicker: sheetKicker(p), title: p.title, info });
}

/** @returns {boolean} whether the details sheet is showing */
function isModalOpen() {
  const back = root?.querySelector("#fg-r-modal-back");
  return !!back && !back.hidden;
}

/** Close the sheet, release the page and give focus back to the opener. Does nothing when it is shut. */
function closeModal() {
  const back = root?.querySelector("#fg-r-modal-back");
  if (!back || back.hidden) return;
  back.hidden = true;
  setSheetLock(false);
  restoreOpener();
}

/**
 * Kicker line of the details sheet: rail rank for popular rows, plain text for search suggestions (rank 0).
 * @param {import("./parse.js").PopularEntry} p
 * @returns {string}  plain text (callers escape it)
 */
function sheetKicker(p) {
  return p.rank ? `Most popular · #${Number(p.rank)}` : "Search result";
}

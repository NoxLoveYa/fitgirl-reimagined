/* FitGirl Reimagined — details sheet (modal).
 * Rule R8: the sheet opens instantly in all cases. Same-page posts render
 * immediately; off-page posts show a skeleton that fills in on fetch, with
 * hover-prefetch making most clicks instant. sheetToken discards stale fills.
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
 * @param {string} html
 * @param {import("./parse.js").RepackItem|null} [it]  the post shown, for its hide/tag controls
 * @returns {Element} the modal element
 */
function openSheet(html, it = null) {
  const back = root.querySelector("#fg-r-modal-back");
  const modal = root.querySelector("#fg-r-modal");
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
  close?.focus();
  modal.querySelectorAll("[data-mag]").forEach((b) => b.addEventListener("click", () => {
    navigator.clipboard?.writeText(b.dataset.mag);
    b.textContent = "Copied";
  }));
  if (it) wireManage(modal, it);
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
      <button type="button" data-hide>${manual ? "Unhide" : "Hide this game"}</button>
      ${byGenre.length ? `<span class="fg-r-muted">Hidden by genre: ${escapeHtml(byGenre.join(", "))}. Change it in the Hide menu.</span>` : ""}
      <div class="fg-r-genres">${own.map((t) => `<span class="fg-r-genre-user" title="Your tag">${escapeHtml(t)}<button type="button" data-untag="${escapeHtml(t)}" aria-label="Remove tag ${escapeHtml(t)}" title="Remove tag">${fgIcon("close")}</button></span>`).join("")}</div>
      <input id="fg-r-m-tag" list="fg-r-tag-list" maxlength="${FG_LIMITS.userTagChars}" placeholder="Add your own tag" aria-label="Add your own tag" autocomplete="off" />
      <button type="button" data-addtag>Add tag</button>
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
function openPopular(p) {
  const token = ++sheetToken;
  const direct = state.items.find((x) => normUrl(x.url) === normUrl(p.url));
  if (direct) { openModal(direct); return; }
  const modal = openSheet(loadingSheetHtml(p));
  fetchPopular(p).then((parsed) => {
    if (token !== sheetToken || root.querySelector("#fg-r-modal-back").hidden) return;
    modal.innerHTML = parsed ? modalBodyHtml(parsed) : errorSheetHtml(p);
    wireModal(modal, parsed);
  });
}

/**
 * @param {import("./parse.js").RepackItem} it
 */
function openModal(it) {
  sheetToken++;
  openSheet(modalBodyHtml(it), it);
}

/**
 * @param {import("./parse.js").RepackItem} it
 * @returns {string}
 */
function modalBodyHtml(it) {
  // every link comes from parsed or fetched content: only safe schemes reach an href/src
  const cover = safeUrl(it.cover);
  const postUrl = safeUrl(it.url);
  const magnets = it.magnets.filter((m) => safeUrl(m.href, FG_MAGNET_PROTOCOLS));
  const torrents = it.torrents.filter((t) => safeUrl(t.href));
  const shots = it.screenshots.filter((s) => safeUrl(s));
  return `
      <div class="fg-r-m-head">
        <div>
          <div class="fg-r-cat">${escapeHtml(it.cat)}${it.dateShort ? ` · ${escapeHtml(it.dateShort)}` : ""}</div>
          <h2>${escapeHtml(it.titleRaw)}</h2>
          <div class="fg-r-m-specs">
            ${it.company ? `<span><b>Studio:</b> ${escapeHtml(it.company)}</span>` : ""}
            ${it.languages ? `<span><b>Langs:</b> ${escapeHtml(it.languages)}</span>` : ""}
            ${it.origSizeStr ? `<span><b>Original:</b> ${escapeHtml(it.origSizeStr)}</span>` : ""}
            ${it.repackSizeStr ? `<span><b>Repack:</b> ${escapeHtml(it.repackSizeStr)}</span>` : ""}
            ${it.savedPct != null ? `<span class="fg-r-badge save">Save ${Number(it.savedPct)}%</span>` : ""}
          </div>
          <div class="fg-r-genres big" id="fg-r-m-chips">${sheetChipsHtml(it)}</div>
        </div>
        <button id="fg-r-m-close" aria-label="Close dialog" title="Close (Esc)">${fgIcon("close")}</button>
      </div>
      <div class="fg-r-m-manage" id="fg-r-m-manage">${manageHtml(it)}</div>
      <div class="fg-r-m-grid">
        <div>${cover ? `<img class="fg-r-m-cover" src="${escapeHtml(cover)}" alt="" />` : ""}<p class="fg-r-m-desc">${escapeHtml(it.desc || "")}</p>
        ${postUrl ? `<a class="fg-r-m-open" href="${escapeHtml(postUrl)}" target="_blank" rel="noopener">Open full original post (mirrors, install notes)</a>` : ""}</div>
        <div>
          <h4>Torrents / magnets</h4>
          ${magnets.length ? magnets.map((m) => `<div class="fg-r-m-row"><span>${escapeHtml(m.label.slice(0, 80))}</span><button data-mag="${escapeHtml(m.href)}">Copy</button> <a href="${escapeHtml(m.href)}">Open</a></div>`).join("") : "<p class='fg-r-muted'>No magnet parsed on list page — open the post.</p>"}
          <h4>Torrent pages</h4>
          ${torrents.length ? torrents.map((t) => `<div class="fg-r-m-row"><a href="${escapeHtml(t.href)}" target="_blank" rel="noopener">${escapeHtml(t.label)}</a></div>`).join("") : "<p class='fg-r-muted'>—</p>"}
          ${shots.length ? `<h4>Screenshots</h4><div class="fg-r-m-shots">${shots.map((s) => `<a href="${escapeHtml(s)}" target="_blank" rel="noopener"><img loading="lazy" src="${escapeHtml(s)}" /></a>`).join("")}</div>` : ""}
        </div>
      </div>`;
}

/**
 * @param {import("./parse.js").PopularEntry} p
 * @returns {string}
 */
function loadingSheetHtml(p) {
  return `
      <div class="fg-r-m-head">
        <div>
          <div class="fg-r-cat">${sheetKicker(p)}</div>
          <h2>${escapeHtml(p.title)}</h2>
          <div class="fg-r-m-specs"><span>Fetching post details…</span></div>
        </div>
        <button id="fg-r-m-close" aria-label="Close dialog" title="Close (Esc)">${fgIcon("close")}</button>
      </div>
      <div class="fg-r-m-grid">
        <div>${safeUrl(p.cover) ? `<img class="fg-r-m-cover" src="${escapeHtml(safeUrl(p.cover))}" alt="" />` : ""}
        <div class="fg-r-sk" style="height:14px;margin-top:12px"></div>
        <div class="fg-r-sk" style="height:14px;width:82%"></div>
        <div class="fg-r-sk" style="height:14px;width:68%"></div></div>
        <div>
          <h4>Torrents / magnets</h4>
          <div class="fg-r-sk" style="height:38px"></div>
          <div class="fg-r-sk" style="height:38px"></div>
          <h4>Torrent pages</h4>
          <div class="fg-r-sk" style="height:38px"></div>
        </div>
      </div>`;
}

/**
 * @param {import("./parse.js").PopularEntry} p
 * @returns {string}
 */
function errorSheetHtml(p) {
  return `
      <div class="fg-r-m-head">
        <div>
          <div class="fg-r-cat">${sheetKicker(p)}</div>
          <h2>${escapeHtml(p.title)}</h2>
        </div>
        <button id="fg-r-m-close" aria-label="Close dialog" title="Close (Esc)">${fgIcon("close")}</button>
      </div>
      <p class="fg-r-muted">Could not load the post details. Open the original post instead:</p>
      ${safeUrl(p.url) ? `<p><a class="fg-r-m-open" href="${escapeHtml(safeUrl(p.url))}" target="_blank" rel="noopener">Open original post</a></p>` : ""}`;
}

/** @returns {boolean} whether the details sheet is showing */
function isModalOpen() {
  const back = root?.querySelector("#fg-r-modal-back");
  return !!back && !back.hidden;
}

function closeModal() {
  const back = root?.querySelector("#fg-r-modal-back");
  if (back) back.hidden = true;
}

/**
 * Kicker line of the details sheet: rail rank for popular rows, plain text for search suggestions (rank 0).
 * @param {import("./parse.js").PopularEntry} p
 * @returns {string}
 */
function sheetKicker(p) {
  return p.rank ? `Most popular \u00b7 #${p.rank}` : "Search result";
}

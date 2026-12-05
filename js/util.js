/* FitGirl Reimagined — pure helpers. Rule R4: no DOM, no state, no I/O here. */

/**
 * Escape a string for interpolation into HTML.
 * @param {unknown} s
 * @returns {string}
 */
function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

/**
 * HTML for `text` with every word of `query` (case-insensitive) wrapped in <mark>. The text is
 * escaped piece by piece (matches and the text between them), so nothing is escaped twice, an
 * entity is never split by a match ("amp" does not match inside "&amp;"), and regex characters in
 * the query ("c++", "(") are matched literally.
 * @param {unknown} text
 * @param {string} query
 * @returns {string}
 */
function highlightMatch(text, query) {
  const raw = String(text ?? "");
  const words = [...new Set(String(query ?? "").trim().split(FG_RE.spaces).filter(Boolean))]
    .sort((a, b) => b.length - a.length)
    .map((w) => w.replace(FG_RE.regexSpecials, "\\$&"));
  if (!words.length) return escapeHtml(raw);
  const re = new RegExp(words.join("|"), "gi");
  let out = "";
  let last = 0;
  for (const m of raw.matchAll(re)) {
    out += escapeHtml(raw.slice(last, m.index)) + `<mark>${escapeHtml(m[0])}</mark>`;
    last = m.index + m[0].length;
  }
  return out + escapeHtml(raw.slice(last));
}

/**
 * Decode the HTML entities REST responses leave in text fields (tag names, titles).
 * @param {string} s
 * @returns {string}
 */
function decodeEntities(s) {
  const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
  return String(s ?? "").replace(FG_RE.entity, (m, dec, hex, name) => {
    if (name) return named[name.toLowerCase()];
    const cp = dec ? Number(dec) : parseInt(hex, 16);
    return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
  });
}

/**
 * Genre chips markup. Chips the user added and chips inferred automatically are marked
 * (class + tooltip) so they never pass for the post's official tags.
 * @param {string[]} genres     Merged list
 * @param {string[]} inferred   Subset of `genres` that was inferred
 * @param {number} [limit]      Most chips to show (default: all)
 * @param {string[]} [user]     Subset of `genres` the user added by hand
 * @returns {string}
 */
function genreChipsHtml(genres, inferred, limit = genres.length, user = []) {
  // the kind is also spelled out in visually hidden text and a tooltip: the dashed outline and
  // the dot are shapes, but a screen reader needs words (R11)
  return genres.slice(0, limit).map((g) => user.includes(g)
    ? `<span class="fg-r-genre-user" title="Your tag">${escapeHtml(g)}<span class="fg-r-sr"> (your tag)</span></span>`
    : (inferred || []).includes(g)
      ? `<span class="fg-r-genre-inferred" title="Inferred from description">${escapeHtml(g)}<span class="fg-r-sr"> (inferred from description)</span></span>`
      : `<span>${escapeHtml(g)}</span>`
  ).join("");
}

/**
 * Genres in the order a card shows them: the NSFW label always first (a card with room for two
 * chips must never push it off behind official tags), then the post's own tags, then the ones
 * inferred from its description, then the user's own. Stable within a kind.
 * @param {string[]} genres
 * @param {string[]} [inferred]  Subset of `genres` that was inferred
 * @param {string[]} [user]      Subset of `genres` the user added by hand
 * @returns {string[]}
 */
function officialFirst(genres, inferred = [], user = []) {
  const kind = (g) => (g === FG_NSFW.label ? -1 : user.includes(g) ? 2 : inferred.includes(g) ? 1 : 0);
  return genres.map((g, i) => ({ g, i })).sort((a, b) => kind(a.g) - kind(b.g) || a.i - b.i).map((x) => x.g);
}

/**
 * An http: image URL on a host known to serve it over https (FG_RE.httpsHost) with the scheme
 * upgraded, so the browser never has to block or guess at mixed content. Anything else is returned unchanged.
 * @param {string} u  absolute URL
 * @returns {string}
 */
function upgradeHttps(u) {
  try {
    const url = new URL(u);
    if (url.protocol !== "http:" || !FG_RE.httpsHost.test(url.hostname)) return u;
    url.protocol = "https:";
    return url.href;
  } catch {
    return u;
  }
}

/**
 * "Dec 2" for a post's ISO datetime; `fallback` (the site's own date text) when it has none.
 * @param {string} iso
 * @param {string} [fallback]
 * @returns {string}
 */
function shortDate(iso, fallback = "") {
  const t = Date.parse(iso || "");
  return Number.isNaN(t) ? fallback : new Date(t).toLocaleDateString(FG_LOCALE, FG_SHORT_DATE_FORMAT);
}

/**
 * A URL that is safe to put in an href/src, else "". Content parsed from the site or fetched from
 * its API is untrusted text: `javascript:` and `data:` links must never reach the DOM.
 * @param {unknown} u
 * @param {string[]} [allowed]  URL schemes accepted (FG_MAGNET_PROTOCOLS where a magnet is expected)
 * @returns {string}
 */
function safeUrl(u, allowed = FG_WEB_PROTOCOLS) {
  try {
    return typeof u === "string" && allowed.includes(new URL(u).protocol) ? u : "";
  } catch {
    return "";
  }
}

/**
 * Whether a URL is on the site's own host (same rule for the next link and a restored snapshot).
 * @param {unknown} u
 * @returns {boolean}
 */
function isSiteUrl(u) {
  try {
    return typeof u === "string" && new URL(u).hostname === FG_HOST;
  } catch {
    return false;
  }
}

/**
 * Parse "13.1 GB" / "830 MB" into gigabytes.
 * @param {string|null} s
 * @returns {number|null}
 */
function gbToNum(s) {
  if (!s) return null;
  const m = s.replace(",", ".").match(/([\d.]+)\s*(GB|MB)/i);
  if (!m) return null;
  let v = parseFloat(m[1]);
  if (/MB/i.test(m[2])) v = v / 1024;
  return v;
}

/**
 * The caption of a post's original size on a card or row: "of 21.7 GB". A leading "from" of the
 * value itself ("from 128.5 GB" of a selective download) is dropped, so it never reads "of from …".
 * @param {string|null|undefined} orig  origSizeStr
 * @returns {string}  "" when the post has no original size
 */
function sizeCaption(orig) {
  const size = String(orig ?? "").replace(FG_RE.sizeFromPrefix, "").trim();
  return size ? `of ${size}` : "";
}

/**
 * Normalize post URLs for comparison (trailing slash is inconsistent).
 * @param {string} u
 * @returns {string}
 */
function normUrl(u) {
  return (u || "").replace(/\/$/, "");
}

/**
 * "YYYY-MM" of a post's ISO datetime ("" when it has none).
 * @param {string} iso
 * @returns {string}
 */
function monthKey(iso) {
  const m = String(iso || "").match(FG_RE.isoMonth);
  return m ? `${m[1]}-${m[2]}` : "";
}

/**
 * Heading text for a month key ("2026-11" -> "November 2026").
 * @param {string} key  from monthKey()
 * @returns {string}
 */
function monthLabel(key) {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(FG_LOCALE, FG_MONTH_FORMAT);
}

/**
 * The incoming posts not in `have` yet, each URL once (trailing slash ignored).
 * @template {{url: string}} T
 * @param {{url: string}[]} have
 * @param {T[]} incoming
 * @returns {T[]}
 */
function freshItems(have, incoming) {
  const seen = new Set(have.map((i) => normUrl(i.url)));
  return incoming.filter((i) => {
    const k = normUrl(i.url);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * Last path segment of a post URL ("…/the-alters/" -> "the-alters").
 * @param {string} u
 * @returns {string}
 */
function slugOf(u) {
  return normUrl(u).split("/").pop() || "";
}

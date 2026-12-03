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
  return genres.slice(0, limit).map((g) => user.includes(g)
    ? `<span class="fg-r-genre-user" title="Your tag">${escapeHtml(g)}</span>`
    : (inferred || []).includes(g)
      ? `<span class="fg-r-genre-inferred" title="Inferred, not an official site tag">${escapeHtml(g)}</span>`
      : `<span>${escapeHtml(g)}</span>`
  ).join("");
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

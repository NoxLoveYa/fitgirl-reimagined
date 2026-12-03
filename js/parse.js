/* FitGirl Reimagined — source-page parsers.
 * Rule R5: parsers are pure (Element in, plain data out) and never touch
 * overlay state, so they stay testable without a browser.
 */

/**
 * @typedef {Object} RepackItem
 * @property {string} id
 * @property {string} name            Short display name (version stripped)
 * @property {string} titleRaw        Full post title
 * @property {string} url             Canonical post URL
 * @property {string} cat             Category label
 * @property {string} date            ISO datetime (for sorting)
 * @property {string} dateShort       Display date
 * @property {string[]} genres         Official tags first, then inferred ones (merged list); an inferred NSFW goes first
 * @property {string[]} inferredGenres Subset of `genres` inferred from the tags or description text
 * @property {string|null} company
 * @property {string|null} languages
 * @property {string|null} origSizeStr
 * @property {string|null} repackSizeStr
 * @property {number|null} origGB
 * @property {number|null} repackGB
 * @property {number|null} savedPct
 * @property {string|null} version
 * @property {string} cover
 * @property {string} desc
 * @property {{label:string,href:string}[]} magnets
 * @property {{label:string,href:string}[]} torrents
 * @property {string[]} screenshots
 * @property {boolean} [isLatest]     Attached by collect(), not the parser
 */

/**
 * @typedef {Object} PopularEntry
 * @property {number} rank
 * @property {string} title
 * @property {string} short
 * @property {string} cover
 * @property {string} url
 */

/**
 * Comparison key for tags: case, spaces and punctuation ignored
 * ("Open-world" = "Open World", "Co-op" = "Coop").
 * @param {string} s
 * @returns {string}
 */
function genreKey(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, "");
}

/**
 * How often a keyword occurs in the text, skipping negated or compared uses
 * ("not a horror game", "unlike other roguelikes").
 * @param {string} text
 * @param {RegExp} re
 * @returns {number}
 */
function genreMentions(text, re) {
  const g = new RegExp(re.source, re.flags + "g");
  let n = 0;
  let m;
  while ((m = g.exec(text))) {
    if (!m[0]) { g.lastIndex++; continue; }
    const before = text.slice(Math.max(0, m.index - FG_LIMITS.genreNegationChars), m.index);
    if (!FG_RE.genreNegation.test(before)) n++;
  }
  return n;
}

/**
 * Union of tag lists: one entry per genreKey (first spelling wins), alphabetical.
 * @param {...string[]} lists
 * @returns {string[]}
 */
function uniqueGenres(...lists) {
  const seen = new Map();
  for (const list of lists) {
    for (const g of list || []) {
      const k = genreKey(g);
      if (k && !seen.has(k)) seen.set(k, g);
    }
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

/**
 * A typed tag in its canonical spelling: spaces collapsed, length capped, and respelled to the
 * entry of `pool` with the same genreKey ("nsfw" -> "NSFW"). "" when nothing usable is left.
 * @param {string} name
 * @param {string[]} pool  Known spellings
 * @returns {string}
 */
function canonGenre(name, pool) {
  const t = String(name ?? "").replace(/\s+/g, " ").trim().slice(0, FG_LIMITS.userTagChars).trim();
  const k = genreKey(t);
  return k ? (pool || []).find((g) => genreKey(g) === k) || t : "";
}

/**
 * Whether a post is adult content: an official adult tag, one strong description phrase,
 * or several weak ones (FG_NSFW). Never throws.
 * @param {string} text      Title + description text to scan
 * @param {string[]} official  Official "Genres/Tags" values
 * @returns {boolean}
 */
function isNsfw(text, official) {
  try {
    if ((official || []).some((t) => FG_NSFW.tag.test(String(t).trim()))) return true;
    return genreMentions(text, FG_NSFW.strong) >= 1 || genreMentions(text, FG_NSFW.weak) >= FG_LIMITS.nsfwWeakMin;
  } catch {
    return false;
  }
}

/**
 * Merge the post's official tags with genres inferred from its text.
 * Official tags keep their order; one that is a near-duplicate of a keyword label
 * is respelled to that label ("Open world" -> "Open World"), and repeats are dropped.
 * Inferred tags (most mentioned first, capped) are appended unless an official tag
 * already says the same. The NSFW label (isNsfw) is the exception: always inferred when
 * detected, outside the cap, and put first so a card shows why it is hidden or hideable.
 * Pure and never throws.
 * @param {string} text      Title + description text to scan
 * @param {string[]} official  Official "Genres/Tags" values
 * @returns {{genres: string[], inferred: string[]}}
 */
function inferGenres(text, official) {
  try {
    const labelOf = new Map(FG_GENRE_KEYWORDS.map((k) => [genreKey(k.label), k.label]));
    const seen = new Set();
    const genres = [];
    for (const tag of official || []) {
      const key = genreKey(tag);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      genres.push(labelOf.get(key) || tag);
    }
    const found = [];
    FG_GENRE_KEYWORDS.forEach((k, order) => {
      if (seen.has(genreKey(k.label)) || genres.some((t) => k.re.test(t))) return;
      const n = genreMentions(text, k.re);
      if (n >= (k.min || 1)) found.push({ label: k.label, n, order });
    });
    const inferred = found
      .sort((a, b) => b.n - a.n || a.order - b.order)
      .slice(0, FG_LIMITS.inferredGenresMax)
      .map((f) => f.label);
    const nsfw = !seen.has(genreKey(FG_NSFW.label)) && isNsfw(text, official) ? [FG_NSFW.label] : [];
    return { genres: [...nsfw, ...genres, ...inferred], inferred: [...nsfw, ...inferred] };
  } catch {
    return { genres: [...(official || [])], inferred: [] };
  }
}

/**
 * Glue back tags the site split at a thousands comma ("Warhammer 40" + "000").
 * @param {string[]} tags
 * @returns {string[]}
 */
function mergeNumberTags(tags) {
  const out = [];
  for (const t of tags) {
    const last = out.length - 1;
    if (last >= 0 && FG_RE.tagDigitGroup.test(t) && FG_RE.tagEndsDigit.test(out[last])) out[last] += `,${t}`;
    else out.push(t);
  }
  return out;
}

/**
 * The official "Genres/Tags:" tags. The site writes each tag as a link
 * (`Genres/Tags: <a>Strategy</a>, <a>RTS</a><br>`), so link texts are read straight from
 * the DOM; the line's text split on commas is the fallback for posts without links.
 * Never throws.
 * @param {Element} article
 * @param {string|null} genresRaw  Text of the Genres/Tags line (fallback source)
 * @returns {string[]}  All tags, uncapped
 */
function officialTags(article, genresRaw) {
  try {
    const line = [...article.querySelectorAll("p")].find((p) => FG_RE.genresLabel.test(p.textContent || ""));
    const links = [];
    let started = false;
    for (const node of line ? line.childNodes : []) {
      const text = node.textContent || "";
      if (!started) {
        started = FG_RE.genresLabel.test(text) && node.nodeType === 3;
        continue;
      }
      if (node.nodeName === "BR" || (node.nodeType === 3 && FG_RE.nextSpecField.test(text))) break;
      if (node.nodeName === "A") {
        const t = text.trim();
        if (t) links.push(t);
      }
    }
    if (links.length) return mergeNumberTags(links);
  } catch { /* fall through to the text split */ }
  return genresRaw
    ? mergeNumberTags(
      genresRaw.split(FG_RE.nextSpecField)[0].split(",").map((s) => s.trim()).filter(Boolean)
    )
    : [];
}

/**
 * Paragraphs of the post that read as game description (long, not spec lines).
 * @param {Element} article
 * @returns {string[]}
 */
function descParagraphs(article) {
  const out = [];
  for (const p of article.querySelectorAll(".entry-content p")) {
    const t = p.innerText.trim();
    if (t.length > FG_LIMITS.descMinChars && !/Genres\/Tags|Company:|Original Size:|Download Mirrors/i.test(t)) out.push(t);
  }
  return out;
}

/**
 * Untruncated description text for genre inference: the "Game Description"
 * section (DLC/requirement lists dropped), else the description paragraphs.
 * Never includes the spec lines or the Repack Features / download sections.
 * @param {Element} article
 * @returns {string}
 */
function descriptionSource(article) {
  const spoiler = [...article.querySelectorAll(".su-spoiler")].find((s) =>
    FG_RE.descSpoiler.test(s.querySelector(".su-spoiler-title")?.textContent || "")
  );
  const content = spoiler?.querySelector(".su-spoiler-content");
  if (!content) return descParagraphs(article).join("\n");
  const scope = content.cloneNode(true);
  scope.querySelectorAll("ul, ol").forEach((list) => {
    const head = list.previousElementSibling?.textContent.trim() || "";
    if (head.length <= FG_LIMITS.descHeadingMax && FG_RE.descSkipHeading.test(head)) list.remove();
  });
  return scope.textContent.replace(/\s+/g, " ").trim();
}

/**
 * Parse one repack post. Returns null for non-repack articles (Upcoming…).
 * Never throws — a single malformed post must not break the page.
 * @param {Element} article
 * @returns {RepackItem|null}
 */
function parseArticle(article) {
  try {
    const titleEl = article.querySelector("h1.entry-title a, h1.entry-title, h1 a, h2 a");
    const titleRaw = (titleEl?.innerText || article.querySelector("h1")?.innerText || "Untitled").trim();
    const url = titleEl?.href || article.querySelector("h1 a")?.href || location.href;

    if (FG_RE.upcomingTitle.test(titleRaw)) return null; // handled separately

    const cat = article.querySelector(".cat-links a")?.innerText?.trim() || "Repack";
    const timeEl = article.querySelector("time");
    const date = timeEl?.getAttribute("datetime") || timeEl?.innerText || "";
    const dateShort = timeEl?.innerText?.trim() || "";

    const text = article.innerText || "";
    const get = (re) => {
      const m = text.match(re);
      return m ? m[1].trim() : null;
    };

    const genresRaw = get(/Genres\/Tags:\s*([^\n]+)/i);
    const company = get(/Company:\s*([^\n]+)/i);
    const languages = get(/Languages:\s*([^\n]+)/i);
    const origSizeStr = get(/Original Size:\s*([^\n]+)/i);
    const repackSizeStr = get(/Repack Size:\s*([^\n]+)/i);

    const officialGenres = officialTags(article, genresRaw).slice(0, FG_LIMITS.genresPerCard);

    const imgEl =
      article.querySelector(".entry-content img.alignleft") ||
      article.querySelector(".entry-content img") ||
      article.querySelector("img");
    const cover = imgEl?.src || "";

    // description: first long <p> after the specs, else the Game Description section
    let desc = "";
    const firstPara = descParagraphs(article)[0];
    if (firstPara) desc = firstPara.slice(0, FG_LIMITS.descChars);
    if (!desc) {
      const m = text.match(/Game Description\s*([\s\S]{80,600})/i);
      if (m) desc = m[1].replace(/\s+/g, " ").slice(0, FG_LIMITS.descChars);
    }

    const magnets = [...article.querySelectorAll('a[href^="magnet:"]')].map((a) => ({
      label: (a.closest("li")?.innerText || a.innerText || "magnet").slice(0, 120),
      href: a.href,
    })).slice(0, FG_LIMITS.magnetsMax);
    const torrents = [...article.querySelectorAll(".entry-content a")]
      .filter((a) => FG_RE.torrentHost.test(a.hostname))
      .map((a) => ({ label: a.innerText.slice(0, 60) || a.hostname, href: a.href }))
      .slice(0, FG_LIMITS.torrentsMax);
    const screenshots = [...article.querySelectorAll(".entry-content img")]
      .map((i) => i.src)
      .filter((s) => s && s !== cover)
      .slice(0, FG_LIMITS.screenshotsMax);

    const origGB = gbToNum(origSizeStr);
    const repackGB = gbToNum(repackSizeStr);
    const savedPct = origGB && repackGB ? Math.round((1 - repackGB / origGB) * 100) : null;

    // version extraction: "– v1.2.0" or ", v1.2"
    const verMatch = titleRaw.match(/[–\-,]\s*(v[\d.]+[a-z\d.]*)/i);
    const version = verMatch ? verMatch[1] : null;
    const name = titleRaw.replace(/[–\-,]\s*v[\d.,]+.*$/i, "").replace(/\s{2,}/g, " ").trim() || titleRaw;

    const id = url.replace(/\/$/, "").split("/").pop() || titleRaw;

    // official tags first, then tags inferred from the title + full description text
    const { genres, inferred: inferredGenres } = inferGenres(
      `${name}\n${(descriptionSource(article) || desc).slice(0, FG_LIMITS.genreTextChars)}`,
      officialGenres
    );

    return {
      id, name, titleRaw, url, cat, date, dateShort,
      genres, inferredGenres, company, languages, origSizeStr, repackSizeStr,
      origGB, repackGB, savedPct, version, cover, desc,
      magnets, torrents, screenshots,
    };
  } catch (e) {
    console.warn("[FG-R] parseArticle failed:", e);
    return null;
  }
}

/**
 * Extract the plain-text Upcoming list (deduped, capped).
 * @returns {string[]}
 */
function parseUpcoming() {
  const out = [];
  const arts = [...document.querySelectorAll("article")];
  for (const a of arts) {
    const h = a.querySelector("h1")?.innerText || "";
    if (!/UPCOMING/i.test(h)) continue;
    const lines = a.innerText.split("\n").map((s) => s.trim()).filter((s) => FG_RE.upcomingBullet.test(s));
    for (const ln of lines) {
      const clean = ln.replace(/^[⇢→>\s]+/, "").trim();
      if (clean) out.push(clean);
    }
  }
  return [...new Set(out)].slice(0, FG_LIMITS.upcomingCap);
}

/**
 * Flag posts shown in the "Latest Repacks" slider (NEW badge + cover repair).
 * @returns {Map<string, {cover: string}>}
 */
function parseCarousel() {
  const links = [...document.querySelectorAll("a")].filter(
    (a) => a.querySelector("img") && /fitgirl-repacks\.site\/[^/]+\/$/.test(a.href)
  );
  const map = new Map();
  for (const a of links) {
    const img = a.querySelector("img");
    const t = (a.title || img?.alt || "").trim();
    if (t && t.length > 3) map.set(a.href, { cover: img.src });
  }
  return map;
}

/**
 * Parse the sidebar "Most Popular Repacks of the Week" widget.
 * Never throws — the widget may be absent on some pages.
 * @returns {PopularEntry[]}
 */
function parsePopular() {
  try {
    const head = [...document.querySelectorAll("h1,h2,h3,h4")].find((e) =>
      FG_RE.popularHeading.test(e.innerText || "")
    );
    if (!head?.parentElement) return [];
    const imgs = [...head.parentElement.querySelectorAll("a img")].slice(0, FG_LIMITS.popularMax);
    const seen = new Set();
    const out = [];
    for (const img of imgs) {
      const a = img.closest("a");
      const href = a?.href || "";
      if (!href || seen.has(href)) continue;
      seen.add(href);
      const title = (img.alt || a?.title || "").trim();
      if (!title) continue;
      out.push({
        rank: out.length + 1,
        title,
        short: title.replace(/\s*[–\-,]\s*v[\d.]+.*$/i, "").trim() || title,
        cover: img.currentSrc || img.src || "",
        url: href,
      });
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * The "Next" link of a page's pagination: the older posts of this WordPress site, on the home
 * page, month archives, search results and tag pages alike. Only links on the site's own
 * host are taken. Never throws.
 * @param {ParentNode} [root]  the live document, or a detached one parsed from fetched HTML
 * @returns {string}  absolute URL, "" when this is the last page
 */
function parseNextLink(root = document) {
  try {
    const href = root.querySelector(".paging-navigation a.next")?.href || "";
    return isSiteUrl(href) ? href : "";
  } catch {
    return "";
  }
}

/**
 * Whether this page lists posts (home, archive, search, tag) rather than showing one post or a
 * static page. Read from WordPress's body classes. Never throws.
 * @returns {boolean}
 */
function isListingPage() {
  try {
    return FG_LISTING_BODY_CLASSES.some((c) => document.body.classList.contains(c));
  } catch {
    return false;
  }
}

/**
 * Posts and next link of a listing page fetched as HTML (infinite scroll). Upcoming and
 * unparsable articles are skipped. Never throws.
 * @param {ParentNode} doc  detached document from DOMParser
 * @returns {{items: RepackItem[], next: string}}
 */
function parseListing(doc) {
  try {
    return {
      items: [...doc.querySelectorAll("article")].map(parseArticle).filter(Boolean),
      next: parseNextLink(doc),
    };
  } catch {
    return { items: [], next: "" };
  }
}

/**
 * Where infinite scroll goes after a page: its next link, else (inside a month archive) the
 * first page of the next older month from the Monthly Archives widget, else nowhere.
 * @param {string} next      next link of the page just read
 * @param {string} month     "YYYY/MM" of that page, "" outside month archives (home, search, tags)
 * @param {{key: string, url: string}[]} archives  months, newest first
 * @returns {{next: string, month: string}}  URL of the page to fetch next and its month
 */
function feedAfter(next, month, archives) {
  if (next) return { next, month };
  const i = month ? archives.findIndex((a) => a.key === month) : -1;
  const older = i >= 0 ? archives[i + 1] : null;
  return older ? { next: older.url, month: older.key } : { next: "", month };
}

/**
 * Months from the "Monthly Archives" widget, newest first (never throws).
 * @returns {{key: string, label: string, url: string, count: string}[]}
 */
function parseArchives() {
  try {
    return [...document.querySelectorAll(".widget_archive li")].map((li) => {
      const a = li.querySelector("a");
      const m = a?.href.match(FG_RE.archiveLink);
      if (!m) return null;
      return {
        key: `${m[1]}/${m[2]}`,
        label: a.textContent.trim(),
        url: a.href,
        count: (li.textContent.match(/\(([\d,]+)\)/) || [])[1] || "",
      };
    }).filter(Boolean);
  } catch {
    return [];
  }
}

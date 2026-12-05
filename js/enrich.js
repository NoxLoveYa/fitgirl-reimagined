/* FitGirl Reimagined — REST posts as repacks, and completing the listed ones that are only excerpts.
 * A site-search page lists excerpts: no cover, description or magnets, and spec lines run into the
 * sentence after them. Those items are parsed as `partial`. After the first render the partial ones
 * are completed in ONE REST request per listing page (/posts?slug=a,b,c), each post built by the same
 * function the search suggestions use (restPostItem) and merged into state.items in place.
 * Rule R8: cards are drawn from the excerpt first; the full data fills in afterwards (render.js
 * refreshItems), requests run one at a time, are deduped, abortable, and wait while the tab is hidden.
 * An excerpt with no Repack Size is kept until its full post has been read; if the post has none
 * either, it is no game and is dropped (dropSizeless), anchored like any other grid rebuild.
 */

/** Items asked for that failed or came back empty (normUrl): not asked again until the page reloads. */
const enrichSkipped = new Set();
let enrichBusy = false;
/** The in-flight request's controller, so disabling the overlay and pagehide cancel it. */
let enrichAbort = null;

/**
 * One REST post as a RepackItem. Its HTML is wrapped in a detached <article> shaped like the site's
 * own, so parseArticle (the one parser) reads it, and is never injected into the page.
 * @param {{link: string, date: string, title: {rendered: string}, content: {rendered: string}, categories?: number[]}} post
 * @returns {import("./parse.js").RepackItem|null}  null for posts that are no repack
 */
function restPostItem(post) {
  const dateText = new Date(post.date).toLocaleDateString(FG_LOCALE, FG_DATE_FORMAT);
  const digest = (post.categories || []).includes(FG_DIGEST_CATEGORY_ID) ? FG_DIGEST_CLASS : "";
  const doc = new DOMParser().parseFromString(
    `<article class="${digest}"><h1 class="entry-title"><a href="${escapeHtml(post.link)}">${post.title.rendered}</a></h1>` +
    `<time datetime="${escapeHtml(post.date)}">${escapeHtml(dateText)}</time>` +
    `<div class="entry-content">${post.content.rendered}</div></article>`,
    "text/html"
  );
  return parseArticle(doc.querySelector("article"));
}

/**
 * GET a REST posts URL and build its repacks. The items are complete posts (cover, magnets), so
 * they seed popCache: opening one in the details sheet needs no second fetch. Rejects on any failure.
 * @param {string} url  fgSuggestUrl() or fgEnrichUrl()
 * @param {AbortSignal} [signal]
 * @returns {Promise<import("./parse.js").RepackItem[]>}
 */
function fetchRestItems(url, signal) {
  return fetch(url, { credentials: "same-origin", signal })
    .then((r) => { if (!r.ok) throw new Error("http " + r.status); return r.json(); })
    .then((posts) => {
      if (!Array.isArray(posts)) throw new Error("unexpected REST payload");
      const items = posts.map(restPostItem).filter(Boolean);
      for (const it of items) if (!popCache.has(it.url)) popCache.set(it.url, Promise.resolve(it));
      return items;
    });
}

/**
 * Complete listed items from their full posts, in place: the feed, the snapshot and the grid all
 * hold these very objects. What the listing already said about the post (name, date, category)
 * is kept; a cover the page itself provided (the carousel) is kept when the post has none.
 * Only partial items are touched. popCache then holds the completed item for the details sheet.
 * @param {import("./parse.js").RepackItem[]} fulls  built by restPostItem or parseArticle
 * @returns {import("./parse.js").RepackItem[]}  the items of state.items that were completed
 */
function mergeEnriched(fulls) {
  const byUrl = new Map(state.items.map((i) => [normUrl(i.url), i]));
  const done = [];
  for (const full of fulls) {
    const it = byUrl.get(normUrl(full.url));
    if (!it?.partial) continue;
    const data = { ...full };
    for (const k of FG_LISTING_FIELDS) delete data[k];
    Object.assign(it, data, { cover: data.cover || it.cover });
    popCache.set(it.url, Promise.resolve(it));
    done.push(it);
  }
  rememberGenres(done.flatMap((i) => i.genres));
  return done;
}

/**
 * Remove the excerpt items of a finished request that are still without a Repack Size: the full post
 * was fetched (or is gone) and has none, so it is no game (parse.js isSizeless). They leave state.items
 * and the pages kept for the Back snapshot, which hold the same objects.
 * @param {import("./parse.js").RepackItem[]} batch  the items the request asked for
 * @returns {import("./parse.js").RepackItem[]}  the items removed
 */
function dropSizeless(batch) {
  const gone = new Set(batch.filter((i) => i.partial && isSizeless(false, i.repackSizeStr)));
  if (!gone.size) return [];
  state.items = state.items.filter((i) => !gone.has(i));
  for (const page of state.feed.loaded) page.items = page.items.filter((i) => !gone.has(i));
  return [...gone];
}

/**
 * Complete the next batch of partial items, if none is in flight and the tab is visible. Safe to
 * call at any time (every render and visibility change does); chains to the next batch itself.
 */
function enrichPoke() {
  if (enrichBusy || document.hidden || !state.enabled) return;
  const batch = state.items
    .filter((i) => i.partial && !enrichSkipped.has(normUrl(i.url)))
    .slice(0, FG_LIMITS.enrichBatch);
  if (!batch.length) return;
  enrichBusy = true;
  enrichAbort = new AbortController();
  const { signal } = enrichAbort;
  const slugs = [...new Set(batch.map((i) => slugOf(i.url)))];
  fetchRestItems(fgEnrichUrl(slugs), signal)
    .then((fulls) => {
      const done = mergeEnriched(fulls);
      // a full post has no Repack Size (the request returns none for it): no game, off the list
      const dropped = dropSizeless(batch);
      // asked for and not returned (removed, renamed): ask no more
      batch.forEach((i) => { if (i.partial) enrichSkipped.add(normUrl(i.url)); });
      refreshItems(done, dropped);
    })
    .catch(() => { if (!signal.aborted) batch.forEach((i) => enrichSkipped.add(normUrl(i.url))); })
    .finally(() => {
      if (signal.aborted) return; // enrichStop already reset the state
      enrichBusy = false;
      enrichAbort = null;
      enrichPoke();
    });
}

/** Cancel the request in flight (disabled overlay, navigation). */
function enrichStop() {
  enrichAbort?.abort();
  enrichAbort = null;
  enrichBusy = false;
}

/** Resume when the tab becomes visible again; cancel on pagehide. Called once by main.js. */
function enrichStart() {
  document.addEventListener("visibilitychange", enrichPoke);
  window.addEventListener("pagehide", enrichStop);
  enrichPoke();
}

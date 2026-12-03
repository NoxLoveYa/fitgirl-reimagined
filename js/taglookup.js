/* FitGirl Reimagined — tags of posts that only have a URL (the Most Popular rail).
 * Hiding by genre needs a post's tags; the rail's entries carry only title, url and cover. So,
 * only while a genre is hidden, the slugs not cached yet are looked up in ONE REST call
 * (/posts?slug=a,b,c&_fields=link,tags), their tag ids named in a second (/tags?include=…),
 * and the result is kept in chrome.storage.local for FG_LIMITS.popTagTtlMs, so a later page
 * costs requests only for entries it has not seen. Rule R8: the rail renders first; when the
 * tags arrive, state is updated and renderPopular() filters the hidden entries out. These are the
 * site's official tags (plus NSFW from the Adult tag), not tags inferred from a description.
 */

/** Only one lookup at a time; slugs that failed are not retried until the page reloads. */
let tagLookupBusy = false;
const tagLookupFailed = new Set();

/**
 * Slugs of the rail's entries that need a lookup: not on this page (those are parsed in full),
 * not cached (or the cache entry expired), not failed this session.
 * @returns {string[]}
 */
function slugsToLookup() {
  const now = Date.now();
  const onPage = new Set(state.items.map((i) => slugOf(i.url)));
  return [...new Set(state.popular.map((p) => slugOf(p.url)))].filter((s) => {
    const hit = state.popTags.posts[s];
    return s && !onPage.has(s) && !tagLookupFailed.has(s) && !(hit && now - hit.at < FG_LIMITS.popTagTtlMs);
  });
}

/**
 * GET JSON; rejects on any failure.
 * @param {string} url
 * @returns {Promise<any>}
 */
function fetchJson(url) {
  return fetch(url, { credentials: "same-origin" })
    .then((r) => { if (!r.ok) throw new Error("http " + r.status); return r.json(); });
}

/**
 * Look the tags of these posts up and cache them in state.popTags. Rejects on any failure,
 * and then changes nothing. A slug the API does not return is cached with no tags.
 * @param {string[]} slugs
 * @returns {Promise<void>}
 */
function fetchSlugTags(slugs) {
  return fetchJson(fgSlugTagsUrl(slugs)).then((posts) => {
    if (!Array.isArray(posts)) throw new Error("unexpected REST payload");
    const names = state.popTags.names;
    const missing = [...new Set(posts.flatMap((p) => p.tags || []))].filter((id) => !names[id]);
    const chunks = [];
    for (let i = 0; i < missing.length; i += FG_LIMITS.tagIdsMax) chunks.push(missing.slice(i, i + FG_LIMITS.tagIdsMax));
    return Promise.all(chunks.map((ids) => fetchJson(fgTagNamesUrl(ids)))).then((lists) => {
      const fresh = {};
      for (const t of lists.flat()) fresh[t.id] = decodeEntities(t.name);
      const nameOf = (id) => names[id] || fresh[id];
      Object.assign(names, fresh);
      const now = Date.now();
      const found = new Map(posts.map((p) => [slugOf(p.link), p.tags || []]));
      const all = [];
      for (const slug of slugs) {
        const tagNames = (found.get(slug) || []).map(nameOf).filter(Boolean);
        // inferGenres("", tags) respells tags to the parser's labels and adds NSFW for an Adult tag
        const g = inferGenres("", tagNames).genres;
        state.popTags.posts[slug] = { at: now, g };
        all.push(...g);
      }
      rememberGenres(all); // one storage write for the whole batch
    });
  });
}

/**
 * Start the lookup for the rail when a genre is hidden and some entries are not cached.
 * Called by every render; a no-op while one is running, or when nothing is missing.
 */
function lookupPopularTags() {
  if (tagLookupBusy || !state.hiddenGenres.length) return;
  const slugs = slugsToLookup();
  if (!slugs.length) return;
  tagLookupBusy = true;
  fetchSlugTags(slugs)
    .then(() => { persistPopTags(); renderPopular(); }) // only the rail depends on these tags
    .catch(() => slugs.forEach((s) => tagLookupFailed.add(s)))
    .finally(() => { tagLookupBusy = false; });
}

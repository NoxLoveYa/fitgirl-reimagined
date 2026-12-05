/* FitGirl Reimagined — overlay state + persistence.
 * Rule R6: state is the only mutable shared data. Storage keys are versioned
 * user data: renaming a key orphans stored prefs, so keys change only with
 * a migration note in CHANGELOG.md.
 */

/**
 * @typedef {Object} OverlayState
 * @property {boolean} enabled
 * @property {string} sort
 * @property {string} genre
 * @property {string} view
 * @property {boolean} showUpcoming
 * @property {boolean} showPopular
 * @property {boolean} onlyFavs
 * @property {"system"|"light"|"dark"} theme
 * @property {Set<string>} favs
 * @property {string[]} hiddenGenres    Genres the user hides, in display spelling (compared by genreKey)
 * @property {Set<string>} hiddenPosts   normUrl() of games hidden by hand
 * @property {Object<string, string[]>} userTags  normUrl() -> the user's own tags on that game
 * @property {string[]} knownGenres     Genres seen on any page (Hide list and tag suggestions)
 * @property {{posts: Object<string, {at: number, g: string[]}>, names: Object<string, string>}} popTags
 *           Rail entries' tags by post slug (fetched lazily, 7-day TTL) and tag id -> name
 * @property {boolean} peek             Session only: show hidden games (dimmed) instead of removing them
 * @property {boolean} upcomingOpen     Session only: the Upcoming digest shows every title, not the first few
 * @property {import("./parse.js").RepackItem[]} items
 * @property {string[]} upcoming
 * @property {import("./parse.js").PopularEntry[]} popular
 * @property {Feed} feed  Infinite scroll (scroll.js): what to fetch next and what is waiting
 * @property {{key: string, label: string, url: string, count: string}[]} archives  newest first
 * @property {string} month  "YYYY/MM" of the archive being viewed, else "latest"
 * @property {string} siteQuery  The ?s= text of a site-search page, else "". The site already matched
 *           the posts: the overlay never filters them by it again
 */

/**
 * @typedef {Object} FeedPage
 * @property {import("./parse.js").RepackItem[]} items  posts of one fetched page, already deduped
 * @property {string} next   URL of the page after it ("" = nothing more)
 * @property {string} month  "YYYY/MM" of that next page, "" outside month archives
 */

/**
 * @typedef {Object} Feed
 * @property {string} next      URL of the next page to fetch ("" = end of everything)
 * @property {string} month     "YYYY/MM" of that page, "" on the home page, search and tags
 * @property {FeedPage[]} buffer  fetched, not shown yet (at most FG_LIMITS.scrollAhead)
 * @property {FeedPage[]} loaded  shown after the first page, in order (the back-navigation snapshot)
 * @property {boolean} busy     a request is in flight (one at a time)
 * @property {boolean} failed   the last request failed; waits for Retry
 * @property {number} empty     consecutive shown pages with no visible card
 * @property {boolean} stalled  auto-loading stopped (FG_LIMITS.scrollEmptyBurst empty pages, or
 *           FG_LIMITS.scrollBurstMax pages without the reader scrolling); waits for "Load more"
 * @property {number} burst     pages shown since the reader last scrolled
 * @property {boolean} listing  this page is a listing (home, archive, search, tag), not a single post
 */

/** @returns {OverlayState} */
function createState() {
  return {
    enabled: true,
    sort: "newest",
    genre: "all",
    view: "grid",
    showUpcoming: true,
    showPopular: true,
    onlyFavs: false,
    theme: "system",
    favs: new Set(),
    hiddenGenres: [],
    hiddenPosts: new Set(),
    userTags: {},
    knownGenres: [],
    popTags: { posts: {}, names: {} },
    peek: false,
    upcomingOpen: false,
    items: [],
    upcoming: [],
    popular: [],
    feed: { next: "", month: "", buffer: [], loaded: [], busy: false, failed: false, empty: 0, stalled: false, burst: 0, listing: false },
    archives: [],
    month: "latest",
    siteQuery: "",
  };
}

/** The single state instance. Read/written by shell, render and sheet. */
let state = createState();

/**
 * Load persisted prefs, then continue boot.
 * @param {() => void} done
 */
function loadState(done) {
  const keys = ["fg_enabled", "fg_favs", "fg_view", "fg_theme", ...Object.values(FG_KEYS)];
  chrome.storage?.local.get(keys, (res) => {
    const r = res || {};
    if (r.fg_enabled === false) state.enabled = false;
    if (Array.isArray(r.fg_favs)) state.favs = new Set(r.fg_favs);
    if (r.fg_view) state.view = r.fg_view;
    if (["system", "light", "dark"].includes(r.fg_theme)) state.theme = r.fg_theme;
    applyHideKeys(r);
    const pt = r[FG_KEYS.popTags];
    if (pt && typeof pt === "object") {
      if (pt.posts && typeof pt.posts === "object") state.popTags.posts = pt.posts;
      if (pt.names && typeof pt.names === "object") state.popTags.names = pt.names;
    }
    done();
  });
}

function persist() {
  chrome.storage?.local.set({
    fg_enabled: state.enabled,
    fg_favs: [...state.favs],
    fg_view: state.view,
    fg_theme: state.theme,
  });
}

/**
 * Save a repack to the Saved list, or take it off.
 * @param {string} id  RepackItem id
 * @returns {boolean}  whether it is saved now
 */
function toggleFav(id) {
  if (!state.favs.delete(id)) state.favs.add(id);
  persist();
  return state.favs.has(id);
}

/** Save what hiding and tagging changed (the popup writes the same keys; main.js syncs it back). */
function persistHide() {
  chrome.storage?.local.set({
    [FG_KEYS.hiddenGenres]: state.hiddenGenres,
    [FG_KEYS.hiddenPosts]: [...state.hiddenPosts],
    [FG_KEYS.userTags]: state.userTags,
  });
}

/** Save the rail tag cache, newest entries only (FG_LIMITS.popTagCacheMax). */
function persistPopTags() {
  const keep = Object.entries(state.popTags.posts)
    .sort((a, b) => b[1].at - a[1].at)
    .slice(0, FG_LIMITS.popTagCacheMax);
  state.popTags.posts = Object.fromEntries(keep);
  chrome.storage?.local.set({ [FG_KEYS.popTags]: state.popTags });
}

/**
 * @param {unknown} v
 * @returns {string[]}  the non-empty strings of an array, else []
 */
function stringList(v) {
  return Array.isArray(v) ? v.filter((s) => typeof s === "string" && s.trim()) : [];
}

/**
 * Take the hide-related keys from a storage object (a get() result, or the new values of
 * an onChanged event). Keys absent from `r` are left alone; a key present but empty resets.
 * Values are normalized before they are compared with state, so this page's own save, which
 * comes back through onChanged, reports no change.
 * @param {Object<string, unknown>} r
 * @returns {boolean}  whether a hide-related value differs from state (the view needs a render)
 */
function applyHideKeys(r) {
  let changed = false;
  if (FG_KEYS.hiddenGenres in r) {
    const next = uniqueGenres(stringList(r[FG_KEYS.hiddenGenres]));
    if (JSON.stringify(next) !== JSON.stringify(state.hiddenGenres)) {
      state.hiddenGenres = next;
      changed = true;
    }
  }
  if (FG_KEYS.hiddenPosts in r) {
    const next = [...new Set(stringList(r[FG_KEYS.hiddenPosts]))].sort();
    if (JSON.stringify(next) !== JSON.stringify([...state.hiddenPosts].sort())) {
      state.hiddenPosts = new Set(next);
      changed = true;
    }
  }
  if (FG_KEYS.userTags in r) {
    const raw = r[FG_KEYS.userTags];
    const next = {};
    for (const [url, tags] of Object.entries(raw && typeof raw === "object" ? raw : {})) {
      const list = stringList(tags)
        .filter((t, i, all) => all.findIndex((u) => genreKey(u) === genreKey(t)) === i)
        .slice(0, FG_LIMITS.userTagsMax);
      if (list.length) next[url] = list;
    }
    if (JSON.stringify(next) !== JSON.stringify(state.userTags)) {
      state.userTags = next;
      changed = true;
    }
  }
  if (FG_KEYS.knownGenres in r) state.knownGenres = stringList(r[FG_KEYS.knownGenres]);
  // a genre filter on a genre that just became hidden would show nothing
  if (state.genre !== "all" && isHiddenGenre(state.genre)) {
    state.genre = "all";
    changed = true;
  }
  return changed;
}

/** @param {string} name @returns {boolean} */
function isHiddenGenre(name) {
  const k = genreKey(name);
  return state.hiddenGenres.some((g) => genreKey(g) === k);
}

/**
 * The user's own tags on a game that its official/inferred genres do not already say.
 * @param {{url: string, genres: string[]}} it
 * @returns {string[]}
 */
function userExtraTags(it) {
  const have = new Set(it.genres.map(genreKey));
  return (state.userTags[normUrl(it.url)] || []).filter((t) => !have.has(genreKey(t)));
}

/**
 * Every genre of a game: its own (official, inferred) plus the user's tags, so filter, hide,
 * search and chips all agree. User tags go first.
 * @param {{url: string, genres: string[]}} it
 * @returns {string[]}
 */
function genresOf(it) {
  return [...userExtraTags(it), ...it.genres];
}

/**
 * The one hide predicate: a game is hidden by hand (url) or by any of `genres` being hidden.
 * Every view (grid, rail, suggestions, digest) goes through this.
 * @param {string} url
 * @param {string[]} genres  the game's genres, user tags excluded (added here from the url)
 * @returns {boolean}
 */
function isHiddenBy(url, genres) {
  if (state.hiddenPosts.has(normUrl(url))) return true;
  if (!state.hiddenGenres.length) return false;
  const hidden = new Set(state.hiddenGenres.map(genreKey));
  return [...genres, ...(state.userTags[normUrl(url)] || [])].some((g) => hidden.has(genreKey(g)));
}

/**
 * @param {{url: string, genres: string[]}} it  a parsed repack
 * @returns {boolean}
 */
function isHidden(it) {
  return isHiddenBy(it.url, it.genres);
}

/**
 * Hidden state of a popular-rail entry. It only has a URL: a game on this page uses the
 * parsed post (full genres), otherwise the cached tags from the slug lookup (taglookup.js),
 * which hold official tags only until they arrive.
 * @param {import("./parse.js").PopularEntry} p
 * @returns {boolean}
 */
function isPopularHidden(p) {
  const it = state.items.find((x) => normUrl(x.url) === normUrl(p.url));
  return it ? isHidden(it) : isHiddenBy(p.url, state.popTags.posts[slugOf(p.url)]?.g || []);
}

/**
 * Whether a plain-text Upcoming line names a game hidden by hand. Lines have no URL, so this
 * compares letters and digits only: the line equals a hidden game's slug, or starts with it
 * ("The Alters: Deluxe Edition" vs the-alters) when the slug is long enough to be specific.
 * @param {string} line
 * @returns {boolean}
 */
function isUpcomingHidden(line) {
  if (!state.hiddenPosts.size) return false;
  const lk = genreKey(line);
  return [...state.hiddenPosts].some((url) => {
    const sk = genreKey(slugOf(url));
    return sk && (lk === sk || (sk.length >= FG_LIMITS.hideSlugPrefixMin && lk.startsWith(sk)));
  });
}

/** @param {string} url  hide the game by hand, or show it again */
function toggleHiddenPost(url) {
  const key = normUrl(url);
  if (!state.hiddenPosts.delete(key)) state.hiddenPosts.add(key);
  persistHide();
}

/** @param {string} name  hide or show every game with this genre/tag */
function toggleHiddenGenre(name) {
  const k = genreKey(name);
  state.hiddenGenres = isHiddenGenre(name)
    ? state.hiddenGenres.filter((g) => genreKey(g) !== k)
    : uniqueGenres(state.hiddenGenres, [canonGenre(name, knownGenreList())]);
  if (state.genre !== "all" && isHiddenGenre(state.genre)) state.genre = "all";
  persistHide();
}

/**
 * @param {string} url
 * @param {string} raw  typed tag
 * @returns {boolean}  whether a tag was added
 */
function addUserTag(url, raw) {
  const key = normUrl(url);
  const tag = canonGenre(raw, knownGenreList());
  const have = state.userTags[key] || [];
  if (!tag || have.some((t) => genreKey(t) === genreKey(tag)) || have.length >= FG_LIMITS.userTagsMax) return false;
  state.userTags[key] = [...have, tag];
  rememberGenres([tag]);
  persistHide();
  return true;
}

/** @param {string} url @param {string} tag */
function removeUserTag(url, tag) {
  const key = normUrl(url);
  const left = (state.userTags[key] || []).filter((t) => t !== tag);
  if (left.length) state.userTags[key] = left;
  else delete state.userTags[key];
  persistHide();
}

/**
 * Remember genres seen on pages, in suggestions and added as tags, so the Hide list and the tag
 * suggestions offer them on every page. Saves only when something is new; oldest dropped past the cap.
 * @param {string[]} list
 */
function rememberGenres(list) {
  const have = new Set(state.knownGenres.map(genreKey));
  const fresh = [];
  for (const g of list) {
    const k = genreKey(g);
    if (k && !have.has(k)) { have.add(k); fresh.push(g); }
  }
  if (!fresh.length) return;
  state.knownGenres = [...state.knownGenres, ...fresh].slice(-FG_LIMITS.knownGenresMax);
  chrome.storage?.local.set({ [FG_KEYS.knownGenres]: state.knownGenres });
}

/**
 * Every genre the overlay knows, alphabetical: the parser's labels, NSFW, genres remembered from
 * earlier pages, those on this page and the ones already hidden.
 * @returns {string[]}
 */
function knownGenreList() {
  return uniqueGenres(
    FG_PINNED_HIDE,
    FG_GENRE_KEYWORDS.map((k) => k.label),
    state.knownGenres,
    state.hiddenGenres,
    state.items.flatMap(genresOf)
  );
}

/**
 * Genres of the games shown on this page, for the genre filter (hidden genres are not offered).
 * @returns {string[]}
 */
function pageGenres() {
  const shown = state.peek ? state.items : state.items.filter((i) => !isHidden(i));
  return uniqueGenres(shown.flatMap(genresOf)).filter((g) => !isHiddenGenre(g));
}

# Changelog

All notable changes to FitGirl Reimagined, newest first.
Versioning: patch per user-visible change (see RULES.md R15).

## [0.7.8] — Audit fixes
- **Site search results are no longer filtered again by the overlay.** On a `?s=` page every
  post the site returned is shown (WordPress matches any word order and the full text; the old
  client-side substring test dropped real results and made infinite scroll give up). `state.query`
  is gone; the rail and Upcoming are hidden on search pages by `state.siteQuery`. "Clear
  filters" no longer empties the search box.
- **NSFW precision**: `lust`, `naked` and `seduce…` no longer count as adult words ("a lust for
  power", "naked ambition"), and "adult themes" / "adult humor" are weak signals (3 needed)
  instead of strong ones. Posts tagged `Adult` and the strong phrases (hentai, H-scenes,
  "adult game", explicit sex…) are detected as before.
- **Back snapshot**: one `sessionStorage` key (`fg_r_feed`, holding the listing's path) replaces
  one key per listing, so it can no longer fill the site's quota; the previous listing's
  snapshot is replaced when a new one is saved, and quota errors are handled. Screenshots are
  not stored (the sheet just has no Screenshots block after Back); magnets stay, since the
  "Copy magnet" button needs them. Restore validates every item's full shape and the next-page
  link's host, builds the pages apart from state and commits only if `render()` works, else it
  rolls back and drops the snapshot. A single post page no longer shows "You've reached the end".
- **Sparse filters**: at most 8 pages (`FG_LIMITS.scrollBurstMax`) auto-load without the reader
  scrolling, then the "Load more" button appears.
- **Faster, fewer redraws**: this page's own hide / tag / view saves no longer render twice
  (storage sync renders only when a value differs from state); looking up the rail's tags
  redraws only the rail and writes the genre list once.
- **Robustness**: a boot error no longer disables `/`, Escape and live sync (listeners are
  registered first, the error is logged); `/` does nothing while the details sheet is open;
  storage callbacks tolerate an empty result; an empty answer from the search-suggestion HTML
  fallback is not cached.
- **Security**: links and images built from page content go through `safeUrl()` (http/https,
  magnets for magnet links); the torrent-site test matches the link's hostname, not its whole URL.
- **Accessibility**: the suggestion list's "Searching…" / "No matches" / "N hidden" text is now
  a live region next to the listbox, which holds options only.
- **Cleanups**: suggestions use `FG_LOCALE`; the popup's tag input length comes from
  `FG_LIMITS.userTagChars`; `FG_RE.genresLabel`; garbled `→` characters fixed in `sheet.js`
  and README.
- **Internals**: `FG_SNAPSHOT.key` replaces `keyPrefix` (session only, no migration);
  `FG_SNAPSHOT.fields` lists the item fields restore validates (bump `FG_SNAPSHOT.version` when
  the RepackItem shape changes, RULES.md R6); `safeUrl`, `isSiteUrl`, `isListingPage`.

## [0.7.7] — Infinite scroll
- **Seamless scrolling replaces the Newer / Older pager** (removed with `renderPager`, its
  CSS and the two arrow icons). The overlay follows the page's own `a.next` link, so it works
  the same on the home page, month archives, `?s=` search results and tag pages. Pages are
  fetched with same-origin credentials, parsed in a detached document (`parseListing`) and
  deduped by URL (`freshItems`). No URL rewriting: the address bar keeps the original URL.
- **Months**: when a month archive runs out of pages, the feed continues into the next older
  month from the Monthly Archives widget (`feedAfter`). In Newest order a month heading
  ("November 2026", `h2.fg-r-month`) appears wherever the month changes between cards
  (derived from each post's date, so it also follows filters); site search, which is by
  relevance, and other sorts have none. The month dropdown stays as a jump-to.
- **Prefetch and reveal** (new `js/scroll.js`, between `render` and `sheet`): after the first
  render, when the browser is idle (`requestIdleCallback`, `setTimeout` fallback), the next
  page goes into a buffer. A sentinel under the grid fires 250% of a viewport height early,
  shows the oldest buffered page at once and starts the next prefetch. At most 2 pages are
  buffered; requests are sequential; nothing is prefetched while the tab is hidden or the
  overlay is disabled (disabling aborts the request); `pagehide` aborts too.
- **Status line** under the grid (`aria-live="polite"`): "Loading…" only while the reader
  waits on a request, "You've reached the end", "Couldn't load more · Retry" (button).
- **Filters apply to loaded pages** through the same `filtered()` / `isHidden` path, and the
  genre and Hide dropdowns grow with each page (`rememberGenres`). A page that brings no
  visible card (narrow filter) loads the next one automatically while the sentinel is in
  view; after 5 empty pages in a row it pauses with "No more matches in the next pages ·
  Load more". Changing a filter resets that budget. The meta line counts loaded posts
  honestly: "42 / 60 loaded".
- **Fast on long lists**: appending adds only the new cards (`insertAdjacentHTML`) when the
  cards shown are still the first cards of the new list, which is the Newest case. A reorder
  (Name, Smallest, Biggest saving, or a new filter) rebuilds the grid while keeping the card
  at the top of the viewport where it was (`gridAnchor` / `restoreAnchor`). Cards use
  `content-visibility: auto` with `contain-intrinsic-size`, images `loading="lazy"
  decoding="async"`, and card clicks go through one delegated listener on the grid (the
  Save button now updates in place and the magnet button restores its label instead of
  re-rendering everything).
- **Back navigation**: leaving the page (`pagehide`) saves the loaded pages (whole pages, at
  most 300 items; the first page is not saved, Back reloads it) and the scroll position in
  `sessionStorage` under `fg_r_feed:<path+query>`. On `back_forward` navigation they are put
  back and the scroll restored. A bfcache restore keeps the live page and only resumes
  loading. Session only, one key per listing, not a `chrome.storage` key: no migration, and
  nothing persists after the tab closes.
- **Config**: `FG_LIMITS.scrollAhead` (2), `scrollEmptyBurst` (5), `scrollMarginPct` (250),
  `scrollIdleTimeoutMs`, `scrollIdleFallbackMs`, `snapshotItems` (300); `FG_SNAPSHOT`,
  `FG_MONTH_FORMAT`, `FG_LOCALE`, `FG_RE.isoMonth`.
- **Internals**: `parsePager()` is now `parseNextLink(root)` (takes a document, only follows
  links on the site's own host); `state.pager` became `state.feed`; the mini pill reads
  "N repacks loaded"; `render()` is split into `renderMeta`, `renderGrid`, `renderMore`.

## [0.7.6] — Hide games by genre, tag or by hand
- **Hide menu** in the filter row (next to genre and sort): a multi-select listbox. NSFW and
  Anime are pinned first, then every known genre alphabetically, each with a checkbox. Arrows
  move, Space/Enter toggle, Esc closes; the list stays open while toggling. The button reads
  "Hide", or "Hiding 2" with two genres hidden. `dropdown.js` got a multi mode
  (`initDropdown(..., multi)`) and `fillDropdown()`, which refills the genre and Hide lists
  from state on every render without losing keyboard focus.
- **Hidden means gone everywhere**: grid and list, Most Popular rail, Upcoming digest and
  search suggestions (the site-search results page is the same grid). One predicate decides
  (`isHidden` / `isHiddenBy` in `store.js`); nothing is hidden by default. Hiding never
  refills a page from the next one, so the pager stays as it was.
- **Honest counts**: the meta line keeps "N / total on this page" and adds "· 3 hidden" with a
  **Show** toggle that reveals hidden games for this page view only (a session flag, not
  saved). Revealed cards are dimmed with a "Hidden" badge; revealed rail entries are dimmed.
  The suggestions list ends with "N hidden" when it left matches out. The genre filter no
  longer offers a hidden genre.
- **NSFW detection** (automatic, new inferred label). A game is NSFW when an official tag
  matches `FG_NSFW.tag` (the site's real adult tag is "Adult", 43 posts; "Dating sim" is
  deliberately not enough: Monster Prom and Eternights carry it), or the description has one
  `FG_NSFW.strong` phrase (hentai, ecchi, H-scenes, "adult content", "sexually explicit"…), or
  three `FG_NSFW.weak` mentions (nudity, sex scenes, erotic, seduce, lust, nude…). Negations
  count as in genre inference ("no nudity"). The label is outside the 4-genre inference cap
  and goes first in `genres`, so a card shows why a game is hideable; `genreChipsHtml()`
  now words the inferred tooltip "Inferred, not an official site tag".
  Category 45 "Pink Paw Award" is **not** used: its 59 posts are the repacker's personal
  favourites (quality games, none adult), so it is no signal for adult content.
- **Details sheet**: a **Hide this game / Unhide** button and a small tag editor (an input
  suggesting every known genre; Enter or Add adds, each own tag has a remove button).
  A game hidden only by a hidden genre shows "Hidden by genre: …" there instead of Unhide:
  change the genre in the Hide menu.
- **Own tags** merge into the game's genres everywhere (filter, hide, search, chips, genre
  list) and go first. Their chip is tinted with the tooltip "Your tag".
- **Popular rail**: entries only have title, url and cover, so while any genre is hidden
  `taglookup.js` (new file) fetches the tags of uncached entries in one REST call
  (`/posts?slug=a,b,c&_fields=link,tags&per_page=N`), names the tag ids in a second
  (`/tags?include=…&_fields=id,name`), and caches them 7 days (`FG_LIMITS.popTagTtlMs`).
  The rail paints first and hidden entries drop out when the tags arrive (R8). It sees
  official tags (and NSFW from the Adult tag) only, not tags inferred from descriptions.
  No request is made while nothing is hidden.
- **Upcoming digest**: lines are plain text, so a line is hidden only when it names a game
  hidden by hand: letters and digits of the line equal the game's URL slug, or start with it
  (slugs of 5+ characters). Genres cannot hide digest lines, and a sequel starting with the
  same words is hidden with it.
- **Popup**: hidden genres as removable chips, an input with genre suggestions (datalist) to
  add one, and "Hidden games: N" with **Unhide all**. Changes reach open pages live
  through `storage.onChanged` (`applyHideKeys()` in `store.js`).
- `/` no longer jumps to the search box while a text field (the tag input) has focus.
- **Storage** (new keys only; `fg_enabled`, `fg_favs`, `fg_view`, `fg_theme` unchanged, no
  migration). Names are in `FG_KEYS` (`config.js`):
  - `fg_hidden_genres`: `string[]`, hidden genres in display spelling; compared by `genreKey`.
  - `fg_hidden_posts`: `string[]`, `normUrl()` of games hidden by hand.
  - `fg_user_tags`: `{ [normUrl]: string[] }`, the user's own tags per game (12 per game).
  - `fg_known_genres`: `string[]`, genres seen on pages and in suggestions (cap 500, oldest
    dropped); feeds the Hide menu, the tag editor and the popup.
  - `fg_pop_tags`: `{ posts: { [slug]: { at: ms, g: string[] } }, names: { [tagId]: name } }`,
    the rail's tag cache (200 newest entries kept).
- Removed `state.allGenres` (replaced by `pageGenres()` / `knownGenreList()`).
- New config values: `FG_KEYS`, `FG_NSFW`, `FG_PINNED_HIDE`, `FG_REST_TAGS_URL`,
  `fgSlugTagsUrl()`, `fgTagNamesUrl()`, `FG_RE.entity`, and `FG_LIMITS.knownGenresMax`,
  `userTagsMax`, `userTagChars`, `popTagTtlMs`, `popTagCacheMax`, `tagIdsMax`,
  `hideSlugPrefixMin`, `nsfwWeakMin`. New pure helpers: `isNsfw`, `uniqueGenres`,
  `canonGenre` (`parse.js`), `decodeEntities`, `slugOf` (`util.js`).
- Load order: `taglookup.js` sits after `store.js` (R1, R2 updated).

## [0.7.5] — Genres inferred from the description
- Each repack's genres are now enriched with tags found in the game's
  description text ("Roguelike", "Open World", "Co-op", "Soulslike", …), so the
  genre filter and the cards offer more, and more useful, genres. Search
  suggestions and the details sheet get them too (same parser).
- New pure `inferGenres(text, official)` in `parse.js`, driven by the
  `FG_GENRE_KEYWORDS` table in `config.js` (about 50 labels, each a precise
  regex; broad words such as "puzzle" need two mentions). A missed tag is
  preferred to a wrong one.
- Text scanned: the post title plus the untruncated "Game Description"
  section (DLC / requirement lists dropped; else the long description
  paragraphs). The Genres/Tags, Company, Languages and size lines, Repack
  Features and download sections are never scanned, so installer text such as
  "100% Lossless" cannot trigger a tag. Negated or compared uses ("not a horror
  game", "unlike other roguelikes", "inspired by RPGs") are ignored.
- Merging: official tags stay first, in order. Official near-duplicates are
  respelled to the table label ("Open world" → "Open World", "Rogue-like" →
  "Roguelike") and repeats dropped, so the filter list has one entry each.
  Inferred tags are appended only when no official tag already says the same,
  most-mentioned first, capped at `FG_LIMITS.inferredGenresMax` (4). Official
  tags keep their `genresPerCard` cap.
- `RepackItem.inferredGenres` lists which tags were inferred; `genres` is the
  merged list, so filter, search and sort are unchanged.
- Inferred chips look different from official ones (transparent, dashed
  outline) and carry the tooltip "Inferred from description", on cards and in
  the sheet (`fg-r-genre-inferred`, `genreChipsHtml()` in `util.js`). The genre
  dropdown lists inferred-only genres like any other.
- New config values: `FG_GENRE_KEYWORDS`, `FG_LIMITS.inferredGenresMax`,
  `genreTextChars`, `descHeadingMax`, `genreNegationChars`, `FG_RE.descSpoiler`,
  `descSkipHeading`, `genreNegation`.
- `descParagraphs()` in `parse.js` is the shared description-paragraph filter
  (the card snippet behaves as before).
- Fix: "Warhammer 40,000" showed as two tags, "Warhammer 40" and "000". The site's
  own tag taxonomy splits it (two tag links, `/tag/warhammer-40/` and
  `/tag/000/`), so the parser now glues a bare 3-digit tag back onto a preceding
  tag that ends in a digit (`mergeNumberTags()`, `FG_RE.tagDigitGroup` /
  `tagEndsDigit`). Official tags are now read from the link texts of the
  Genres/Tags line (`officialTags()` in `parse.js`); the comma split of the line
  text stays as the fallback for posts without links. "Side" and "Top" are
  genuine site tags (`/tag/side/`, `/tag/top/`), not truncation, and are left as is.

## [0.7.4] — Live search suggestions
- New `js/suggest.js`: typing 3+ characters in the overlay search box queries
  the site's WordPress REST API in the background (250 ms debounce), parses
  each post in a detached document with the existing `parseArticle` and lists
  up to 8 matches (cover thumbnail, title, repack size) in a dropdown under
  the box. The grid still does not filter while typing.
- Every row shows a 40×54 cover thumbnail (lazy-loaded); a row without a cover
  keeps an empty box so titles stay aligned.
- REST-backed: relevance-ordered, "Updates Digest" posts excluded at the source
  by category id (`FG_DIGEST_CATEGORY_ID`). If the REST call fails, it falls
  back to scraping the `?s=` results page (no covers, no magnets).
- Picking a REST result opens the sheet from the already-parsed post (seeded
  into `popCache`): no second fetch.
- Focusing the search box (click, Tab, **/**) or clicking it again after Esc /
  an outside click re-shows the matches for the text already in it. A query
  already answered paints instantly, without "Searching…".
- Dropdown shows "Searching…" and "No matches" states and ends with a
  "Search all results for “…”" row that runs the full site search.
- Picking a result opens the full post in the details sheet (instant skeleton,
  then fills in). The sheet's label reads "Search result" instead of a
  popular rank.
- Keyboard: **↓/↑** move the highlight (combobox + `aria-activedescendant`),
  **Enter** picks the highlighted row (otherwise it searches as before),
  **Esc** closes the list first, blur or an outside click closes it.
- One cached promise per query; stale responses are discarded; failures show
  "No matches" and are retried on the next lookup.
- New config values: `FG_LIMITS.suggestMinChars`, `FG_LIMITS.suggestMax`,
  `FG_SUGGEST_DEBOUNCE_MS`, `FG_REST_POSTS_URL`, `FG_REST_POST_FIELDS`,
  `FG_DIGEST_CATEGORY_ID`, `FG_DATE_FORMAT`, `fgSuggestUrl()`.
- Suggestions also skip non-repack titles ("Updates Digest for …") via
  `FG_RE.nonRepackTitle` (second guard, covers the fallback). The main grid is
  unchanged.
- Fixed garbled characters in the details sheet ("Fetching post details…",
  the "—" placeholders, the "·" date separator) and in README.md: UTF-8 text
  that had been saved as double-encoded.
- No storage keys changed.

## [0.7.3] — Search on Enter only
- Typing in the overlay search box no longer filters the grid. Search runs
  only on **Enter** (site-wide `?s=` search, as before).
- Clearing the box (Backspace or the clear "x") no longer navigates. On a
  search-results page, **Enter** on an empty box goes back to the main page;
  on other pages it does nothing.
- Placeholder / aria-label now read "Search repacks · press Enter".
- The `?s=` prefill on result pages is unchanged.
- No storage keys changed.

## [0.7.2] — No flash of the original site
- New `js/preload.js` (own content-script entry, `document_start`, with the
  CSS): hides `<body>` and paints the overlay base color (dark / light /
  system, matching the saved theme) on `<html>` before the site renders, so
  the first painted frame is already the overlay background.
- Main scripts now run at `document_end` instead of `document_idle`, so the
  overlay boots as soon as the DOM is parsed.
- `main.js` lifts the guard after boot, in a `finally` (a boot error still
  reveals the page); a 4 s failsafe (`FG_BOOT_FAILSAFE_MS`) does the same.
  Overlay disabled → guard lifts as soon as prefs load.
- No storage keys changed.

## [0.7.1] — Month archive browsing
- New **Month** dropdown in the filter row, built from the site's Monthly
  Archives widget (newest first, with post counts). Picking one loads that
  month; "Latest posts" returns to the homepage.
- The pager rolls over between months: on a month's last page, **Older**
  becomes the previous month's name; on its first page, **Newer** becomes the
  next month's name (both open that month's first page).

## [0.7.0] — Modern redesign
- New neutral zinc + indigo theme replacing the Apple HIG look (see DESIGN.md).
- Header: full-width sticky bar with brand, search and icon controls; genre /
  sort moved to their own filter row beside the result count.
- Pagination: Newer / Older links parsed from the site's own pager, so you
  can browse past the first page of repacks.
- Cards: icon save button (filled when saved), 16:10 covers with hover zoom,
  Copy-magnet and Open-post icons; Saved button shows a live count.
- Details sheet: blurred backdrop, icon close button, `role="dialog"`, focus
  moves to Close on open.
- Popup: on/off switch with status, segmented Layout / Appearance controls.
- No storage keys changed — saved repacks and prefs carry over.

## [0.6.0] — Code audit + modules
- Split the 735-line `content.js` monolith into ordered `js/` modules
  (config, util, parse, store, dropdown, theme, shell, render, sheet, main).
- Removed dead code: unused `SITE` const, unwired hide-feature plumbing,
  unused carousel title field.
- Moved all magic numbers/URLs/regexes into `js/config.js`; JSDoc types
  for repack items, popular entries and state.
- Added RULES.md, LICENSE (MIT), real extension icons.

## [0.5.2] — Clearing a site search returns home
- Emptying the search box on a `?s=` results page navigates back to the
  main page instead of filtering leftovers in place.

## [0.5.1] — Instant popular sheets
- Details sheet opens instantly with a skeleton state; off-page posts fill
  in on fetch. Hover/focus prefetches rail posts (cached). Fetch failures
  show an in-sheet fallback link instead of a surprise new tab.

## [0.5.0] — Custom dropdowns
- Genre and Sort are custom button+listbox dropdowns (native option lists
  are OS-rendered and unstyleable): full theming, arrow-key support,
  `aria-selected`, click-outside to close.

## [0.4.x] — Apple HIG theme + layout
- Full frosted-glass → Apple HIG redesign (see DESIGN.md): semantic color
  tokens with measured contrast, SF type scale, Auto/Light/Dark toggle,
  right popular rail, Upcoming as honest text digest, real site search
  on Enter, film-grain background texture.

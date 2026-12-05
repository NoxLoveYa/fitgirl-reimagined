# Changelog

All notable changes to FitGirl Reimagined, newest first.
Versioning: patch per user-visible change (see RULES.md R15).

## [0.8.1] — fixes from testing 0.8.0 on the real site (search results first)
0.8.0 is still unreleased; this is the fix pass after the first test on `?s=` pages. `RepackItem` gains
`partial` and `covers`, so `FG_SNAPSHOT.version` is now 2 (an older Back snapshot is simply ignored);
`manifest.json` 0.8.1; new file `js/enrich.js` (between `scroll` and `sheet`, RULES R1/R2 updated).

**Root causes**
- **Covers missing on search pages**: a `?s=` page lists `.entry-summary` excerpts, which have no `<img>`
  and no magnets, so every card and the sheet had the "FG" placeholder and "No magnet parsed". Other
  pages were not affected by extraction: the first image was found for 100% of 200 newest posts (REST),
  410 of 411 posts sampled back to 2016 (the one miss is a news post with no image), and 100% of the
  home, `/page/2/`, tag and month pages; no `data-src` / `data-lazy-src` / smiley / `http:` cover exists
  on the site today. What does fail "sometimes" is the image host: 5 of 200 cover requests
  (`i5` / `i6.imageban.ru`, 2.5%) died with ECONNRESET or a timeout, and every one succeeded when
  retried at once. Nothing retried, so the placeholder stayed.
- **Excerpt fields ran into the next text**: the excerpt is ONE paragraph, and the parser took each spec
  value to the end of the line. It also did not know "Companies:" (plural, on 102 of the 200 newest
  posts, so Studio was empty for ~64% of the posts), and took the excerpt's "Continue reading" link as
  a genre tag.
- **ALL CAPS titles**: not a CSS leak. `parseArticle` read titles, the category and the date with
  `innerText`, which applies the site theme's `text-transform: uppercase` (`.entry-title`, `.cat-links`)
  to what it returns, so `titleRaw` and `cat` were stored in capitals ("LOSSLESS REPACK", "HORIZON: …").
  Now `textContent`.
- **Digests and the Updates List as cards**: no filter existed on the grid, only a title regex on
  suggestions that matched `Updates Digest` alone.

**Changes**
- **Enrichment** (`js/enrich.js`): items parsed from an excerpt are `partial: true`. After the first
  render, one REST request per listing page (`/posts?slug=a,b,…&_fields=id,title,link,content,date,categories`,
  up to `FG_LIMITS.enrichBatch` slugs) completes them: each post is built into an item by `restPostItem`,
  the same function the search suggestions use (that code moved out of `suggest.js`: one copy), and merged
  into `state.items` in place. Only the affected cards or rows are redrawn (`refreshItems` in `render.js`:
  scroll position and focus kept; the grid is rebuilt only if the new genres hide a game or the sort moves
  one), and the counters and genre menu follow. Requests are sequential, deduped, aborted on disable and
  pagehide, and wait while the tab is hidden. Appended infinite-scroll pages are enriched the same way.
  `popCache` is seeded with the completed items. Opening a still-partial item shows the loading skeleton
  and fills in from the fetched post (`openPopular`), never "No magnet parsed". If the post cannot be
  fetched the sheet says so.
- **Excerpt-safe parser** (`parse.js`, pure): `specValues` cuts every spec value at the next label or the end
  of its line, drops the "… Continue reading" tail, keeps only the size token of a size
  (`FG_RE.sizeToken`, with its "from", now also "5.6/5.8 GB"), ends Languages where the codes end, and
  knows "Companies:". `officialTags` accepts `/tag/` links only and, without links in the line (an
  excerpt), uses the post's footer tag links. Full posts benefit too: Studio is found on every post that
  has it. A full post's "[Selective Download]" no longer rides along in the size text.
- **Non-game posts**: `isNonRepack` (one predicate, called by `parseArticle`, which returns `null`) drops
  `Updates Digest …`, `Updates List`, `… Updates posted`, `… Repack Updated` and any article classed
  `category-updates-digest` or `type-page`. Grid, list, appended pages and suggestions all go through it,
  so the meta line counts only games and never claims or hides the dropped posts. Measured on the real
  data: of the 6 articles of `?s=horizon+forbidden+west` 5 are dropped (3 digests, the Updates List page,
  the "Updates posted" news); all 5 digests of a `?search=updates` sample (40 posts) are dropped by their
  category and no game is.
- **Posts with no Repack Size are no games either** (`isSizeless` in `parse.js`, beside `isNonRepack`). About
  190 site news posts ("A Call for Donations", "HDD or SSD?", "September 3rd", mostly category
  Uncategorized) listed as cards reading "No size parsed"; every real repack has a "Repack Size" line, so
  `parseArticle` now returns `null` for a complete post without one. Grid, list, appended pages, suggestions
  (REST) and the meta counts all go through it, so these posts are never counted as hidden games. An
  excerpt (`partial`, search pages) is not judged: it may be cut before the line. It stays until its full
  post has been read; if the post still has no size (or is gone) `dropSizeless` (`enrich.js`) removes it from
  `state.items` and the Back-snapshot pages, and `refreshItems` rebuilds the grid through the anchored path
  (the scroll anchor is the first card still standing, and focus moves to the next card). Measured on the real
  REST data: of the 196 Uncategorized posts, 7 are games and kept (they have a size), 9 were already dropped
  by title (3 digests, "Updates posted", 5 "Repack Updated"), and 180 have no size (all news, polls, tests,
  notices; "Grand Theft Auto 6: An Extended Look" and "Heroskeep: The Malware Distributor" carry magnet links
  but are a trailer video and a malware note, not repacks). Of the 200 newest posts of the site 174 are kept
  and, besides the 24 digests, only "A Call for Donations" and the Upcoming post (dropped by its own rule)
  have no size. In 800 newest posts no dropped post has a "Repack Features", "Original Size" or
  "Genres/Tags" line.
- **Size caption**: the original size reads "of 128.5 GB" (`sizeCaption` in `util.js`, `FG_RE.sizeFromPrefix`),
  after a dot set in CSS: "8.4 GB · of 21.7 GB", and "from 75.8 GB · of 128.5 GB" for a selective download
  (it used to read "from 75.8 GB  from 128.5 GB"). An original that itself starts with "from" loses that
  prefix in the caption. Cards and list rows only (the list row stacks the two without the dot); the sheet
  tiles keep "Repack" and "Original" with the plain values. Sorting by size and the saving % are unchanged.
- **Covers**: `coverUrls` prefers the content's left-aligned image (the site's cover pattern), skips
  smileys/emoji/avatars/tracking pixels/spacers and anything 48px or smaller, and `torrent-stats.info`
  (the seeders badge image that follows the cover: 570 of them in 680 posts sampled), and reads `src`, `data-src`,
  `data-lazy-src`, `data-original`, then the first `srcset` URL. Two more images are kept as `covers`.
  `http:` images on imageban.ru, riotpixels.net and the site itself are upgraded to `https:` (verified:
  imageban covers are all https already; `s01.riotpixels.net` answers 301 to https and serves the same
  jpeg over https). One capturing `error` listener on the overlay root (no inline handler, CSP):
  a failed cover is retried once after `FG_LIMITS.coverRetryMs`, then its next image is tried once, then
  the placeholder shows. Covers in cards, rows, the sheet (and its blurred background) and suggestion
  thumbnails are all marked for it (`coverAttrs`).
- **Site-theme guard** (`reimagined.css`, DESIGN.md "Living inside the site's stylesheet"): measured with
  the site's real stylesheets, the theme's `button:hover, button:focus` painted overlay buttons
  `#41a62a` (green background after a click on Genre, Sort, Hide, Save, the round icon buttons) and
  white text, `a:hover` turned the brand and icon links green, `a:focus` drew a dotted outline on sheet
  links, `input:focus` a border on the search box, and `dt` was bold. Fixed: `text-transform: none` inside
  the overlay and the mini bar, and a state restore beside each button and link style.
- `stripLabel` (util.js) removed: sizes no longer carry their label. The suggestion's own size
  extraction moved into the parser.
- Sheet tile labels are 600 weight (they were bold only because the theme's `dt` rule reached them).

**Not done / open**: site news posts in the "Uncategorized" category other than those matched by title
(for example "A Call for Donations", "September 3rd", "HDD or SSD?") still list as cards without a size.
All that was verified here ran in headless Chromium against saved copies of the real pages and the live
REST API; the extension itself was not loaded.

## [0.8.0] — Liquid Glass redesign
Spec: `docs/redesign/liquid-glass-spec.md`, mockup `docs/redesign/liquid-glass-mockup.html`. Delivered
in three parts (below). RULES R2 ("a change touches one file") cannot hold for a redesign; this is
accepted. No storage key or `RepackItem` field changes (`FG_SNAPSHOT.version` stays 1).

**Part 1 — tokens, toolbar, title row, menus, suggestions**
- **Tokens and materials**: v0.7 zinc/indigo tokens replaced by the spec's dark and light
  colour tokens (pink accent: fill `#d6246e` / `#d1196a`, text `#ff6fa3` / `#c2185b`), regular and
  thick glass, glass edge, elevation, motion easings; system font stack only (`Inter` dropped).
  Ambient wash on a `position: fixed` pseudo-element of `#fg-r-root`. Pre-paint guard and
  `body.fg-r-hide-orig` colours now match the new base (`#0b0b0e` / `#f2f2f7`).
- **Blur budget**: real `backdrop-filter` only on the toolbar capsules, the mini bar and one open
  menu or the suggestions popover. The card badges and save button are faux glass
  (translucent dark fill) and the sheet scrim no longer blurs the page.
- **Toolbar**: no bar background; brand, then separate 46px glass capsules (`.fg-r-cap`) for
  search, Saved, Layout, Appearance and Original (38px controls inside), over a scroll-edge fade.
  Under 1100px the brand title hides, under 900px Saved / Original show icons only (labels kept
  for assistive tech), under 760px search moves to its own row.
- **Title row**: new `<h1 class="fg-r-h1">` ("Latest repacks", the month name, or
  "Results for “q”"; set with `textContent`). The meta line (same `#fg-r-meta`, `aria-live`, with
  the "N hidden · Show" peek button) sits under it as a footnote. Month, Genre, Sort and Hide are
  solid-fill pop-up capsules on the right with a chevron; the open one turns thick glass.
- **Menus**: thick glass, radius 22, 38px rows, check icon (`aria-hidden`) on the selected row,
  solid accent highlight with white text, checkbox-style check in the Hide multi-select.
  Keyboard behaviour is unchanged. New icons `check` and `chevD`.
- **Suggestions**: thick-glass popover, 680px wide, radius 26, "Repacks" caption, 62px rows with
  38×50 covers, matched words in bold (`<mark>`, new pure helper `highlightMatch` in `util.js`,
  escaped piece by piece), size right-aligned, solid accent highlight, and a "Search all results
  for …" footer row with a search icon. The status line (Searching… / No matches / N hidden) stays
  outside the listbox and now sits under the rows.
- **Accessibility**: focus ring in accent text with a background halo; new
  `prefers-reduced-transparency` (opaque surfaces, no blur, no wash) and `prefers-contrast: more`
  handling, `prefers-reduced-motion` keeps opacity fades only. `corner-shape: squircle` only
  inside `@supports`.
- Areas still on their v0.7 layout (cards, list, rail, digest, sheet, mini bar, popup) read the
  old variable names, which are now aliases of the new tokens until parts 2 and 3.
- `manifest.json` 0.8.0.

**Part 2 — content layer: cards, list, rail, digest, status, mini bar**
- **Poster cards** (`cardHtml`): 3:4 cover in 8px padding (radius 26 / 18), "New" and the green
  "−N%" badge top-left, a faux-glass save button top-right (no `backdrop-filter`). Body: the title
  as a `<button>` that opens the details, version line, repack size in green with "from" the
  original, up to two genre chips (official first, then inferred, then your own; new pure helper
  `officialFirst` in `util.js`), and a footer with a compact date ("Dec 2", `shortDate`; the full
  date is its tooltip) and round icon buttons for Copy magnet ("Copied" text state) and Open post,
  each with `aria-label` and `title`. Tab order: title, save, copy, open. The description left
  the card (it stays in the sheet). Hover lifts the card 3px; the shadow sits on a `::after` layer
  that fades by opacity (`overflow-clip-margin` keeps it from being clipped by
  `content-visibility`). Four columns beside the rail at 1280px, two under 760px.
- **List view** (`rowHtml`, new; the list used to reuse card markup): one solid list box, rows with
  a 52×70 thumb, title + New badge, version and date, up to three single-line chips, right-aligned
  sizes, the save badge, and save / copy / open icon buttons. Chips drop out under 900px; on a
  phone the size sits under the title and "from …" is left out. `gridHtml`, `appendGrid` and the
  scroll anchoring work on either view (`FG_ITEM_SELECTOR`), including append-only in list view.
- **Genre chips**: official = solid, inferred = dashed outline ("Inferred from description"),
  your own = accent tint with a dot ("Your tag"). Each also carries hidden text ("(inferred from
  description)", "(your tag)"), so the kind is never colour alone (R11).
- **Hidden while peeking**: the cover, title and meta dim; a "Hidden" text badge, the save / copy /
  open buttons stay at full strength (cards and rows).
- **Popular rail**: thick glass colour without blur, radius 30, 17px rank numerals (ranks up to
  `FG_LIMITS.popularTop` in accent text, by rank not by position), 42×56 covers, two-line names,
  Hide as a capsule; title is now "Popular this week". Under 1024px it is a static snap row below
  the grid. The hover/focus prefetch is unchanged.
- **Upcoming digest**: solid card, radius 26, two numbered columns, "Copy list" / "Hide" capsules.
  Shows the first `FG_LIMITS.upcomingShown` (now 10, was 30) titles, then a "Show all (N)" /
  "Show fewer" disclosure button (`aria-expanded`, `aria-controls`; state `state.upcomingOpen`,
  session only). The parser's cap (`upcomingCap` 60) and "Copy list" (copies every title) are
  unchanged, as is the "Plain text from the original post, no links to open" footnote.
- **Status under the grid** (`#fg-r-more`, still `aria-live="polite"`): a small centred capsule in
  glass colour without blur. Loading… with a spinner (static under `prefers-reduced-motion`),
  "You've reached the end" as a plain footnote, "Couldn't load more · Retry" and "No more matches
  in the next pages · Load more" with accent capsule buttons.
- **Month headings** are section titles ("November 2026", 17px) with a trailing hairline in the
  grid; in the list box they get row-like padding. **Empty state**: centred text and a filled
  "Clear filters" capsule (same handler).
- **Mini bar** (`#fg-r-mini`): a glass capsule at the bottom left with real blur and a real
  switch (`role="switch"`, `aria-checked`, label "Reimagined", described by the count: "N repacks
  loaded", or "Original site" when off). It carries its own tokens (it sits outside
  `#fg-r-root`) and follows light/dark through `body.fg-r-light`. The footer's bottom padding is
  104px so the last row and the status line clear it, also at 390px. `syncMini()` in `shell.js`
  now writes the switch and the count from `state`.
- **Cleanup (R9)**: v0.7 card, list, rail, digest and pager CSS removed, with the retired
  variables `--fg-separator`, `--fg-shadow`, `--fg-lift`, `--fg-border-strong` and `--fg-gold-*`.
  The details sheet CSS (part 3) now reads the new tokens instead (`--fg-sep`, `--fg-sep-g`), so
  its hairlines are slightly lighter until part 3 restyles it. `.fg-r-actions`, `.fg-r-desc`,
  `.fg-r-link` and the `ver` badge are gone. Genre chips shown: `genresShown` became
  `genresShownCard` (2) and `genresShownRow` (3).
- No `RepackItem` field or storage key changed: `FG_SNAPSHOT.version` stays 1.

**Part 3 — details sheet, popup, follow-ups, docs**
- **Details sheet** (`sheet.js`): thick glass with real blur (the one transient overlay in the blur
  budget), max width 1060, radius 36, scrim without blur (a pseudo-element, so fading it never dims the
  sheet). Hero: a blurred cover background (one static `filter` element, dropped under reduced
  transparency), a 196px 3:4 cover, the kicker (category and date), the title, five tiles (Repack,
  Original, You save, Studio, Languages; a tile without a value is left out), every genre chip (official,
  inferred and your own styles kept) and the actions **Copy magnet** (first magnet, filled), **Save** and
  **Open post**. Body: About and Screenshots on the left; Magnets (rows with Copy and Open), Torrent pages
  and "Open full original post" on the right; a **Manage** group across the bottom with Hide / Unhide
  this game, "Hidden by genre: …" and the own-tag editor (v0.7.6 behaviour, restyled; the tag-remove
  button is now a 24px target). Close is a glass circle, top right. Under 760px it is full width with
  radius 28, the cover above the title and the columns stacked. It is anchored near the top, so the
  skeleton and the loaded post share a position.
- **Save in the sheet**: a pressed toggle (`aria-pressed`, "Save" / "Saved", filled bookmark) on
  `state.favs`; new `toggleFav(id)` in `store.js` (the card button uses it too), then `render()`, so the
  card, row and Saved count behind the sheet are in sync.
- **Skeleton and error** use the same frame as the loaded sheet: shimmer blocks in the tiles, buttons and
  rows (a plain fill under `prefers-reduced-motion`), a real "Open post" link, `aria-busy`; the error
  state has a message (`role="alert"`) and an "Open post" button. The old per-element inline styles are
  gone (`.fg-r-sk-*` classes).
- **Focus and scrolling**: `aria-modal` dialog labelled by the title (`aria-labelledby`, all three states
  have `#fg-r-m-title`); the page behind is `inert` and locked (`html.fg-r-lock`, `overflow: hidden` with
  `scrollbar-gutter: stable`, so nothing shifts); Tab and Shift+Tab wrap inside the sheet; focus goes to
  Close on open and returns to the opener on close (card title, row, rail entry or the search box for a
  suggestion; a redrawn card or rail entry is found again by `data-id` / `data-pop`, else the first
  card). Escape closes the sheet; in the tag box the first Escape clears the typed text. Closing is
  idempotent, so `main.js`'s Escape handler and `suggest.js`'s (which stops propagation while its list is
  open) do not conflict. Coming back to the search box does not pop the suggestion list open again.
  `openModal` now takes the opener for clicks that do not focus a control (a card cover).
- **Popup**: rewritten to the spec: 320px, ambient wash, two translucent group cards without blur
  (Overlay switch row with status, Layout and Appearance as segmented text controls; hidden-genre chips,
  add input, "Hidden games: N" and Unhide all), a filled "Open FitGirl" capsule and the `/` tip. FitGirl
  pink accent, one token set with `light-dark()`: it follows the system setting, or the stored `fg_theme`
  when Light or Dark is chosen (`popup.js` sets `data-theme`, and `aria-pressed` on the segments).
- **Mini bar**: collapses to just its switch while the reader scrolls down (past
  `FG_LIMITS.miniCollapseFrom`, steps under `FG_LIMITS.miniScrollDelta` ignored), so it no longer covers
  card text; scrolling up, hover or focus expands it. One passive scroll listener read once per frame;
  the label and count fade (opacity and transform) while the width snaps; reduced motion just snaps.
  The switch keeps `role="switch"`, `aria-label="Reimagined"` and the count as its description. It is
  hidden (and inert) while the sheet is open, so it no longer floats over it.
- **Cards**: the NSFW chip is always first (`officialFirst` pins `FG_NSFW.label`), so two chips of room
  can no longer push it off behind official tags.
- **Cleanup (R9)**: the v0.7 sheet CSS (`.fg-r-m-head`, `-specs`, `-grid`, `-desc`, `-cat`, the old
  `.fg-r-sk` margin rules) and the old popup CSS are gone; magic values moved to `config.js`
  (`FG_COPIED_MS`, `FG_FOCUSABLE`, `FG_LIMITS.magnetLabelChars`, `miniCollapseFrom`, `miniScrollDelta`).
  New pure helper `stripLabel` in `util.js` (the sizes line and the tiles share it). Screenshot links in
  the sheet carry an accessible name; the sheet's kicker rank is escaped as a number.
- **Docs**: `DESIGN.md` rewritten for Liquid Glass (tokens, materials and blur budget, components,
  accessibility, performance, responsive); the spec's §6 open points are marked resolved; README updated.
- **Known gaps**: the sheet has no close animation (it hides at once so focus returns immediately).
  Not tested in a real Chrome profile on fitgirl-repacks.site (the extension could not be loaded in the
  harness): see the checks listed with this change.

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

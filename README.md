# FitGirl Reimagined

A clean, modern "Liquid Glass" front-end for [fitgirl-repacks.site](https://fitgirl-repacks.site/)
— poster cards, site search, size insights, and a popular rail. Controls float on
translucent glass over a solid content layer, in FitGirl pink. A Chrome/Arc
(MV3) extension that restyles the page in place. No tracking, no servers,
no dependencies.

> Unofficial project. Not affiliated with FitGirl. All repack content belongs
> to its respective owners.

## Features

- **Poster cards** (3:4 covers) with NEW / compression-saving badges, version, and
  repack size "from" the original up front; a list view with one row per repack
- **Live search suggestions** with covers, from the site's own search (3+ characters), no grid filtering
- **Real site search** — type, then press Enter to run the `?s=` search (typing never filters)
- **Most Popular rail** (sticky right column) with hover-prefetch instant sheets
- **Upcoming digest** as an honest numbered text list (first 10, "Show all") with copy-to-clipboard
- **Details sheet** per repack: blurred-cover hero, size / saving / studio / language tiles,
  Copy magnet, Save, Open post, description, screenshots, magnets and torrent pages, and a Manage
  group (hide the game, your own tags); keyboard-trapped, with focus returned on close
- **Floating mini switch** (bottom left) that shrinks to just the switch while you scroll down
- **Auto / Light / Dark** themes, glass that turns opaque under the OS reduced-transparency and
  increased-contrast settings ([DESIGN.md](DESIGN.md))
- **Infinite scroll**: more posts appear as you scroll, prefetched in the background so
  there is no wait; it follows the site's own next link on the home page, month archives,
  search results and tag pages, and runs on into the next older month with a month heading
- **Month picker** to jump to a month of the archive
- **Inferred genres**: tags such as Roguelike, Open World or Co-op are added
  from the description text; they show as dashed chips, official tags stay first
- **Hide games** by genre or tag (NSFW and Anime pinned, any genre works) from the
  Hide menu or the popup, or one game at a time from its details sheet; hidden games
  disappear from the grid, popular rail, upcoming list and search suggestions
- **NSFW detection**: adult games are labelled automatically (the site's "Adult" tag, or
  clear adult wording in the description) so they can be hidden in one click
- **Your own tags** on any game, searchable, filterable and hideable like official ones
- **Saved list**, genre + sort dropdowns, grid/list layouts, `/` shortcut

## Install (developer mode)

1. Clone or download this repo.
2. Open `chrome://extensions` (or `arc://extensions`), enable **Developer mode**.
3. **Load unpacked** → select this folder.
4. Open [fitgirl-repacks.site](https://fitgirl-repacks.site/) — the overlay appears.
   The floating switch (bottom-left) toggles back to the original site anytime.

## Screenshots

No screenshots are committed. The approved design is `docs/redesign/liquid-glass-mockup.html` (open it
in a browser; add `?view=browse|list|details|search|popup&theme=light|dark` to show one view) with its
spec in `docs/redesign/liquid-glass-spec.md`. Verify changes with a real screenshot after reloading the
unpacked extension (RULES.md R16): the grid, the sheet (loaded, skeleton, error), the popup, dark and light.

## Usage

| Action | How |
|---|---|
| Focus search | Press `/` |
| Suggestions | Type 3+ characters; a dropdown lists matching repacks (grid is not filtered) |
| Pick a suggestion | Click it, or **↓/↑** to highlight then **Enter**; opens the details sheet. **Esc** closes the list |
| Site-wide search | Type + **Enter** with no suggestion highlighted, or the last "Search all results" row |
| Back to homepage | **Enter** on an empty search box on a results page |
| Details | Click a card title or cover, a list row, a popular row or a suggestion. **Tab** / **Shift+Tab** stay inside the sheet; **Esc** (or the Close button, or a click outside) closes it and puts focus back where you were. In the tag box, **Esc** first clears the text |
| Copy a magnet | Copy button on a card or row (first magnet), **Copy magnet** or a row's **Copy** in the sheet; the button says "Copied" for a moment |
| Mini switch | Bottom-left switch turns the overlay on and off; it shrinks to just the switch while you scroll down and expands on scroll up, hover or focus |
| Browse older posts | Just scroll; the page keeps loading. "You've reached the end" marks the last page. If a request fails, press **Retry**; with a narrow filter that matches nothing for 5 pages, loading pauses until you press **Load more** |
| Come back to where you were | Browser **Back** after leaving the page restores the loaded posts and scroll position (kept for this tab session only) |
| Save a repack | Bookmark button on a card or row, or **Save** in the details sheet (the **Saved** toolbar button filters to them) |
| Hide a genre | **Hide** menu in the filter row: tick NSFW, Anime or any genre (**↓** to open, **Space**/**Enter** to toggle, **Esc** to close). The popup lists the same genres as chips and lets you add one |
| Hide one game | Open its details sheet, **Manage** > **Hide this game** (**Unhide** brings it back); **Unhide all** in the popup |
| See hidden games | **Show** next to "N hidden" in the result line; revealed games are dimmed and badged. Leaving the page view resets it |
| Tag a game | In the sheet's **Manage** group type a tag (suggestions from known genres), **Enter** or **Add tag**; the **x** on a tag removes it |
| Theme | Auto / Light / Dark in the toolbar or popup; the popup itself follows the system setting, or your choice when it is Light or Dark |

## Project structure

```
manifest.json        MV3 manifest (versioned per change, see CHANGELOG.md)
js/
  config.js          URLs, limits, sort options, page markers (R3)
  preload.js         document_start guard: no original-site flash before the overlay
  util.js            Pure helpers: escapeHtml, safeUrl, officialFirst, highlightMatch, gbToNum, normUrl (R4)
  parse.js           Source-page parsers → plain data, never throws (R5)
  store.js           Single state object + chrome.storage prefs, hide predicate (R6)
  taglookup.js       Tags of rail entries by slug: one REST call, 7-day cache (R8)
  dropdown.js        Custom accessible listbox widget (single and multi select)
  theme.js           Auto/Light/Dark resolution + application
  shell.js           Toolbar + layout skeleton + mini switch, owns DOM refs
  render.js          state → DOM: cards, rows, rail, digest, scroll status (R7)
  scroll.js          Infinite scroll: prefetch buffer, sentinel, Back snapshot (R8)
  enrich.js          REST posts → items (suggestions, search pages); completes excerpt items in place (R8)
  sheet.js           Instant details sheet (post, skeleton, error), focus trap, prefetch cache (R8)
  suggest.js         Live search suggestions dropdown (R8)
  main.js            Boot sequence only
reimagined.css       Liquid Glass theme: tokens, materials, components, `fg-r-` prefixed (R13)
popup.html / popup.js  Toolbar popup: toggle, layout, theme, hidden genres
icons/               Extension icons
docs/redesign/       Liquid Glass spec and approved mockup
DESIGN.md            Visual system: tokens, materials, blur budget, measured contrast
RULES.md             Maintainability rules every change follows
CHANGELOG.md         Release history
```

## Privacy

Everything runs locally in your browser. The only network calls are the ones
*you* trigger: loading the site itself, fetching the site's next listing pages in the
background as you scroll (one request at a time, at most two pages ahead, nothing while
the tab is hidden or the overlay is off), prefetching a post when you hover
its popular row, and fetching the site's search page for suggestions as you
type (3+ characters, to fitgirl-repacks.site only), and, only while you hide a genre,
one lookup of the popular rail's tags (cached 7 days). Preferences (theme, layout, saved list,
hidden genres and games, your own tags) stay in `chrome.storage.local`. No analytics, no
external requests.

## Contributing

Read [RULES.md](RULES.md) first — especially R1 (file order/scope), R5
(parsers never throw) and R16 (verify with a real screenshot). Keep it
dependency-free.

## License

MIT — see [LICENSE](LICENSE).

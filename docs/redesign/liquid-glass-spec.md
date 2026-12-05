# Direction A: Liquid Glass (spec)

Mockup: `mockup-A.html` (unscaled, add `?view=browse|list|details|search|popup&theme=light|dark` to show one view).

Controls float on a translucent glass layer above solid content, following the current HIG rule
"Liquid Glass forms a distinct functional layer for controls and navigation ... Don't use Liquid Glass
in the content layer". So the toolbar, sidebar (popular rail), menus, suggestions, pager, mini bar and
details sheet are glass; cards, the upcoming digest and list rows are solid. Shapes are capsules and
large concentric rounded rectangles. A faint pink/indigo ambient wash sits behind everything so the
glass has something to refract.

## 1. Tokens

All tokens live on `#fg-r-root` (dark is the default) with `#fg-r-root[data-theme="light"]` overrides (R13).
Names keep the current `--fg-*` scheme so existing selectors keep working.

### 1.1 Color

| Token | Dark | Light | Use |
|---|---|---|---|
| `--fg-bg` | `#0b0b0e` | `#f2f2f7` | page base, preload guard color |
| `--fg-card` | `#16161a` | `#ffffff` | cards, digest, list box (solid content layer) |
| `--fg-fill` / `--fg-fill-2` | `rgba(255,255,255,.08)` / `.16` | `rgba(118,118,128,.12)` / `.24` | chips, icon buttons, pop-up buttons, switch track |
| `--fg-label` | `#f5f5f7` | `#1d1d1f` | primary text, all toolbar icons and labels |
| `--fg-label-2` | `#aeaeb2` | `#515154` | secondary text on solid surfaces |
| `--fg-label-3` | `#8e8e93` | `#6c6c70` | decorative indices only (digest numbers) |
| `--fg-label-2g` | `#aeaeb2` | `#3c3c43` | secondary text **on glass** (darker in light mode) |
| `--fg-sep` / `--fg-sep-g` | `rgba(255,255,255,.09)` / `.12` | `rgba(60,60,67,.13)` / `.14` | hairlines on solid / on glass |
| `--fg-accent` (fills) | `#d6246e` | `#d1196a` | filled buttons, New badge, Saved count, switch on, menu highlight |
| `--fg-accent-text` | `#ff6fa3` | `#c2185b` | links, accent labels, focus ring, rank 1-3 |
| `--fg-green` | `#30d158` | `#1e7e34` | repack size figures |
| `--fg-green-fill` / `--fg-on-green` | `#30d158` / `#052e16` | `#1e7e34` / `#ffffff` | save % badge, "Copied" state |
| `--fg-amb-1` / `--fg-amb-2` | `rgba(214,36,110,.24)` / `rgba(99,102,241,.16)` | `.14` / `.10` | ambient wash gradients |
| `--fg-scrim` | `rgba(0,0,0,.5)` | `rgba(20,10,30,.28)` | sheet backdrop (no blur) |

Logo tile: `linear-gradient(145deg, #d6246e, #a3124c)` with white "FG" (4.84 to 7.64).

### 1.2 Measured contrast (WCAG 2.x relative luminance, computed in Node)

| Pair | Dark | Light | Bar |
|---|---|---|---|
| White label on accent fill | 4.84 (`#fff` / `#d6246e`) | 5.17 (`#fff` / `#d1196a`) | 4.5 text |
| Accent text on page bg | 7.54 (on `#0b0b0e`) | 5.26 (on `#f2f2f7`) | 4.5 |
| Accent text on card | 6.92 (on `#16161a`) | 5.87 (on `#fff`) | 4.5 |
| Accent text on chip fill | n/a | 5.11 (on `#efeff0`) | 4.5 |
| Accent fill vs page bg (component) | 4.06 | 4.64 | 3.0 non-text |
| Primary text on bg / card | 18.05 / 16.57 | 15.08 / 16.83 | 4.5 |
| Secondary text on card | 8.16 | 7.91 | 4.5 |
| Secondary text on bg | 8.89 | 7.09 | 4.5 |
| Secondary text on chip fill | 6.58 | 6.88 | 4.5 |
| `label-3` (decorative) on card | 5.53 | 5.23 | none required |
| Green figure on card / bg | 8.92 (card) | 5.14 (card) / 4.60 (bg) | 4.5 |
| Save badge text | 7.37 (`#052e16` on `#30d158`) | 5.14 (`#fff` on `#1e7e34`) | 4.5 |
| Focus ring vs bg | 7.54 | 5.26 | 3.0 non-text |

Glass worst cases (glass alpha composited over the worst backdrop: pure white for dark glass, pure black
for light glass):

| Surface | Pair | Worst | With scroll-edge effect |
|---|---|---|---|
| Toolbar (regular, dark .70) | `--fg-label` on effective `#606060` | 5.78 | 7.5+ |
| Toolbar (regular, dark .70) | `--fg-label-2g` (placeholder, kbd hint) | 2.84 | 7.54 |
| Toolbar (regular, light .72) | `--fg-label` / `--fg-label-2g` on `#b8b8b8` | 8.48 / 5.52 | higher |
| Sheet, menus, suggestions (thick, .90) dark | label-2g / accent text on `#333` | 5.71 / 4.85 | n/a |
| Sheet, menus, suggestions (thick, .90) light | label-2g / accent text on `#e6e6e6` | 8.77 / 4.71 | n/a |
| Save button on cover (faux glass `rgba(0,0,0,.5)`) | white icon over a white cover | 4.00 | n/a |

Rules that follow from this table:
- On the regular (toolbar) glass, every icon and label uses `--fg-label`; `--fg-label-2g` is only for
  the placeholder and the `/` hint. The scroll-edge fade (section 1.3) is mandatory, not decorative.
- Accent appears on glass only as a solid fill with white text (count badge, highlighted menu row,
  Copy buttons) or as accent text on the thick (.90) variant.

### 1.3 Materials

| Material | Dark | Light | Filter | Where |
|---|---|---|---|---|
| Regular glass | `rgba(28,28,32,.70)` | `rgba(250,250,252,.72)` | `blur(24px) saturate(180%)` | toolbar capsules, mini bar |
| Thick glass | `rgba(28,28,32,.90)` | `rgba(255,255,255,.90)` | `blur(40px) saturate(180%)` | open menu, suggestions, sheet, open pop-up button |
| Glass, no blur | same as thick | same as thick | none | popular rail and pager on wide layouts (their backdrop is only the smooth ambient wash, so blur adds nothing visible) |
| Faux glass | `rgba(0,0,0,.5)` | same | none | save button on covers |
| Glass edge | `inset 0 1px 0 rgba(255,255,255,.16), inset 0 0 0 1px rgba(255,255,255,.07)` | `inset 0 1px 0 rgba(255,255,255,.95), inset 0 0 0 1px rgba(0,0,0,.05)` | | all glass |
| Scroll-edge effect | `linear-gradient(var(--fg-bg) 35%, transparent)` at `opacity:.9`, from the top to 26px below the toolbar | same | none | behind toolbar |
| Ambient wash | three radial gradients (`--fg-amb-1/2`) | same, lower alpha | none | `#fg-r-root::before`, `position:fixed`, `z-index:-1` (the v0.6 grain pattern) |
| Background extension | blurred copy of the cover, `filter: blur(48px) saturate(1.3)`, opacity .55, masked to fade out | same | static filter, rendered once | sheet hero |

### 1.4 Radii (concentric: inner radius = outer radius minus padding)

| Element | Radius |
|---|---|
| Buttons, chips, badges, segmented, search field, pop-up buttons, pager, mini bar | capsule (`999px`; 46px controls = 23) |
| Card / cover inside (8px padding) | 26 / 18 |
| Menu, suggestions popover / rows inside (6px padding) | 22-26 / 16-20 |
| Popular rail / rows | 30 / 16 |
| Sheet / tiles, link groups / hero cover | 36 / 16, 20 / 22 |
| List box / rows / thumbs | 26 / 20 / 12 |
| Logo tile | 11 |

Continuous corners: add `corner-shape: squircle` inside `@supports (corner-shape: squircle)` as a
progressive enhancement (Chromium only; other engines keep plain rounding).

### 1.5 Spacing

4pt grid: 2, 4, 6, 8, 10, 12, 16, 20, 24, 28, 32. Page gutter 24. Toolbar padding 14 / 24, capsule gap 10.
Grid gap 20, main column gap 22, rail 320 wide, layout gap 24. Max width stays 1680.

### 1.6 Type (system stack only)

Text: `-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro", "Segoe UI Variable Text", "Segoe UI Variable", "Segoe UI", system-ui, sans-serif`.
Display (sizes 15.5px and up): same stack with `"SF Pro Display"` and `"Segoe UI Variable Display"` first.
Drop `Inter` from the stack.

| Style | Size / line | Weight | Tracking | Used for |
|---|---|---|---|---|
| Large title | 34 / 37 | 700 | -0.028em | page title ("Latest repacks", month name, "Results for ...") |
| Title | 28 / 32 | 700 | -0.022em | sheet title |
| Headline | 17 / 20 | 650 | -0.012em | section titles (Upcoming, Popular this week), brand |
| Card title | 15.5 / 20 | 650 | -0.012em | card and list titles (2-line clamp) |
| Body | 14 / 20 (sheet text 1.62) | 400 | 0 | descriptions, menu rows, suggestion titles |
| Control | 14 | 550 | 0 | buttons, pop-up buttons |
| Subhead | 13.5 | 400-500 | 0 | meta line, rail names |
| Footnote | 12.5 / 16 | 400-600 | 0 | version, date, sizes "from ...", footer |
| Caption | 11.5 / 14 | 600-700 | +0.01em | badges, tile labels (minimum size) |

Sizes and ranks use `font-variant-numeric: tabular-nums`.

### 1.7 Elevation

| Level | Dark | Light |
|---|---|---|
| Card | `inset 0 1px 0 rgba(255,255,255,.04), 0 2px 10px rgba(0,0,0,.35)` | `0 1px 2px rgba(0,0,0,.05), 0 4px 16px rgba(30,20,60,.06)` |
| Glass | edge + `0 10px 36px rgba(0,0,0,.5)` | edge + `0 10px 32px rgba(30,20,60,.13)` |
| Sheet hero cover | `0 18px 44px rgba(0,0,0,.38)` | same |
| Card hover | lift shadow on a `::after` layer, animated by opacity only | same |

### 1.8 Motion

| Interaction | Duration | Easing | Property |
|---|---|---|---|
| Hover / press tint | 160ms | `cubic-bezier(.2,.8,.2,1)` | background, color |
| Press on glass capsule | 120ms | same | `transform: scale(.97)` |
| Card hover | 200ms lift, 400ms cover zoom | same | `translateY(-3px)`, cover `scale(1.03)` |
| Menu / suggestions open | 240ms (close 160ms) | `cubic-bezier(.32,.72,0,1)` | opacity, `scale(.96 to 1)` from the anchor |
| Sheet open | 420ms (close 260ms) | `cubic-bezier(.32,.72,0,1)` | opacity, `translateY(24px) scale(.98)` to none; scrim opacity 240ms |
| Switch | 200ms | same | knob transform |

`prefers-reduced-motion: reduce`: no transforms, no zoom, no shimmer; opacity fades capped at 120ms.

## 2. Components (mapping to today's elements)

Legend: **Markup** = HTML structure in JS changes; **CSS** = CSS only.

| Element (today) | Direction A | Change |
|---|---|---|
| Header `.fg-r-top` (full-width blurred bar) | Floating toolbar: no bar background. Brand (plain text on the scroll-edge fade), then separate glass capsules: search, Saved, Layout segmented, Appearance segmented, Original. The bar stays sticky. | Markup: wrap control groups in `.fg-r-cap` capsules, drop the bar background; CSS for the rest |
| Brand / logo | 34px pink tile, 17px title; title hides under 1100px (as today) | CSS |
| Search field + `/` hint | 46px glass capsule, max 540px; clear button when filled; focus ring 2px `--fg-accent-text` with a 2px bg halo | CSS |
| Search suggestions `.fg-r-sg` | Thick-glass popover, 680px wide, radius 26. "Repacks" caption, rows 62px with 38x50 cover thumbs, matched text in bold (`<mark>`), size on the right; highlighted row is a solid accent fill with white text; "Search all results for ..." footer row with a search icon. Searching / No matches states keep their text. | Markup: caption row + `<mark>` around the match (new pure helper in util.js, input escaped first); CSS |
| Saved toggle | Glass capsule, filled bookmark icon when on, count in an accent capsule | CSS |
| Grid / list segmented | Glass capsule, icon segments 42x38, selected segment = light thumb (no accent tint on the toolbar, per HIG) | CSS |
| Appearance segmented | Same as layout | CSS |
| Original button | Glass capsule with external icon | CSS |
| Filter row `.fg-r-filters` | Becomes a title row: Large title + meta line on the left, pop-up buttons (Month, Genre, Sort) as solid fill capsules on the right. A pop-up button turns into thick glass while its menu is open (the HIG exception for transient controls in the content layer). | Markup: new `<h1 class="fg-r-h1">` (text from render: "Latest repacks", month label, or "Results for ...") and meta moved under it; CSS for buttons |
| Dropdown lists `.fg-r-dd-list` | Thick-glass menus, radius 22, 38px rows, check icon on the selected row, highlighted row solid accent with white text | Markup: check icon span in each option (dropdown.js); CSS |
| Meta text (`aria-live`) | Footnote under the title | Markup (moved), same element and id |
| Upcoming digest | Solid card, radius 26, two numbered columns, Copy list and Hide as small capsules; footnote keeps the "plain text, no links" wording (R11) | CSS |
| Grid cards | Poster cards: 3:4 cover (was 16:10) inside 8px padding, badges top-left on the cover (New, save %), faux-glass save button top-right. Body: title (the button that opens details), version line, repack size in green + "from" original, 2 genre chips, footer with date, Copy magnet and Open post icon buttons. The description paragraph moves to the sheet only. 4 columns at 1280. | Markup: `cardHtml` rewrite (cover wrapper, version out of the badges, title becomes a `<button>`, icon buttons with `aria-label` + `title`, "Copied" text state); CSS |
| List view | One solid list box; rows: 52x70 thumb, title + New badge + version and date, up to 3 chips (single line), sizes right-aligned, save badge, save / copy / open icon buttons | Markup: new `rowHtml` (today the list reuses the card markup) |
| Popular rail | Glass sidebar (no blur on wide layouts, see 1.3), radius 30, rank numerals 17px (1-3 in accent text), 42x56 covers, 2-line names; Hide capsule | CSS |
| Newer / Older pager | Centered glass capsule: Newer, "Page n" (and month), Older; disabled side dims with `aria-disabled` | CSS |
| Footer | Unchanged text, secondary color, accent links | CSS |
| Mini toggle bar `#fg-r-mini` | Glass capsule bottom-left: a real switch (`role="switch" aria-checked`), "Reimagined" label, count text ("8 repacks on page" / "Original site") | Markup: button becomes a switch with label; CSS |
| Details sheet | Thick-glass sheet, 1060 max width, radius 36, scrim without blur. Hero: blurred cover background extension, 196px 3:4 cover, kicker, title, five spec tiles (Repack, Original, You save, Studio, Languages), all genre chips, actions: Copy magnet (first magnet, filled), Save toggle, Open post. Body: About (description) and Screenshots on the left; Magnets (rows with Copy and Open), Torrent pages, and "Open full original post" on the right. Glass circular Close top-right. | Markup: `modalBodyHtml`, `loadingSheetHtml`, `errorSheetHtml` restructured; new Save action wired to `state.favs`; CSS |
| Sheet skeleton | Same layout as the loaded sheet, shimmer blocks in hero tiles and rows | Markup + CSS |
| Popup (`popup.html`) | 320px, ambient wash background, translucent group card (no blur needed: the backdrop is a gradient), Overlay switch row with status, Layout and Appearance segmented (text), filled "Open FitGirl" capsule, `/` tip | popup.html CSS rewrite, markup nearly unchanged; popup.js only adds `aria-pressed` and the stored-theme `data-theme` (v0.8.0) |
| Empty state ("No repacks match") | Centered text + filled "Clear filters" capsule | CSS |

Responsive: under 1024px the rail drops below the grid as a static horizontal snap row (as today),
still without blur. Under 760px: brand + controls on the first row, search on the second, cards 2
columns (poster), sheet goes full width with radius 28 and stacks its columns.

## 3. Accessibility

- Focus: `outline: 2px solid var(--fg-accent-text); outline-offset: 2px` on every control (3px on
  capsules); on glass add a 2px `--fg-bg` halo so the ring reads over any backdrop. Ring contrast 7.54
  (dark) / 5.26 (light).
- Targets: toolbar controls 38px inside 46px capsules; card icon buttons 34px; menu rows 38px. All meet
  WCAG 2.2 target size (24px); the toolbar is close to the HIG 44pt.
- Keyboard: unchanged flows (`/`, Enter, Esc, arrows in listboxes and suggestions). Card Tab order:
  title (opens details) > save > copy magnet > open post. Fix the open DESIGN.md item in the same pass:
  trap focus inside the sheet and return it to the opener on close.
- Semantics: toolbar groups keep `role="group"` + `aria-label` and `aria-pressed`; mini bar switch uses
  `role="switch"`; menu check icons are `aria-hidden` (state stays in `aria-selected`); suggestions keep
  `aria-activedescendant`; `<mark>` inside an option is fine for screen readers.
- Color is never the only signal: save % and New are text badges, the selected menu row has a check,
  rank numbers are text.
- `prefers-reduced-transparency: reduce`: every glass surface becomes opaque (dark `#1c1c20`, thick
  `#232328`; light `#f9f9fb`, thick `#ffffff`) with a 1px `--fg-sep` border; no backdrop-filter, no
  ambient wash, no hero background extension.
- `prefers-contrast: more`: glass opaque as above, borders `rgba(label, .4)`, `--fg-label-2` and
  `--fg-label-2g` set to `--fg-label`, separators at .3 alpha.
- `prefers-reduced-motion: reduce`: see 1.8.

## 4. Performance

- No `backdrop-filter` inside the grid or list. Today every card has two (the badge and the save button:
  20 to 60 blurred layers for 10 to 30 cards). Direction A has zero per card (faux glass), so it is
  cheaper than v0.7 while scrolling.
- Real blur is allowed only on: the toolbar capsules (about 47k px in total, smaller than today's
  full-width 1280x62 bar), the mini bar (about 12k px), and one transient overlay at a time (an open menu,
  the suggestions popover or the sheet). Maximum three blurred regions at once.
- Rail and pager use the thick glass color without blur on wide layouts (their backdrop is the fixed
  ambient wash; blur would not change a smooth gradient).
- Sheet scrim drops today's full-viewport `blur(4px)`. The sheet's own blur is static while open
  (the page does not scroll under a modal; the sheet scrolls its own content).
- Hero background extension is a CSS `filter` on one element, rendered once per open.
- Animate only `transform` and `opacity`; hover shadow lives on a pseudo-element faded by opacity.
- Ambient wash on a `position:fixed` pseudo-element, never `background-attachment: fixed`.

## 5. Implementation size (rough)

| File | Change | Size |
|---|---|---|
| `reimagined.css` | Full rewrite: tokens + materials + motion, toolbar, title row, menus, suggestions, layout, digest, poster cards, list rows, rail, pager, footer, mini bar, sheet, responsive, a11y queries; preload guard colors | about 700 lines (today 573) |
| `js/shell.js` | Toolbar capsules, title row (`h1` + meta), mini bar switch | about 50 lines |
| `js/render.js` | `cardHtml` rewrite, new `rowHtml` for list view, page title text in `render()` | about 90 lines |
| `js/sheet.js` | Sheet markup (3 templates), Save action, focus trap + restore | about 90 lines |
| `js/dropdown.js` | Check icon in options | about 5 lines |
| `js/suggest.js` + `js/util.js` | Caption row, `<mark>` highlight helper (pure, escaped) | about 25 lines |
| `js/config.js` | Icons `check`, `chevD` | 2 lines |
| `popup.html` | CSS rewrite, small markup tweaks | about 80 lines |
| Docs | DESIGN.md rewrite, CHANGELOG 0.8.0, manifest bump | |

No storage keys change. About 3 coding briefs: (1) tokens + shell + toolbar + title row + menus +
suggestions, (2) cards + list + rail + pager + digest + mini bar, (3) sheet + popup + docs. RULES R2
("one change touches one file") cannot hold for a redesign; say so in the PR.

## 6. Risks and open points (resolved in v0.8.0)

- **Poster (3:4) covers: accepted.** Most FitGirl covers are portrait box art; the few wide banners are
  cropped by `object-fit: cover` (the sheet shows the same cover at 3:4 too).
- **Description is sheet-only: accepted.** Cards dropped the 3-line description; it stays in the details
  sheet's About section.
- **Upcoming digest: resolved.** It shows 10 titles (`FG_LIMITS.upcomingShown`) with a "Show all (N)" /
  "Show fewer" disclosure; "Copy list" still copies every title.
- **Sheet Save and focus: done.** The sheet has a Save toggle on `state.favs`, traps Tab and Shift+Tab,
  locks the page behind it (inert, no scroll, no layout shift) and returns focus to the opener on close.
  Escape in the tag box clears the text first.
- **Mini bar overlap: done.** It collapses to its switch while the reader scrolls down and expands on
  scroll up, hover or focus; it is hidden while the sheet is open.
- Glass looks flat on Windows without a rich backdrop; the ambient wash carries the effect there
  (accepted, no further work).
- `corner-shape: squircle` is Chromium-only; fallback is plain `border-radius` (accepted).
- Still open: the sheet has no close animation (spec 1.8 lists 260ms); it hides at once so focus can
  return immediately.

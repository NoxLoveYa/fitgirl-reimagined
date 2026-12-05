# DESIGN.md — visual system (v0.8, Liquid Glass)

Applies to the **FitGirl Reimagined** overlay (`reimagined.css`, `js/shell.js`, `js/render.js`,
`js/sheet.js`, `popup.html`). Spec and approved mockup: `docs/redesign/liquid-glass-spec.md`,
`docs/redesign/liquid-glass-mockup.html` (the numbers below are the spec's, kept in step with it).

## Principles

- **Glass is the control layer, content stays solid.** Following the HIG rule "Liquid Glass forms a
  distinct functional layer for controls and navigation", the toolbar, popular rail, menus,
  suggestions, status pill, mini bar and details sheet are glass. Cards, the Upcoming digest and list
  rows are solid. A faint pink and indigo ambient wash behind everything gives the glass something to
  refract.
- **Capsules and concentric corners.** Controls are capsules; large surfaces are rounded rectangles
  whose inner radius is the outer radius minus the padding. `corner-shape: squircle` is added inside
  `@supports` (Chromium); other engines keep plain rounding.
- **Findable controls.** The toolbar holds identity, search and global toggles (Saved, layout,
  appearance, Original). The title row under it holds what narrows the list (Month, Genre, Sort, Hide)
  next to the page title and the result count. Hide is a multi-select (checkbox before each option); a
  hidden game revealed by "Show" is dimmed with a "Hidden" badge; own tags use a tinted chip, inferred
  ones a dashed outline, official ones a solid fill. Each kind also carries text, never colour alone.
- **Browsable.** Infinite scroll follows the site's next link; a month heading marks each month change;
  a status capsule (`.fg-r-more`, `aria-live="polite"`) says Loading…, the end, or offers Retry / Load
  more. Off-screen cards and rows use `content-visibility: auto`.
- **Honest affordances (R11).** The Upcoming digest is plain text with no click affordance; every
  button does what its label says; no emoji (R12).

## Tokens (`#fg-r-root`, `[data-theme="light"]` overrides, R13)

Dark is the default. Names keep the `--fg-*` scheme.

| Token | Dark | Light | Use |
|---|---|---|---|
| `--fg-bg` | `#0b0b0e` | `#f2f2f7` | page base, pre-paint guard colour |
| `--fg-card` | `#16161a` | `#ffffff` | cards, digest, list box |
| `--fg-fill` / `--fg-fill-2` | `rgba(255,255,255,.08)` / `.16` | `rgba(118,118,128,.12)` / `.24` | chips, icon buttons, pop-up buttons, switch track |
| `--fg-fill-g` | `rgba(255,255,255,.07)` | `rgba(118,118,128,.10)` | tiles and rows inside glass |
| `--fg-thumb` | `rgba(255,255,255,.2)` | `#ffffff` | selected segment |
| `--fg-label` | `#f5f5f7` | `#1d1d1f` | primary text, toolbar icons and labels |
| `--fg-label-2` | `#aeaeb2` | `#515154` | secondary text on solid surfaces |
| `--fg-label-3` | `#8e8e93` | `#6c6c70` | decorative indices only |
| `--fg-label-2g` | `#aeaeb2` | `#3c3c43` | secondary text on glass |
| `--fg-sep` / `--fg-sep-g` | `rgba(255,255,255,.09)` / `.12` | `rgba(60,60,67,.13)` / `.14` | hairlines on solid / on glass |
| `--fg-accent` | `#d6246e` | `#d1196a` | fills: filled buttons, New badge, Saved count, switch on, highlight |
| `--fg-accent-text` | `#ff6fa3` | `#c2185b` | links, accent labels, focus ring, ranks 1–3 |
| `--fg-green` | `#30d158` | `#1e7e34` | repack size figures |
| `--fg-green-fill` / `--fg-on-green` | `#30d158` / `#052e16` | `#1e7e34` / `#ffffff` | save % badge, "Copied" state |
| `--fg-amb-1` / `--fg-amb-2` | `rgba(214,36,110,.24)` / `rgba(99,102,241,.16)` | `.14` / `.10` | ambient wash |
| `--fg-scrim` | `rgba(0,0,0,.5)` | `rgba(20,10,30,.28)` | sheet backdrop (no blur) |

Logo tile: `linear-gradient(145deg, #d6246e, #a3124c)` with white "FG". `#fg-r-mini` sits outside
`#fg-r-root`, so it carries its own copies of the glass tokens (`--m-*`), light via `body.fg-r-light`.

### Measured contrast (WCAG 2.x relative luminance)

| Pair | Dark | Light | Bar |
|---|---|---|---|
| White on accent fill | 4.84 | 5.17 | 4.5 |
| Accent text on page bg / card | 7.54 / 6.92 | 5.26 / 5.87 | 4.5 |
| Primary text on bg / card | 18.05 / 16.57 | 15.08 / 16.83 | 4.5 |
| Secondary text on card / bg | 8.16 / 8.89 | 7.91 / 7.09 | 4.5 |
| Green figure on card | 8.92 | 5.14 | 4.5 |
| Save badge text | 7.37 | 5.14 | 4.5 |
| Focus ring vs bg | 7.54 | 5.26 | 3.0 |
| Toolbar glass (worst backdrop), `label` | 5.78 (7.5+ with the scroll-edge fade) | 8.48 | 4.5 |
| Thick glass (.90), `label-2g` / accent text | 5.71 / 4.85 | 8.77 / 4.71 | 4.5 |

Rules that follow: on the regular (toolbar) glass every icon and label uses `--fg-label`
(`--fg-label-2g` only for the placeholder and the `/` hint), and the scroll-edge fade is mandatory.
Accent on glass is a solid fill with white text, or accent text on the thick (.90) variant.

## Materials and the blur budget

| Material | Dark | Light | Filter | Where |
|---|---|---|---|---|
| Regular glass | `rgba(28,28,32,.70)` | `rgba(250,250,252,.72)` | `blur(24px) saturate(180%)` | toolbar capsules, mini bar |
| Thick glass | `rgba(28,28,32,.90)` | `rgba(255,255,255,.90)` | `blur(40px) saturate(180%)` | open menu, suggestions, details sheet |
| Glass, no blur | thick colour | thick colour | none | popular rail, status pill, open pop-up button, sheet Close |
| Faux glass | `rgba(0,0,0,.5)` | same | none | save button and badges on covers |
| Glass edge | `inset 0 1px 0 rgba(255,255,255,.16), inset 0 0 0 1px rgba(255,255,255,.07)` | `inset 0 1px 0 rgba(255,255,255,.95), inset 0 0 0 1px rgba(0,0,0,.05)` | | all glass |
| Scroll-edge fade | `linear-gradient(var(--fg-bg) 35%, transparent)` at `.9`, to 26px below the toolbar | same | none | behind the toolbar |
| Ambient wash | three radial gradients | lower alpha | none | `#fg-r-root::before`, `position: fixed` |
| Hero background | blurred cover, `blur(48px) saturate(1.3)`, opacity .55, masked | same | one static filter | details sheet hero |

**Budget.** Real `backdrop-filter` only on the toolbar capsules, the mini bar and one transient overlay
at a time (an open menu, the suggestions or the sheet): at most three blurred regions at once. None in
the grid, list, rail or digest. The sheet's scrim does not blur the page (it is a pseudo-element, so
fading it never dims the sheet either). The hero background is a single `filter` element drawn once
per open.

## Type, space, shape

System font stack only (no `Inter`): text `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI
Variable Text", "Segoe UI", system-ui`; display (15.5px and up) puts the Display faces first.

| Style | Size / line | Weight | Used for |
|---|---|---|---|
| Large title | 34 / 37 | 700, −0.028em | page title (`h1`) |
| Title | 28 / 32 | 700, −0.022em | sheet title |
| Headline | 17 / 20 | 650 | section titles, brand |
| Card title | 15.5 / 20 | 650 | card and row titles (2-line clamp) |
| Body | 14 / 20 (sheet text 1.62) | 400 | descriptions, menu rows |
| Control | 14 | 550 | buttons, pop-up buttons |
| Subhead / Footnote | 13.5 / 12.5 | 400–600 | meta line, version, dates, sizes |
| Caption | 11.5 / 14 | 600–700 | badges, tile labels (smallest size) |

Sizes and ranks use `tabular-nums`. Spacing is a 4pt grid (2 … 32); page gutter 24; grid gap 20; rail
320px wide; max width 1680.

Radii: capsules `999px` (46px toolbar capsules, 38px pop-up buttons); card 26 / cover 18 (8px padding);
menu 22, suggestions 26 (rows 16–20); rail 30; sheet 36 / tiles and rows 16–20 / hero cover 22; list
box 26 / rows 20 / thumbs 12; logo 11.

Elevation: card `inset 0 1px 0 rgba(255,255,255,.04), 0 2px 10px rgba(0,0,0,.35)` (light
`0 1px 2px rgba(0,0,0,.05), 0 4px 16px rgba(30,20,60,.06)`); glass edge + `0 10px 36px rgba(0,0,0,.5)`
(light `0 10px 32px rgba(30,20,60,.13)`); sheet cover `0 18px 44px rgba(0,0,0,.38)`; card hover lift on a
`::after` layer faded by opacity.

## Components

- **Toolbar** (sticky): brand on the scroll-edge fade, then 46px glass capsules (38px controls):
  search (max 540, `/` hint, clear button, 2px accent ring with a bg halo), Saved (filled bookmark and
  an accent count when on), Layout and Appearance segmented (selected segment is a light thumb), Original.
- **Title row**: `h1` (Latest repacks, the month name, or Results for “q”) with the `aria-live` meta line
  under it; Month, Genre, Sort and Hide are solid-fill pop-up capsules that turn thick glass while open.
- **Menus**: thick glass, radius 22, 38px rows, check icon (`aria-hidden`) on the selected row, solid accent
  highlight with white text, checkbox slots in the Hide multi-select.
- **Search suggestions**: thick-glass popover, 680px, "Repacks" caption, 62px rows with 38×50 covers,
  matched words in bold (`<mark>` from `highlightMatch`, escaped piece by piece), size on the right,
  "Search all results for …" footer row; status line (Searching… / No matches) outside the listbox.
- **Poster cards**: 3:4 cover in 8px padding, New and −N% badges top-left, faux-glass save button
  top-right; body: title button (opens the details), version, repack size in green with "from" the
  original, up to two chips (NSFW first, then official, inferred, your own), footer with the date and
  Copy magnet / Open post icon buttons. Tab order: title, save, copy, open. Hover lifts 3px.
- **List view**: one solid box; rows with a 52×70 thumb, title and badges, version and date, up to three
  single-line chips, sizes, save badge, save / copy / open buttons.
- **Popular rail**: glass without blur, radius 30, 17px rank numerals (1–3 in accent text), 42×56 covers.
  Under 1024px a static snap row below the grid.
- **Upcoming digest**: solid card, two numbered columns, first 10 titles then "Show all (N)" /
  "Show fewer" (`aria-expanded`); the footnote keeps "Plain text from the original post, no links to
  open".
- **Mini bar** (`#fg-r-mini`): bottom-left regular-glass capsule with a real switch (`role="switch"`,
  `aria-checked`, `aria-label="Reimagined"`, described by the count). While the reader scrolls down it
  collapses to the switch alone (label and count fade out, `is-collapsed`); scrolling up, hover or focus
  expands it. It is hidden while the sheet is open.
- **Details sheet**: thick glass, max width 1060, radius 36, scrim without blur, anchored near the top so
  the skeleton and the loaded post share a position.
  - *Hero*: blurred cover background, 196px 3:4 cover, kicker (category and date), title, five tiles
    (Repack, Original, You save, Studio, Languages; a tile without a value is left out), all genre chips,
    and actions: **Copy magnet** (first magnet, filled accent), **Save** (a pressed toggle on
    `state.favs`; the card, row and Saved count follow), **Open post**. Close is a glass circle, top right.
  - *Body*: About and Screenshots left; Magnets (rows with Copy and Open), Torrent pages and "Open full
    original post" right; a **Manage** group across the bottom with Hide / Unhide this game, "Hidden by
    genre: …" and the own-tag editor (chips with a 24px remove button, input with datalist, Add tag).
  - *Skeleton and error*: the same frame; the skeleton has shimmer blocks in the tiles, buttons and rows
    and a real "Open post" link; the error state has a message and an "Open post" button.
  - Every href and src goes through `safeUrl` (magnets allow `magnet:`), all text through `escapeHtml`.
- **Status under the grid**, **month headings**, **empty state** (centred text and a filled "Clear
  filters" capsule).
- **Popup** (`popup.html`): 320px, ambient wash, two translucent group cards without blur. Group one:
  Overlay switch row with status (`role="switch"`), Layout and Appearance as segmented text controls
  (`aria-pressed`). Group two: hidden-genre chips, add input, "Hidden games: N" and Unhide all. Then a
  filled "Open FitGirl" capsule and the `/` tip. It follows the system light or dark setting, or the
  stored `fg_theme` when Light or Dark is chosen (`data-theme` on `<html>`, set by `popup.js`).

## Motion

| Interaction | Duration | Easing | Property |
|---|---|---|---|
| Hover / press tint | 160ms | `cubic-bezier(.2,.8,.2,1)` | background, colour |
| Press on a capsule | 120ms | same | `scale(.97)` |
| Card hover | 200ms lift, 400ms cover zoom | same | `translateY(-3px)`, cover `scale(1.03)` |
| Menu / suggestions open | 240ms | `cubic-bezier(.32,.72,0,1)` | opacity, `scale(.96 → 1)` |
| Sheet open | 420ms (scrim fade 240ms) | same | opacity, `translateY(24px) scale(.98)` |
| Switch | 200ms | same | knob transform |
| Mini bar text | 160ms / 200ms | | opacity, `translateX(-8px)` (the width itself snaps) |

Only `transform` and `opacity` animate. The sheet has no close animation (it hides at once so focus can
return immediately). `prefers-reduced-motion: reduce`: no transforms, zoom, shimmer or spinner; fades are
capped at 120ms.

## Accessibility

- [x] Focus ring: `outline: 2px solid var(--fg-accent-text); outline-offset: 2px` on every control (a
      2px `--fg-bg` halo on glass). Contrast 7.54 / 5.26.
- [x] Targets: toolbar controls 38px inside 46px capsules; card icon buttons 34px; menu rows 38px; sheet
      buttons 42px; the tag-remove button 24px (WCAG 2.2 minimum).
- [x] Icon-only buttons have `aria-label` and `title`; toggles use `aria-pressed`; the mini switch and the
      popup switch use `role="switch"`; menu check icons are `aria-hidden` (state is in `aria-selected`).
- [x] Details sheet: `role="dialog"`, `aria-modal="true"`, `aria-labelledby` the title (all three states
      have `#fg-r-m-title`); the background is `inert` and cannot scroll (`html.fg-r-lock`, with
      `scrollbar-gutter: stable`, so nothing shifts); Tab and Shift+Tab wrap inside the sheet; focus
      moves to Close on open and returns to the opener on close (the card title, row, rail entry or
      search box; found again by `data-id` / `data-pop` when a redraw replaced it, else the first card);
      `Esc` closes, except that in the tag box it clears the text first; backdrop click closes.
- [x] Result count is `aria-live="polite"`; the skeleton is `aria-busy`, the error `role="alert"`.
- [x] `/` focuses search (not while the sheet is open or in a text field); dropdowns, suggestions and
      the Hide menu support arrows, Enter, Space and Esc.
- [x] Colour is never the only signal: save % and New are text badges, the selected menu row has a check,
      ranks are text, chip kinds carry hidden text, the Save toggle says Save or Saved.
- [x] `prefers-reduced-transparency`: every glass surface becomes opaque (dark `#1c1c20`, thick `#232328`;
      light `#f9f9fb`, thick `#ffffff`) with a 1px separator; no blur, no wash, no hero background.
- [x] `prefers-contrast: more`: opaque glass, borders at 40% of the label colour, secondary labels set to
      the primary colour, separators at .3 alpha.
- [x] `prefers-reduced-motion`: see Motion.

## Performance

- No `backdrop-filter` in the grid, list, rail or digest (cards use faux glass); at most three blurred
  regions at once; the sheet's blur is static while open (the page behind does not scroll).
- Hero background: one static CSS `filter` element per open; dropped under reduced transparency.
- Animate only `transform` and `opacity`; the card hover shadow is a pseudo-element faded by opacity.
- Ambient wash on a `position: fixed` pseudo-element, never `background-attachment: fixed`.
- Mini bar collapse: one passive scroll listener read once per frame (`requestAnimationFrame`), with a
  12px dead zone.
- Cards and rows use `content-visibility: auto` with a reserved size; one click listener per region.

## Living inside the site's stylesheet

The overlay shares a document with the site's theme, which styles bare tags (`button`, `a`, `input`,
`dt`…). Measured on the live search page (computed styles of every overlay element, site CSS on vs.
off, default / hover / focus): the theme's `button:hover, button:focus` paint `#41a62a` with white text,
`a:hover` is `#41a62a`, `a:focus` draws a dotted outline, `input:focus` a border, `dt` is bold, `button`
is upper case. The guard (`reimagined.css`, "Site-theme guard"):

- `text-transform: none` for everything inside `#fg-r-root` and `#fg-r-mini`; no overlay rule uses upper case.
- A button or link with its own background or colour restores it on `:hover`, `:focus` and `:active` in
  a `(0,2,0)` rule placed just before its own state rules (above the theme's `(0,1,1)`, below the overlay's
  own `:hover` / open / `.on` rules that follow). A new button or link needs the same pair of lines.
- Titles and categories are read as `textContent` by the parser, never `innerText` (which would store the
  theme's upper case in the data).
- Not touched: the site's own page (nothing here styles an element outside the overlay); `letter-spacing`
  (no theme rule sets it on a bare tag; headings keep their deliberate negative tracking).

## Responsive

- 1024px and under: the rail drops below the grid as a static horizontal snap row.
- 900px and under: the toolbar's Saved and Original show icons only (labels stay for assistive tech);
  list rows drop the chips column.
- Under 1100px the brand title hides.
- Under 760px: brand and controls on the first row, search on the second; two-column poster cards; the
  sheet is full width (8px inset), radius 28, with the cover above the title and the columns stacked;
  menus anchor to the whole pop-up row.
- Under 480px: tighter capsules so brand and controls stay on one row.

## Verify

1. Reload the unpacked extension, open `https://fitgirl-repacks.site/`.
2. Toggle layout and appearance; resize below 1024px and 760px; check the popup in both system themes
   and with Light or Dark chosen in its Appearance control.
3. Scroll the grid: new cards appear without a click; the mini bar shrinks to its switch while scrolling
   down and expands on scroll up, hover or focus; on a month archive a month heading appears when it
   runs into the next older month; open a post in this tab and press Back.
4. Open a card, a popular row and a suggestion: focus lands on Close, Tab and Shift+Tab stay inside, the
   page behind does not scroll or shift, `Esc` closes and focus returns to what opened it. Save, copy a
   magnet, add and remove a tag, hide the game, from the sheet; the grid behind follows.
5. Turn on the OS reduced-transparency, increased-contrast and reduced-motion settings and check the
   sheet, toolbar and mini bar.

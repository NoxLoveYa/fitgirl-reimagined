/* FitGirl Reimagined — pre-paint guard. Runs at document_start, before the
 * site renders (see manifest.json: its own content_scripts entry, after
 * config.js). Hides <body> and paints the overlay base color on <html> so the
 * first frame is never the original site; main.js lifts it once the overlay is
 * in the DOM. Only touches <html>'s class list.
 */

const fgBootHtml = document.documentElement;
fgBootHtml.classList.add("fg-r-booting");

// Match the forced theme; "system" is handled in CSS by prefers-color-scheme.
chrome.storage?.local.get(["fg_enabled", "fg_theme"], (res) => {
  const r = res || {};
  if (r.fg_enabled === false) {
    fgBootHtml.classList.remove("fg-r-booting");
  } else if (r.fg_theme === "light" || r.fg_theme === "dark") {
    fgBootHtml.classList.add(`fg-r-boot-${r.fg_theme}`);
  }
});

// A failed boot must never leave a blank page.
setTimeout(() => fgBootHtml.classList.remove("fg-r-booting"), FG_BOOT_FAILSAFE_MS);

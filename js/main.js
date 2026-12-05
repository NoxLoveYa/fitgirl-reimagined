/* FitGirl Reimagined — entry point. Loads last (see manifest.json).
 * Rule R1: files execute in manifest order and share one scope (classic
 * scripts, no modules — MV3 content scripts). Nothing runs at load except
 * preload.js's pre-paint guard and this boot sequence, so cross-file
 * references always resolve.
 */

if (window.__fgReimaginedBooted) {
  // Already injected (e.g. extension reloaded mid-session) — do not double-boot.
  revealPage();
} else {
  window.__fgReimaginedBooted = true;

  if (!location.hostname.includes(FG_HOST)) {
    // Manifest limits us to FG_HOST; this is a second lock on the door.
    revealPage();
  } else {
    loadState(() => {
      // Listeners first: a boot that throws must still leave "/", Escape and live sync working.
      window.addEventListener("keydown", (e) => {
        // "/" is also a character in a typed tag: only claim it outside text fields and the details sheet
        if (e.key === "/" && !document.activeElement?.matches("input, textarea") && state.enabled && !isModalOpen()) {
          e.preventDefault();
          searchInput?.focus();
        }
        if (e.key === "Escape") closeModal();
      });
      // apply popup changes live without a page reload
      chrome.storage?.onChanged.addListener((changes, area) => {
        if (area !== "local" || !root) return;
        let rerender = false;
        // hidden genres / hidden games / own tags changed: true only when they differ from state,
        // so this page's own save (it comes back through here) does not render twice
        const hideChanges = Object.fromEntries(Object.entries(changes).map(([k, c]) => [k, c.newValue]));
        if (applyHideKeys(hideChanges)) rerender = true;
        if (changes.fg_view?.newValue && changes.fg_view.newValue !== state.view) {
          state.view = changes.fg_view.newValue;
          syncViewSeg();
          rerender = true;
        }
        if (changes.fg_theme?.newValue && changes.fg_theme.newValue !== state.theme) {
          state.theme = changes.fg_theme.newValue;
          applyTheme();
        }
        if (typeof changes.fg_enabled?.newValue === "boolean" && changes.fg_enabled.newValue !== state.enabled) {
          state.enabled = changes.fg_enabled.newValue;
          applyVisibility();
          if (state.enabled) rerender = true;
        }
        if (rerender) render();
      });
      boot();
    });
  }
}

function boot() {
  try {
    collect();
    injectShell();
    render();
    applyVisibility();
    feedStart();
    enrichStart();
  } catch (e) {
    console.error("[FG-R] boot", e);
  } finally {
    revealPage();
  }
}

/** Lift the pre-paint guard (preload.js) — always, even if boot threw. */
function revealPage() {
  document.documentElement.classList.remove("fg-r-booting");
}

/* FitGirl Reimagined — custom dropdown (button + listbox).
 * A native <select>'s open list is OS-rendered and cannot be styled,
 * so genre/sort render their own. Full keyboard support included.
 * Two modes: single choice (picking closes the list) and multi choice (Hide: options toggle,
 * the list stays open; Space/Enter toggle, Esc closes).
 */

/** Per dropdown prefix: is this option value selected? Set by initDropdown, read on every sync. */
const fgDropdownOn = {};

/**
 * @param {string} prefix  Element id prefix, e.g. "fg-r-genre" (-btn/-list suffixes)
 * @param {{value:string,label:string}[]} options  Initial options (fillDropdown can replace them)
 * @param {(value: string) => boolean} isOn  Whether an option is selected (checked, in multi mode)
 * @param {(value: string) => void} onPick
 * @param {boolean} [multi]  Options toggle and the list stays open
 */
function initDropdown(prefix, options, isOn, onPick, multi = false) {
  const btn = root.querySelector("#" + prefix + "-btn");
  const list = root.querySelector("#" + prefix + "-list");
  const dd = root.querySelector("#" + prefix + "-dd");
  fgDropdownOn[prefix] = isOn;
  list.classList.toggle("is-multi", multi);
  if (multi) list.setAttribute("aria-multiselectable", "true");
  fillDropdown(prefix, options);
  const closeAll = () => {
    root.querySelectorAll(".fg-r-dd-list").forEach((l) => { l.hidden = true; });
    root.querySelectorAll(".fg-r-dd-btn").forEach((b) => b.setAttribute("aria-expanded", "false"));
  };
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const willOpen = list.hidden;
    closeAll();
    if (willOpen) {
      list.hidden = false;
      btn.setAttribute("aria-expanded", "true");
      (list.querySelector('[aria-selected="true"]') || list.querySelector('[role="option"]'))?.focus();
    }
  });
  btn.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" && list.hidden) { e.preventDefault(); btn.click(); }
  });
  list.addEventListener("click", (e) => {
    const opt = e.target.closest('[role="option"]');
    if (!opt) return;
    onPick(opt.dataset.value);
    if (multi) return;
    closeAll();
    btn.focus();
  });
  list.addEventListener("keydown", (e) => {
    const opts = [...list.querySelectorAll('[role="option"]')];
    const i = opts.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); (opts[i + 1] || opts[0]).focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); (opts[i - 1] || opts[opts.length - 1]).focus(); }
    else if (e.key === "Escape") { e.preventDefault(); closeAll(); btn.focus(); }
  });
  document.addEventListener("click", (e) => {
    // composedPath: a multi-mode pick may have re-rendered (detached) the clicked option
    if (!e.composedPath().includes(dd)) {
      list.hidden = true;
      btn.setAttribute("aria-expanded", "false");
    }
  });
}

/**
 * Bring a dropdown's list in line with state: rebuild the options when `options` differ from the
 * ones shown (keeping keyboard focus on the same value), then refresh which are selected.
 * Without `options` only the selection is refreshed.
 * @param {string} prefix
 * @param {{value:string,label:string}[]} [options]
 */
function fillDropdown(prefix, options) {
  const list = root.querySelector("#" + prefix + "-list");
  if (options) {
    const sig = options.map((o) => o.value + "\t" + o.label).join("\n");
    if (list.dataset.sig !== sig) {
      const focused = list.contains(document.activeElement) ? document.activeElement.dataset.value : null;
      list.innerHTML = options
        // the check slot is decoration: selection is announced through aria-selected
        .map((o) => `<button role="option" data-value="${escapeHtml(o.value)}" aria-selected="false"><span class="fg-r-ck" aria-hidden="true">${fgIcon("check")}</span><span class="fg-r-dd-lbl">${escapeHtml(o.label)}</span></button>`)
        .join("");
      list.dataset.sig = sig;
      if (focused != null) [...list.querySelectorAll('[role="option"]')].find((o) => o.dataset.value === focused)?.focus();
    }
  }
  list.querySelectorAll('[role="option"]').forEach((o) => {
    o.setAttribute("aria-selected", String(fgDropdownOn[prefix](o.dataset.value)));
  });
}

/** Options of the Hide menu: the pinned genres first, then every known genre, alphabetical. */
function hideOptions() {
  const pinned = new Set(FG_PINNED_HIDE.map(genreKey));
  return [...FG_PINNED_HIDE, ...knownGenreList().filter((g) => !pinned.has(genreKey(g)))]
    .map((g) => ({ value: g, label: g }));
}

/** Refresh every dropdown's label, options and selection from state. Called on every render. */
function syncDropdowns() {
  fillDropdown("fg-r-genre", [{ value: "all", label: "All genres" }, ...pageGenres().map((g) => ({ value: g, label: g }))]);
  fillDropdown("fg-r-hide", hideOptions());
  fillDropdown("fg-r-month");
  fillDropdown("fg-r-sort");
  const gb = root.querySelector("#fg-r-genre-btn span");
  if (gb) gb.textContent = state.genre === "all" ? "All genres" : state.genre;
  const hb = root.querySelector("#fg-r-hide-btn span");
  if (hb) hb.textContent = state.hiddenGenres.length ? `Hiding ${state.hiddenGenres.length}` : "Hide";
  const sb = root.querySelector("#fg-r-sort-btn span");
  if (sb) sb.textContent = sortLabel(state.sort);
  const mb = root.querySelector("#fg-r-month-btn span");
  if (mb) mb.textContent = state.siteQuery ? "All months" : state.archives.find((a) => a.key === state.month)?.label || "Latest posts";
}

/**
 * @param {string} v
 * @returns {string}
 */
function sortLabel(v) {
  return (FG_SORT_OPTS.find((o) => o.value === v) || FG_SORT_OPTS[0]).label;
}

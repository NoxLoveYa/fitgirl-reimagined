/* Toolbar popup. Loads js/config.js, util.js and parse.js first (see popup.html) for the storage
 * keys and the genre helpers shared with the overlay. */

document.getElementById("hide-input").maxLength = FG_LIMITS.userTagChars;

const POPUP_KEYS = ["fg_enabled", "fg_view", "fg_theme", FG_KEYS.hiddenGenres, FG_KEYS.hiddenPosts, FG_KEYS.knownGenres];

function sync(state) {
  const on = state.fg_enabled !== false;
  document.getElementById("status").textContent = on ? "Active on fitgirl-repacks.site" : "Showing the original site";
  document.getElementById("card").classList.toggle("on-state", on);
  document.getElementById("toggle").setAttribute("aria-checked", String(on));
  document.getElementById("grid")?.classList.toggle("on", (state.fg_view || "grid") === "grid");
  document.getElementById("list")?.classList.toggle("on", state.fg_view === "list");
  const theme = state.fg_theme || "system";
  document.querySelectorAll("[data-theme-opt]").forEach((b) =>
    b.classList.toggle("on", b.dataset.themeOpt === theme)
  );
  syncHidden(state);
}

/** Hidden genres as removable chips, the genre suggestions, and the hidden-games count. */
function syncHidden(state) {
  const hidden = uniqueGenres(state[FG_KEYS.hiddenGenres]);
  const chips = document.getElementById("hidden-chips");
  chips.replaceChildren(...hidden.map((g) => {
    const chip = document.createElement("span");
    chip.className = "chip";
    chip.append(g);
    const rm = document.createElement("button");
    rm.setAttribute("aria-label", `Stop hiding ${g}`);
    rm.title = "Stop hiding";
    rm.innerHTML = fgIcon("close");
    rm.addEventListener("click", () => setHiddenGenres(hidden.filter((x) => genreKey(x) !== genreKey(g))));
    chip.append(rm);
    return chip;
  }));
  const known = knownGenres(state);
  document.getElementById("hide-list").replaceChildren(...known.map((g) => {
    const o = document.createElement("option");
    o.value = g;
    return o;
  }));
  const n = (state[FG_KEYS.hiddenPosts] || []).length;
  document.getElementById("hidden-n").textContent = n;
  document.getElementById("unhide-all").disabled = n === 0;
}

/** Every genre the overlay knows, as in its Hide menu: pinned labels, parser labels, those seen on pages. */
function knownGenres(state) {
  return uniqueGenres(FG_PINNED_HIDE, FG_GENRE_KEYWORDS.map((k) => k.label), state[FG_KEYS.knownGenres], state[FG_KEYS.hiddenGenres]);
}

function setHiddenGenres(list) {
  chrome.storage.local.set({ [FG_KEYS.hiddenGenres]: list });
}

async function addHiddenGenre() {
  const input = document.getElementById("hide-input");
  const r = await chrome.storage.local.get(POPUP_KEYS);
  const name = canonGenre(input.value, knownGenres(r));
  if (!name) return;
  setHiddenGenres(uniqueGenres(r[FG_KEYS.hiddenGenres], [name]));
  input.value = "";
}

chrome.storage.local.get(POPUP_KEYS, sync);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  chrome.storage.local.get(POPUP_KEYS, sync);
});
document.getElementById("toggle").addEventListener("click", async () => {
  const r = await chrome.storage.local.get(["fg_enabled"]);
  await chrome.storage.local.set({ fg_enabled: r.fg_enabled === false ? true : false });
});
document.getElementById("grid").addEventListener("click", () => chrome.storage.local.set({ fg_view: "grid" }));
document.getElementById("list").addEventListener("click", () => chrome.storage.local.set({ fg_view: "list" }));
document.querySelectorAll("[data-theme-opt]").forEach((b) =>
  b.addEventListener("click", () => chrome.storage.local.set({ fg_theme: b.dataset.themeOpt }))
);
document.getElementById("hide-add").addEventListener("click", addHiddenGenre);
document.getElementById("hide-input").addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); addHiddenGenre(); }
});
document.getElementById("unhide-all").addEventListener("click", () => chrome.storage.local.set({ [FG_KEYS.hiddenPosts]: [] }));

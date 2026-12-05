/* FitGirl Reimagined — central configuration.
 * Rule R3: every magic value lives here, never inline in logic.
 * Changing a value here must never require touching another file. */

const FG_HOST = "fitgirl-repacks.site";
const FG_HOME_URL = "https://fitgirl-repacks.site/";

/** Pre-paint guard (preload.js) lifts itself after this long if boot never does. */
const FG_BOOT_FAILSAFE_MS = 4000;

/** Search suggestions (suggest.js): wait this long after the last keystroke before fetching. */
const FG_SUGGEST_DEBOUNCE_MS = 250;

function fgSearchUrl(query) {
  return `https://fitgirl-repacks.site/?s=${encodeURIComponent(query)}`;
}

/** WordPress REST posts endpoint (search suggestions and enrichment: full post HTML incl. cover). */
const FG_REST_POSTS_URL = "https://fitgirl-repacks.site/wp-json/wp/v2/posts";
/** REST fields a post needs to be built into a RepackItem (keeps the payload to what is parsed). */
const FG_REST_POST_FIELDS = "id,title,link,content,date,categories";
/** Category id of the "Updates Digest" posts, excluded from suggestions at the source. */
const FG_DIGEST_CATEGORY_ID = 46;
/** Class WordPress puts on an Updates Digest article; the REST path puts it on its detached article too. */
const FG_DIGEST_CLASS = "category-updates-digest";
/** Display format for a post's date, matching the site's "December 5, 2025". */
const FG_DATE_FORMAT = { year: "numeric", month: "long", day: "numeric" };
/** Month heading between months in the grid ("December 2026"); dates are read in UTC so the month never shifts. */
const FG_MONTH_FORMAT = { year: "numeric", month: "long", timeZone: "UTC" };
/** Compact date on cards and rows ("Dec 2"); the month heading and the full date tooltip give the year. */
const FG_SHORT_DATE_FORMAT = { month: "short", day: "numeric", timeZone: "UTC" };
/** How long a "Copied" button keeps its confirmation text before it shows its label again. */
const FG_COPIED_MS = 1200;
/** What Tab can reach inside the details sheet (its focus trap, sheet.js). */
const FG_FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';
/** Marks a grid card or list row: its data-id is the repack's id (render.js anchoring and click wiring). */
const FG_ITEM_SELECTOR = "[data-id]";
const FG_LOCALE = "en-US";

/**
 * Back-navigation snapshot of the pages loaded by infinite scroll (sessionStorage, session only,
 * not a chrome.storage key). ONE key for the whole site (it holds the listing's path), so it can
 * never pile up in the site's storage quota.
 * Bump `version` whenever the RepackItem shape (parse.js typedef) changes: older snapshots are
 * ignored, and scroll.js feedValidItem() must learn the new field.
 */
const FG_SNAPSHOT = {
  key: "fg_r_feed",
  version: 2,
  /** RepackItem fields by type, every one checked when a snapshot is restored (scroll.js feedValidItem). */
  fields: {
    text: ["id", "name", "titleRaw", "url", "cat", "date", "dateShort", "cover", "desc"],
    textOrNull: ["company", "languages", "origSizeStr", "repackSizeStr", "version"],
    textLists: ["genres", "inferredGenres", "screenshots", "covers"],
    linkLists: ["magnets", "torrents"],
    numberOrNull: ["origGB", "repackGB", "savedPct"],
    flags: ["partial"],
  },
};

/** URL schemes allowed in an href/src built from parsed or fetched content (util.js safeUrl). */
const FG_WEB_PROTOCOLS = ["http:", "https:"];
/** Same, where a magnet link is expected. */
const FG_MAGNET_PROTOCOLS = [...FG_WEB_PROTOCOLS, "magnet:"];

/** Body classes WordPress puts on listing pages (home, month/tag archives, search), not on a single post. */
const FG_LISTING_BODY_CLASSES = ["home", "blog", "archive", "search"];

/** @param {string} query @returns {string} REST URL for the best matches, digests excluded */
function fgSuggestUrl(query) {
  const p = new URLSearchParams({
    search: query,
    per_page: String(FG_LIMITS.suggestMax),
    orderby: "relevance",
    categories_exclude: String(FG_DIGEST_CATEGORY_ID),
    _fields: FG_REST_POST_FIELDS,
  });
  return `${FG_REST_POSTS_URL}?${p}`;
}

/**
 * @param {string[]} slugs  post slugs of listed posts that only came as excerpts
 * @returns {string} REST URL for their full content, one request for the whole batch
 */
function fgEnrichUrl(slugs) {
  const p = new URLSearchParams({
    slug: slugs.join(","),
    per_page: String(slugs.length),
    _fields: FG_REST_POST_FIELDS,
  });
  return `${FG_REST_POSTS_URL}?${p}`;
}

/** WordPress REST tags endpoint (popular rail: tag ids -> names). */
const FG_REST_TAGS_URL = "https://fitgirl-repacks.site/wp-json/wp/v2/tags";

/**
 * @param {string[]} slugs  post slugs (the rail's entries only have a URL)
 * @returns {string} REST URL for those posts' tag ids, one request for the whole batch
 */
function fgSlugTagsUrl(slugs) {
  const p = new URLSearchParams({
    slug: slugs.join(","),
    per_page: String(slugs.length),
    _fields: "link,tags",
  });
  return `${FG_REST_POSTS_URL}?${p}`;
}

/** @param {number[]} ids @returns {string} REST URL naming those tag ids */
function fgTagNamesUrl(ids) {
  const p = new URLSearchParams({
    include: ids.join(","),
    per_page: String(FG_LIMITS.tagIdsMax),
    _fields: "id,name",
  });
  return `${FG_REST_TAGS_URL}?${p}`;
}

/**
 * Storage keys added with the hide feature (v0.7.6). Older keys (fg_enabled, fg_favs,
 * fg_view, fg_theme) are unchanged. Shape and meaning: CHANGELOG 0.7.6.
 */
const FG_KEYS = {
  hiddenGenres: "fg_hidden_genres",
  hiddenPosts: "fg_hidden_posts",
  userTags: "fg_user_tags",
  knownGenres: "fg_known_genres",
  popTags: "fg_pop_tags",
};

/** Parse/render budgets. Keep small: pages hold ~10 articles, the rail ~24. */
const FG_LIMITS = {
  /** Genres remembered across pages for the Hide list and tag suggestions (oldest dropped first). */
  knownGenresMax: 500,
  /** Own tags per game, and characters per tag. */
  userTagsMax: 12,
  userTagChars: 30,
  /** Popular-rail tag cache: entry lifetime (7 days), entries kept, tag ids per name request (REST max 100). */
  popTagTtlMs: 7 * 24 * 60 * 60 * 1000,
  popTagCacheMax: 200,
  tagIdsMax: 100,
  /** Upcoming digest: a hidden game's slug must be this long (letters/digits) to hide lines that merely start with it. */
  hideSlugPrefixMin: 5,
  /** Description mentions of weak adult words (sex scenes, nudity...) needed together before NSFW is inferred. */
  nsfwWeakMin: 3,
  genresPerCard: 6,
  /** Genre chips shown on a grid card and on a list row (the rest are in the details sheet). */
  genresShownCard: 2,
  genresShownRow: 3,
  /** Popular rail: ranks up to this one are set in accent text. */
  popularTop: 3,
  /** Description snippet length (chars). */
  descChars: 420,
  /** Minimum paragraph length to qualify as a description. */
  descMinChars: 120,
  /** Genres inferred from the description text (official tags keep genresPerCard). */
  inferredGenresMax: 4,
  /** Description text scanned for genre keywords (chars): bounds the regex work per post. */
  genreTextChars: 6000,
  /** A list is skipped when the short heading right before it matches FG_RE.descSkipHeading (max heading chars). */
  descHeadingMax: 60,
  /** Chars before a genre keyword inspected for negation ("not a horror game"). */
  genreNegationChars: 40,
  popularMax: 24,
  /** Upcoming digest: titles shown before "Show all" (the parser keeps at most upcomingCap). */
  upcomingShown: 10,
  upcomingCap: 60,
  /** Mini bar: it shrinks to its switch on scrolling down past this many px, and a scroll step counts from this many px. */
  miniCollapseFrom: 120,
  miniScrollDelta: 12,
  /** Characters of a magnet's label shown in the details sheet. */
  magnetLabelChars: 80,
  magnetsMax: 6,
  torrentsMax: 6,
  screenshotsMax: 6,
  /** Search suggestions: fewest typed characters that trigger a lookup. */
  suggestMinChars: 3,
  /** Search suggestions: most result rows listed. */
  suggestMax: 8,
  /** Infinite scroll: pages fetched ahead of the reader and kept unshown in the buffer. */
  scrollAhead: 2,
  /** Infinite scroll: consecutive loaded pages with no visible card (narrow filter) before auto-loading stops. */
  scrollEmptyBurst: 5,
  /** Infinite scroll: most pages auto-loaded back to back without the reader scrolling in between. */
  scrollBurstMax: 8,
  /** Infinite scroll: how far below the viewport the sentinel fires, in % of the viewport height. */
  scrollMarginPct: 250,
  /** Infinite scroll: longest wait for an idle moment before a prefetch, and the delay where requestIdleCallback is missing. */
  scrollIdleTimeoutMs: 1500,
  scrollIdleFallbackMs: 200,
  /** Back-navigation snapshot: most loaded items kept (whole pages only). */
  snapshotItems: 300,
  /** Enrichment: most posts of one listing page that are completed by one REST request (a page lists ~10). */
  enrichBatch: 20,
  /** Cover: other images of the post kept as fallbacks when the first one fails to load. */
  coverAlternates: 2,
  /** Cover: an image whose width or height attribute is at most this many px is an icon, never the cover. */
  coverMinPx: 48,
  /** Cover: wait before the same URL is tried again once (the image host drops a connection now and then). */
  coverRetryMs: 600,
};

/** Sort options, shared by the toolbar dropdown and result labels. */
const FG_SORT_OPTS = [
  { value: "newest", label: "Newest" },
  { value: "name", label: "Name A–Z" },
  { value: "smallest", label: "Smallest repack" },
  { value: "saving", label: "Biggest saving %" },
];

/** Markers used to recognize sections of the source pages. */
const FG_RE = {
  popularHeading: /Most Popular Repacks/i,
  upcomingTitle: /UPCOMING REPACKS/i,
  upcomingBullet: /^[⇢→>]/,
  /**
   * Site posts that are not repacks, by title: the daily "Updates Digest for …", the "Updates List"
   * page, "… Updates posted" and "… Repack Updated" news. parseArticle drops them (grid, list,
   * infinite-scroll pages and suggestions all go through it). A post with no "Repack Size" is no game
   * either (parse.js isSizeless).
   */
  nonRepackTitle: /^Updates (?:Digest|List)\b|\bUpdates posted\s*$|\bRepack Updated\s*$/i,
  /** Same, by the article's own classes: the digest category, and any static page (type-page). */
  nonRepackClass: new RegExp(`\\b(?:${FG_DIGEST_CLASS}|type-page)\\b`),
  /** Torrent site by HOSTNAME (a.hostname), so a path or query that merely mentions one does not match. */
  torrentHost: /(?:^|\.)(?:1337x|rutor|tapochek|cs\.rin)(?:\.|$)/i,
  /** Label of the "Genres/Tags:" line of a post. */
  genresLabel: /Genres\/Tags:/i,
  /** Month archive page path: /2026/09/ or /2026/09/page/3/ */
  archive: /^\/(\d{4})\/(\d{2})\/(?:page\/\d+\/?)?$/,
  /** Month link in the Monthly Archives widget. */
  archiveLink: /\/(\d{4})\/(\d{2})\/?$/,
  /** Year and month at the start of a post's ISO datetime. */
  isoMonth: /^(\d{4})-(\d{2})/,
  /** Cuts a tag list off before the next spec field (some posts omit line breaks). */
  nextSpecField: /Compan(?:y|ies):|Languages:|Original Size:|Repack Size:/,
  /**
   * Every spec label of a post ("Companies:" on about half of them, "Company:" on the rest). The
   * value of a label runs to the next label (search excerpts have no line breaks). Global: only for matchAll.
   */
  specLabel: /(Genres\/Tags|Compan(?:y|ies)|Languages|Original Size|Repack Size):/gi,
  /** A Languages value: slash-separated codes ("RUS/ENG/MULTI25"), cut before any sentence that follows it. */
  languagesValue: /^[A-Za-z]+\d*(?:\s*[/,]\s*[A-Za-z]+\d*)*/,
  /** The excerpt's tail ("… Continue reading <title> →"), stripped from the last spec value. */
  moreLink: /\s*(?:…|\.{3})?\s*Continue reading\b[\s\S]*$/i,
  /** Only links into the site's tag taxonomy are genre tags (an excerpt's "Continue reading" link is not). */
  tagPath: /\/tag\//,
  /**
   * The site's own tag taxonomy splits "Warhammer 40,000" at the comma into two tag links
   * ("Warhammer 40" + "000"). A tag that is exactly a 3-digit group, right after a tag
   * ending in a digit, is glued back on ("Warhammer 40,000").
   */
  tagDigitGroup: /^\d{3}$/,
  tagEndsDigit: /\d$/,
  /**
   * The size itself in a spec value, with its "from" prefix: "from 75.8 GB", "5.6/5.8 GB", "830 MB".
   * What follows it ("[Selective Download]", "…", the next sentence of an excerpt) is not part of it.
   */
  sizeToken: /(?:from\s+)?\d[\d.,]*\s*(?:[GM]B)?(?:\s*\/\s*\d[\d.,]*\s*(?:[GM]B)?)*/i,
  /** A size token that carries a unit (a bare number is not a size). */
  sizeUnit: /[GM]B/i,
  /** The "from" a selective-download size starts with: dropped where a size is captioned "of …" (util.js sizeCaption). */
  sizeFromPrefix: /^from\s+/i,
  /** Images that are never a cover, by class: WordPress smileys/emoji and avatars (a class only: a game may be called "Avatar"). */
  coverSkipClass: /(?:^|\s)(?:wp-smiley|emoji|avatar|gravatar)(?:\s|$)/i,
  /**
   * Same, by URL: smiley/emoji folders, gravatar, 1x1 tracking pixels, spacers, and torrent-stats.info
   * (the seeders/leechers counter badge posts carry after the cover: 570 of 680 posts sampled).
   */
  coverSkipSrc: /\/(?:smilies|emoji)\/|s\.w\.org\/|gravatar\.com|torrent-stats\.info|\b1x1\b|\/(?:spacer|pixel|blank)\.(?:gif|png)/i,
  /**
   * Image hosts verified to serve the same file over https (their http: URLs answer 301 to https
   * or are https already: i1..i8.imageban.ru, s01.riotpixels.net) and the site itself: an http:
   * image from one of them is upgraded before it is shown.
   */
  httpsHost: /(?:^|\.)(?:imageban\.ru|riotpixels\.net|fitgirl-repacks\.site)$/i,
  /** Title of the post's collapsible "Game Description" section. */
  descSpoiler: /Game Description/i,
  /** Headings whose list is not game description (DLC names, requirements…): kept out of genre inference. */
  descSkipHeading: /\b(?:DLCs?|bonus(?:es)?|included|soundtrack|requirements|changelog|credits|languages?)\b/i,
  /**
   * Words just before a genre keyword that flip its meaning ("not a horror game",
   * "unlike other roguelikes", "more than just a shooter"). Anchored to the end of the window.
   */
  genreNegation: /\b(?:not|no|never|without|isn['’]t|aren['’]t|doesn['’]t|don['’]t|unlike|instead of|rather than|far from|neither|nor|than|reminiscent of|inspired by|similar to|in the (?:style|vein) of|homage to|nod to)\s+(?:[\w'’-]+\s+){0,5}$/i,
  /** HTML entity in REST text ("Shoot &#039;em up", "Point &amp; Click"): numeric, hex or the five named ones. */
  entity: /&(?:#(\d+)|#x([\da-f]+)|(amp|lt|gt|quot|apos));/gi,
  /** Whitespace runs: splits a search query into words. */
  spaces: /\s+/,
  /** Characters with a meaning in a RegExp (util.js highlightMatch escapes them). */
  regexSpecials: /[.*+?^${}()|[\]\\]/g,
};

/** RepackItem fields the listing already gave right: completing a post from its full text (enrich.js) leaves them alone. */
const FG_LISTING_FIELDS = ["id", "name", "titleRaw", "url", "cat", "date", "dateShort", "isLatest"];

/** Spec label (first three letters, lower case) -> the field its value fills (parse.js specValues). */
const FG_SPEC_KEYS = { gen: "genres", com: "company", lan: "languages", ori: "orig", rep: "repack" };

/** Attributes an <img> may keep its address in: the plain one first, then the lazy-load plugins' (parse.js imgUrl). */
const FG_IMG_ATTRS = ["src", "data-src", "data-lazy-src", "data-original"];

/**
 * Genres inferred from description text (parse.js inferGenres). Order is the tie-break
 * between equally frequent matches. `min` = mentions needed (default 1) for broad words.
 * Regexes must not use the g flag and must be precise: a missed tag beats a wrong one.
 * Labels are Title Case and also the canonical spelling official tags are folded onto
 * ("Open world" -> "Open World").
 * @type {{label: string, re: RegExp, min?: number}[]}
 */
const FG_GENRE_KEYWORDS = [
  { label: "Roguelike", re: /\brogue[- ]?(?:like|lite)s?\b/i },
  { label: "Soulslike", re: /\bsouls?[- ]?(?:like|borne)s?\b/i },
  { label: "Metroidvania", re: /\bmetroidvanias?\b|\bmetroid[- ]?like\b/i },
  { label: "Open World", re: /(?<!\bsemi-)\bopen[- ]world\b/i },
  { label: "Sandbox", re: /\bsandbox\b/i },
  { label: "Survival", re: /\bsurvival[- ](?:game|crafting|sandbox|sim\w*|action|adventure|rpg|builder|shooter|genre)\b/i },
  { label: "Crafting", re: /\bcrafting (?:system|mechanics?|recipes?|materials?|resources?|stations?|table|bench|and|&)\b|\b(?:and|&) crafting\b|\bcraft (?:\w+ ){0,2}(?:weapons?|tools?|items?|gear|equipment|armou?r|potions?|ammo)\b/i },
  { label: "Horror", re: /\bhorror\b(?!\s+of\b)/i },
  { label: "Survival Horror", re: /\bsurvival[- ]horror\b/i },
  { label: "Co-op", re: /\bco-?op(?:erative)?\b/i },
  { label: "Multiplayer", re: /\bmulti-?player\b/i },
  { label: "PvP", re: /\bpvp(?:ve)?\b|\bplayer[- ](?:vs\.?|versus)[- ]player\b/i },
  { label: "Shooter", re: /(?<!-)\bshooters?\b|\bshoot[- ]?['’]?em[- ]?ups?\b|\bshmups?\b/i },
  { label: "Third-Person", re: /\bthird[- ]person\b/i },
  { label: "RPG", re: /(?<!\baction[- ])(?<!\btabletop )(?<!\bpen[- ]and[- ]paper )\b(?:rpgs?(?![- ]style)|role[- ]?playing(?: games?)?)\b/i },
  { label: "JRPG", re: /\bjrpgs?\b|\bjapanese (?:style )?role[- ]?playing\b/i },
  { label: "Action RPG", re: /\baction[- ](?:rpgs?|role[- ]?playing)\b/i },
  { label: "Turn-Based", re: /\bturn[- ]based\b/i },
  { label: "Tactics", re: /\btactical (?:combat|rpg|strategy|squad|battles?)\b|\btactics (?:game|rpg)\b|\bsquad[- ]based\b/i },
  { label: "Strategy", re: /\b(?:strategy (?:game|title|genre)s?|(?:real[- ]time|turn[- ]based|grand|space|economic|historical|military|map) strategy|strategy[- ]rpg|4x (?:strategy|game))\b/i },
  { label: "RTS", re: /\brts\b|\breal[- ]time strategy\b/i },
  { label: "City Builder", re: /\bcity[- ]?(?:builder|building|management|planning)\b|\bbuild (?:and manage )?(?:your|a|the) (?:own )?(?:city|metropolis)\b/i },
  { label: "Simulation", re: /(?<!\bwalking )\bsimulators?\b|\bsimulation (?:game|genre|title)s?\b|\b(?:city|life|farming|business|vehicle|driving|flight|economic|management|colony) simulation\b/i },
  { label: "Management", re: /\bmanagement (?:game|sim\w*)\b|\bmanage (?:your|a|the) (?:own )?(?:team|club|business|restaurant|hospital|shop|store|company|farm|park|zoo|staff|colony|factory|studio|crew|economy)\b|\btycoon\b/i },
  { label: "Racing", re: /\bracing (?:game|sim\w*|title|series|cars?|circuits?|tracks?|team|championship)\b|\b(?:arcade|kart|rally|street|drift|off-?road) racing\b|\bmotorsports?\b/i },
  { label: "Sports", re: /\b(?:football|soccer|basketball|baseball|hockey|tennis|golf|rugby|volleyball|handball|nba|nfl|nhl|fifa|olympics?)\b|\bsports? (?:game|sim\w*|title)\b/i },
  { label: "Fighting", re: /\bfighting (?:game|genre|title|system|mechanics)s?\b|\b(?:1v1|one[- ]on[- ]one) (?:fights?|fighting|duels?)\b/i },
  { label: "Platformer", re: /\bplatformers?\b|\bplatforming\b|\bplatform (?:game|adventure|action)s?\b/i },
  { label: "Puzzle", re: /\bpuzzles?\b/i, min: 2 },
  { label: "Stealth", re: /\bstealth[- ](?:game(?:play)?|action|based|mechanics|elements?|approach|style|combat|sections?|missions?|kills?|takedowns?)\b|\b(?:use|using|play|rely on) stealth\b|\bstealth (?:and|or|&) (?:combat|action|violence)\b|\bstealthy\b/i },
  { label: "Hack and Slash", re: /\bhack[- ]?(?:and|n|&)[- ]?slash(?:er)?\b|\bhack ?['’]n['’]? ?slash\b/i },
  { label: "Visual Novel", re: /\bvisual novels?\b/i },
  { label: "Point-and-Click", re: /\bpoint[- ](?:and|&|n['’]?)[- ]click\b/i },
  { label: "Adventure", re: /\b(?:adventure (?:games?|titles?|genre)|(?:action|text|graphic|puzzle|story[- ]driven|narrative|exploration)[- ]adventures?)\b/i },
  { label: "Story Rich", re: /\bstory[- ]rich\b|\bnarrative[- ](?:driven|adventure|game|focused)\b|\bbranching (?:story|narrative|dialogue)\b|\bchoices? (?:and|&) consequences\b/i },
  { label: "Pixel Art", re: /\bpixel[- ]?art\b|\bpixelated\b|\bpixel graphics\b|\b(?:8|16|32)[- ]?bit (?:graphics|art|style|aesthetic|visuals)\b/i },
  { label: "Anime", re: /\banime\b/i },
  { label: "Sci-Fi", re: /\bsci-?fi\b|\bscience[- ]fiction\b|\bfuturistic\b|\b(?:interstellar|intergalactic)\b|\bspace (?:opera|station|exploration|marines?|colony)\b/i },
  { label: "Fantasy", re: /(?<!\b(?:power|escapist|wish[- ]fulfillment) )\bfantasy\b/i },
  { label: "Post-Apocalyptic", re: /\bpost[- ]?apocalyp\w*|\bapocalypse\b|\bwasteland\b/i },
  { label: "Zombies", re: /\bzombies?\b/i },
  { label: "Cyberpunk", re: /\bcyber-?punk\b/i },
  { label: "Building", re: /\bbase[- ]building\b|\b(?:colony|settlement|factory|castle|fortress|kingdom|village)[- ](?:building|builder)\b|\bbuild (?:your|a|the|an) (?:own )?(?:base|settlement|colony|fortress|castle|factory|kingdom|village)\b|\bbuilding (?:game|system|mechanics)\b/i },
  { label: "Deck-Building", re: /\bdeck[- ]?(?:building|builder|construction)\b/i },
  { label: "Tower Defense", re: /\btower[- ]defen[cs]e\b/i },
  { label: "MMO", re: /\bmmo(?:rpg|rts|fps)?\b|\bmassively multiplayer\b/i },
  { label: "Rhythm", re: /\brhythm[- ](?:game|action|based|battle|combat|gameplay)\b/i },
  { label: "VR", re: /\bvr\b|\bvirtual reality\b/i },
];

/**
 * Adult-content detection (parse.js inferGenres adds the label as an inferred genre).
 * NSFW when ANY of: an official tag matches `tag` (the site's real tag is "Adult"; "Dating sim"
 * alone is not adult: Monster Prom, Eternights), the description matches `strong` once, or it
 * matches `weak` FG_LIMITS.nsfwWeakMin times. Mentions are negation-aware like genres
 * ("no nudity" does not count). Words that are ordinary prose ("lust for power", "naked ambition",
 * "seduce") are in neither list. Regexes must not use the g flag. The site's "Pink Paw Award"
 * category (id 45) is the repacker's favourites list, not adult content: never used here.
 */
const FG_NSFW = {
  label: "NSFW",
  tag: /^(?:adult|adults? only|hentai|erotic\w*|nudity|sexual content|porn\w*|nsfw|ecchi|18\+)$/i,
  strong: /\b(?:hentai|nsfw|eroge|ecchi|porno|pornographic|femdom|futanari)\b|\bh-scenes?\b|\badults?[- ]only\b|\bsexually explicit\b|\bexplicit (?:sex\w*|nudity|erotic\w*)\b|\badult (?:game|content|visual novel|story|simulation|parody)\b|\berotic (?:game|novel|story|visual novel|thriller|adventure|content|scenes?)\b|\bsex (?:simulator|game|sim\w*)\b/i,
  weak: /\bsex(?:ual)? (?:scenes?|content|themes?|acts?|situations?|encounters?)\b|\bnudity\b|\bnude\b|\berotic\w*|\badult (?:themes?|humou?r)\b|\bstrip(?:per|tease)s?\b|\bwaifus?\b|\bmilfs?\b|\bporn\w*|\bharem\b|\bfetish(?:es)?\b|\blewd\b|\buncensor\w+|\bbreasts?\b|(?<![\w-])18\+/i,
};

/** Genres offered first in the Hide menu (labels as the parser spells them). */
const FG_PINNED_HIDE = [FG_NSFW.label, "Anime"];

/** Inline stroke icons (24px grid, currentColor). Use via fgIcon(name). */
const FG_ICON_PATHS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  auto: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  chevD: '<path d="M6 9l6 6 6-6"/>',
};

/** @param {keyof typeof FG_ICON_PATHS} name @returns {string} */
function fgIcon(name) {
  return `<svg class="fg-r-ic" viewBox="0 0 24 24" aria-hidden="true">${FG_ICON_PATHS[name]}</svg>`;
}

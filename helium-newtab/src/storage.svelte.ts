import { BROWSER_IDS, type BrowserLogoSetting, type FaviconMode, type LogoStyle } from "./brand/brands";
import { readLs, writeLs } from "./db";
import { hostOf, INTERNAL_SCHEMES } from "./open";
import { changes, join, KEY, leftovers, merge, split } from "./sync";
import { fromZip } from "./updates";

/**
 * a link, or a folder of links: `items` set and `url` empty. `icon` overrides the automatic
 * icon of a link: `img:<uuid>` is a picture the user uploaded (customIcons.ts, kept on this
 * device only), `site:<url>` borrows another site's icon. `bookmarks` makes a folder show one of
 * the browser's bookmark folders (bookmarks.svelte.ts); its own `items` stay empty.
 */
export type Shortcut = { title: string; url: string; items?: Shortcut[]; icon?: string; bookmarks?: BookmarksRef };
/** a bookmark folder: its id where it was picked, and its name to find it on other devices */
export type BookmarksRef = { id: string; name: string };

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ICON_REF = /^(img:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|site:https?:\/\/\S+)$/;
/** a valid `icon` value, or undefined */
export function cleanIcon(icon: unknown): string | undefined {
    if (typeof icon !== "string" || !ICON_REF.test(icon)) return undefined;
    if (icon.startsWith("site:")) {
        const url = normalizeUrl(icon.slice(5));
        return url && /^https?:/.test(url) ? `site:${url}` : undefined;
    }
    return icon;
}

/** ids of the uploaded icons these links use, folders opened up */
export const iconIds = (list: Shortcut[]): string[] =>
    list.flatMap((s) => (s.items ? iconIds(s.items) : s.icon?.startsWith("img:") ? [s.icon.slice(4)] : []));

export const isFolder = (s: Shortcut) => Array.isArray(s.items);
/** how many links a list holds, folders opened up */
export const countLinks = (list: Shortcut[]): number =>
    list.reduce((n, s) => n + (s.items ? countLinks(s.items) : 1), 0);

export type Settings = {
    /** a file of locales/ ("pt_BR"), "" for the browser's language (i18n.ts) */
    language: string;
    background: "shimmer" | "stars" | "weather" | "image" | "random" | "none";
    /** blur of the picture wallpaper, in px */
    imageBlur: number;
    /** with several pictures: how often the next one comes up */
    wallpaperEvery: "tab" | "hour" | "day" | "never";
    /** veil over the picture that keeps text readable */
    wallpaperDim: boolean;
    /** page colors drawn from the picture on screen */
    pictureColors: boolean;
    /** and which one comes next */
    wallpaperOrder: "random" | "order";
    clock: boolean;
    hour12: boolean;
    seconds: boolean;
    browserTheme: boolean;
    /** seed for browser colors when no BrowserThemeColor policy is set (unmanaged browsers) */
    themeColor: string;
    /** a ready palette (themes.ts), "" for the default colors */
    theme: string;
    bangs: boolean;
    /** the search bar on the page; when off it shows up once you type */
    searchShown: boolean;
    /** take the focus from the address bar on a new tab (focus.ts) */
    focusSearch: boolean;
    /** open tabs, bookmarks and history under the search bar (optional permissions, places.ts) */
    places: boolean;
    /** the user's own bangs, before the catalog's */
    customBangs: CustomBang[];
    /** the logo above the search at all */
    logoShown: boolean;
    /** browser logo preset ("auto", a browser id, or "custom") */
    browserLogo: BrowserLogoSetting;
    /** built-in logo style: monochrome or full-color */
    logoStyle: LogoStyle;
    /** tab favicon mode: follow active logo or use custom image */
    faviconMode: FaviconMode;
    /** where searches go: the browser's own engine, one from engines.ts, or "custom" */
    engine: string;
    /** custom engine's search URL, with %s for the query */
    customEngine: string;
    /** suggestions from the engine while typing (asks the engine's server) */
    suggestions: boolean;
    /** once a day, ask GitHub whether a newer release is out */
    updateCheck: boolean;
    /** a result line under the search for math and unit conversions */
    answers: boolean;
    /** next to the mark: a line for the time of day, the "Helium" wordmark, or nothing */
    logo: "greeting" | "wordmark" | "clock" | "bigClock" | "mark";
    /** where the logo, search and shortcuts sit across the page */
    align: "left" | "center" | "right";
    /** and how high on it */
    valign: "top" | "center" | "bottom";
    /** focus mode: only the logo and the search bar */
    quiet: boolean;
    /** shortcuts and the top bar fade out after a few idle seconds */
    idleFade: boolean;
    /** looks against speed: "performance" drops the glass blur, transitions and the intro */
    effects: "performance" | "balanced" | "beauty";
    /** Effects were moved by hand: never switched to Speed on our own then */
    effectsChosen: boolean;
    /** Speed was switched on automatically (perf.ts) and the notice about it is still due */
    effectsAuto: boolean;
    /** entrance animation of the wallpaper on page load */
    intro: boolean;
    /** snow around New Year (season.ts) */
    snow: boolean;
    /** how fast every animation plays, 1 is as designed (motion.ts SPEEDS) */
    animSpeed: number;
    shortcuts: boolean;
    lockShortcuts: boolean;
    shortcutTitles: boolean;
    /** names wrap onto a second line instead of being cut to one */
    fullNames: boolean;
    /** 1–9 open the matching shortcut */
    shortcutKeys: boolean;
    /** paint all icons in one color */
    iconTint: boolean;
    /** "accent", "text" or a hex color */
    tintColor: string;
    iconStyle: "plain" | "contained";
    links: Shortcut[];
    /** folders are tabs above the shortcuts, each with a page of its own */
    folderTabs: boolean;
    topSites: boolean;
    /** tabs closed recently, from the sessions API (optional permission) */
    recentTabs: boolean;
    weather: boolean;
    city: string;
    fahrenheit: boolean;
};

export const defaults: Settings = {
    language: "",
    background: "shimmer",
    imageBlur: 0,
    wallpaperEvery: "tab",
    effects: "balanced",
    effectsChosen: false,
    effectsAuto: false,
    wallpaperDim: true,
    pictureColors: false,
    wallpaperOrder: "random",
    clock: true,
    hour12: false,
    seconds: false,
    browserTheme: false,
    themeColor: "",
    theme: "",
    bangs: true,
    customBangs: [],
    searchShown: true,
    focusSearch: false,
    places: false,
    logoShown: true,
    browserLogo: "auto",
    logoStyle: "mono",
    faviconMode: "match",
    engine: "browser",
    customEngine: "",
    suggestions: false,
    // on for a zip install, which nothing else updates (the store's manifest has an update_url)
    updateCheck: fromZip(),
    answers: true,
    logo: "greeting",
    align: "center",
    valign: "center",
    quiet: false,
    idleFade: false,
    intro: true,
    snow: true,
    animSpeed: 1,
    shortcuts: true,
    lockShortcuts: false,
    shortcutTitles: true,
    fullNames: false,
    shortcutKeys: true,
    iconTint: false,
    tintColor: "accent",
    iconStyle: "plain",
    folderTabs: false,
    links: [
        { title: "GitHub", url: "https://github.com/" },
        { title: "YouTube", url: "https://www.youtube.com/" },
        { title: "Helium", url: "https://helium.computer/" },
    ],
    topSites: false,
    recentTabs: false,
    weather: false,
    city: "",
    fahrenheit: false,
};

const hasChrome = typeof chrome !== "undefined" && !!chrome.storage?.sync;

const MIRROR = "settings-mirror";
/**
 * Set while the mirror holds changes that chrome.storage.sync doesn't: the settings as they were
 * there before those changes, so whoever saves them next (this tab or a later one) can merge.
 */
const UNSYNCED = "settings-unsynced";
/** since when a save waits for the rest of another device's */
const TORN = "settings-torn";
/** the notice about `sync.full` was dismissed (App.svelte) */
export const FULL_TOLD = "sync-full-told";

const MAX_DEPTH = 3;

function cleanLinks(list: Shortcut[], depth = 0): Shortcut[] {
    return list.flatMap((link): Shortcut[] => {
        const ref = link?.bookmarks;
        if (ref && typeof ref.id === "string" && typeof ref.name === "string")
            return [{ title: String(link.title ?? ""), url: "", items: [], bookmarks: { id: ref.id, name: ref.name } }];
        if (Array.isArray(link?.items) && depth < MAX_DEPTH)
            return [{ title: String(link.title ?? ""), url: "", items: cleanLinks(link.items, depth + 1) }];
        const url = typeof link?.url === "string" ? normalizeUrl(link.url) : null;
        const icon = cleanIcon(link?.icon);
        return url ? [{ title: String(link.title ?? ""), url, ...(icon && { icon }) }] : [];
    });
}

export type CustomBang = { trigger: string; service: string; url: string };
/** they sync with the settings, which have 100 KB in all */
export const MAX_BANGS = 30;

/** `!aw`, `AW` → `aw`; null when it can't be a trigger */
export const cleanTrigger = (s: string) => /^!*([^\s!]{1,20})$/.exec(s.trim())?.[1].toLowerCase() ?? null;

/** a search address with %s for the text */
export function isSearchUrl(s: string) {
    if (!s.includes("%s") || s.length > 300) return false;
    try {
        return /^https?:$/.test(new URL(s.replace("%s", "x")).protocol);
    } catch {
        return false;
    }
}

function cleanBangs(list: unknown): CustomBang[] {
    if (!Array.isArray(list)) return [];
    const byTrigger = new Map<string, CustomBang>();
    for (const b of list as Partial<CustomBang>[]) {
        const trigger = typeof b?.trigger === "string" ? cleanTrigger(b.trigger) : null;
        if (!trigger || typeof b.url !== "string" || !isSearchUrl(b.url)) continue;
        byTrigger.set(trigger, { trigger, service: String(b.service || trigger).slice(0, 40), url: b.url });
    }
    return [...byTrigger.values()].slice(0, MAX_BANGS);
}

const oneOf = <T>(val: T, list: readonly T[], fallback: T): T => (list.includes(val) ? val : fallback);

export function normalize(raw: Record<string, unknown> | null | undefined): Settings {
    const settings = { ...defaults, ...(raw ?? {}) } as Settings;
    // pre-1.1 had a plain shimmer on/off toggle
    if (raw && !raw.background && raw.shimmer === false) settings.background = "none";
    delete (settings as { shimmer?: boolean }).shimmer;
    // before greetings: a `logoText` toggle; existing setups keep what they had
    if (raw && !["greeting", "wordmark", "clock", "bigClock", "mark"].includes(raw.logo as string))
        settings.logo = Object.keys(raw).length ? (raw.logoText === false ? "mark" : "wordmark") : defaults.logo;
    delete (settings as { logoText?: boolean }).logoText;
    // before the logo choice there was only Helium's mark or a `chromeLogo` toggle: existing
    // setups keep the one they had, "auto" is for new ones
    if (raw && Object.keys(raw).length && typeof raw.browserLogo !== "string")
        settings.browserLogo = raw.chromeLogo === true ? "chrome" : "helium";
    delete (settings as { chromeLogo?: boolean }).chromeLogo;
    if (settings.browserLogo !== "auto" && settings.browserLogo !== "custom" && !BROWSER_IDS.includes(settings.browserLogo))
        settings.browserLogo = defaults.browserLogo;
    settings.logoStyle = oneOf(settings.logoStyle, ["mono", "color"], defaults.logoStyle);
    settings.faviconMode = oneOf(settings.faviconMode, ["match", "custom"], defaults.faviconMode);
    // a backup from a newer or older version may carry values this one doesn't know
    settings.effects = oneOf(settings.effects, ["performance", "balanced", "beauty"], defaults.effects);
    settings.wallpaperEvery = oneOf(settings.wallpaperEvery, ["tab", "hour", "day", "never"], defaults.wallpaperEvery);
    settings.animSpeed = oneOf(settings.animSpeed, [0.5, 0.75, 1, 1.5, 2], defaults.animSpeed);
    for (const key of ["fullNames", "focusSearch", "places", "folderTabs", "snow"] as const)
        if (typeof settings[key] !== "boolean") settings[key] = defaults[key];
    settings.valign = oneOf(settings.valign, ["top", "center", "bottom"], defaults.valign);
    if (typeof settings.language !== "string") settings.language = defaults.language;
    if (typeof settings.theme !== "string") settings.theme = defaults.theme;
    settings.customBangs = cleanBangs(settings.customBangs);
    // imported backups go through here too: only links that open as pages
    settings.links = Array.isArray(settings.links) ? cleanLinks(settings.links) : [...defaults.links];
    return settings;
}

let cachedMirrorRaw: string | null | undefined = undefined;
let cachedMirrorVal: Settings | null = null;
const parse = (json: string | null) => normalize(JSON.parse(json ?? "null"));
const canon = (settings: Settings) => JSON.stringify(normalize(settings as unknown as Record<string, unknown>));
// what sync holds now, in a fixed key order: opening a tab must not write anything
let stored = "";
// the mirror as this tab last read or wrote it; when it holds something else, another tab saved
let seen: string | null | undefined = undefined;

/**
 * Synchronous first guess from a localStorage mirror of the synced settings, so the first
 * frame already has the right logo, background and widgets instead of the defaults.
 */
export function loadCached(): Settings {
    try {
        const raw = localStorage.getItem(MIRROR);
        if (raw === cachedMirrorRaw && cachedMirrorVal) return structuredClone(cachedMirrorVal);
        const val = parse(raw);
        cachedMirrorRaw = raw;
        if (seen === undefined) seen = raw;
        cachedMirrorVal = val;
        return structuredClone(val);
    } catch {
        return structuredClone(defaults);
    }
}

/** what sync holds: "torn" while another device's save is still arriving */
async function readSync() {
    const items = await chrome.storage.sync.get(null);
    const raw = join(items);
    return { items, settings: raw === "torn" ? raw : normalize(raw) };
}

export async function load(): Promise<Settings> {
    const cached = loadCached();
    if (!hasChrome) return cached;
    const base = readLs(UNSYNCED);
    try {
        const { settings } = await readSync();
        if (settings !== "torn") {
            writeLs(TORN, null);
            stored = JSON.stringify(settings);
            // a save that never got there (the tab was closed, no room, offline) isn't lost
            return base === null ? settings : merge(parse(base), loadCached(), settings);
        }
    } catch {}
    stored = base ?? JSON.stringify(cached);
    return cached;
}

// the old runtime-downloaded bang cache is no longer used; dropped once, not on every tab
if (hasChrome && !readLs("bangs-dropped")) {
    chrome.storage.local
        .remove("bangs")
        .then(() => writeLs("bangs-dropped", "1"))
        .catch(() => {});
}

/** the settings don't fit in sync any more: they are kept on this device only */
export const sync = $state({ full: false });

// The page, once it is up (watchSettings): what it shows now, and how to change it.
let page: { now: () => Settings; apply: (changed: Partial<Settings>) => void } | null = null;
// a dialog or an open folder points at shortcuts by their place in the list: they can't move under
// it. (a picture wallpaper has a scrim of its own, without the role)
export const dialogOpen = () => !!document.querySelector('.scrim[role="presentation"]');

/** puts `next` on the page, only what differs */
function show(next: Settings) {
    const changed = changes($state.snapshot(page!.now()) as Settings, next);
    if (Object.keys(changed).length) page!.apply(changed);
}

// chrome.storage.sync allows ~120 writes a minute: typing a city must not spend them, and
// neither must a page that is reloaded over and over. Only real changes are written, and a
// burst of them as one write after it settles. The local mirror is cheap, so it is immediate.
let latest: { plain: Settings; json: string } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
// a state taken over from another tab, which saves it itself
let adopted = "";
// on its way to sync right now
let writing = "";

const later = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(flush, ms);
};

async function write({ plain, json }: { plain: Settings; json: string }, items: Record<string, unknown> | null) {
    writing = json;
    try {
        const next = split(plain as unknown as Record<string, unknown>, Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
        await chrome.storage.sync.set(next);
        stored = json;
        sync.full = false;
        writeLs(FULL_TOLD, null);
        // whatever was changed since is still to be saved
        writeLs(UNSYNCED, readLs(MIRROR) === json ? null : json);
        const old = items && leftovers(items, next);
        if (old?.length) await chrome.storage.sync.remove(old);
    } catch (e) {
        // offline, too many writes or no room: UNSYNCED stays, the next change or tab tries again
        sync.full = /QUOTA_BYTES|quota.*bytes/i.test(String((e as Error)?.message ?? e));
    } finally {
        writing = "";
    }
}

// a save from another device that never arrives whole must not block this one for good
const TORN_MAX = 3600_000;
function stuckTorn() {
    const since = Number(readLs(TORN));
    if (!since) writeLs(TORN, String(Date.now()));
    return !!since && Date.now() - since > TORN_MAX;
}

async function flush() {
    clearTimeout(timer);
    if (!latest) return;
    if (dialogOpen()) return later(500);
    let items: Record<string, unknown> | null = null;
    try {
        const read = await readSync();
        items = read.items;
        if (read.settings === "torn") {
            if (!stuckTorn()) return;
        } else {
            writeLs(TORN, null);
            takeRemote(read.settings);
        }
    } catch {}
    const pending = latest;
    latest = null;
    if (pending && pending.json !== stored) await write(pending, items);
}

// the page is going away: nothing can be awaited first. With a dialog open or another device's
// save half here, sync may hold changes not merged yet: UNSYNCED leaves it to the next tab
function flushNow() {
    clearTimeout(timer);
    const pending = latest;
    latest = null;
    if (pending && pending.json !== stored && readLs(TORN) === null && !dialogOpen()) void write(pending, null);
}

/** sync changed under this tab: another tab or another device saved */
function takeRemote(remote: Settings) {
    const json = JSON.stringify(remote);
    if (json === stored || json === writing) return;
    const mine = page ? ($state.snapshot(page.now()) as Settings) : latest?.plain;
    const base = parse(stored);
    stored = json;
    if (!mine) return;
    const next = merge(base, mine, remote);
    const merged = canon(next);
    if (readLs(UNSYNCED) !== null) writeLs(UNSYNCED, merged === json ? null : json);
    if (latest) latest = { plain: next, json: merged };
    if (page) show(next);
}

/** another tab of this browser wrote the mirror; `next` is this tab's settings with that merged in */
function withMirror(mine: Settings): Settings {
    const raw = readLs(MIRROR);
    if (raw === null || raw === seen) return mine;
    const theirs = parse(raw);
    const next = seen === undefined ? mine : merge(parse(seen), mine, theirs);
    seen = raw;
    adopted = canon(theirs);
    return next;
}

export function save(settings: Settings) {
    const mine = $state.snapshot(settings) as Settings;
    const plain = withMirror(mine);
    const json = canon(plain);
    if (json !== seen) {
        writeLs(MIRROR, json);
        seen = json;
        cachedMirrorRaw = json;
        cachedMirrorVal = structuredClone(plain);
    }
    if (page && plain !== mine) show(plain);
    if (!hasChrome) return;
    if (json !== adopted) adopted = "";
    if (json === stored && !writing) {
        clearTimeout(timer);
        latest = null;
        if (readLs(UNSYNCED) !== null) writeLs(UNSYNCED, null);
        return;
    }
    if (json === adopted) return;
    if (readLs(UNSYNCED) === null) writeLs(UNSYNCED, stored);
    latest = { plain, json };
    later(500);
}

/**
 * Keeps an open page in step with the other tabs and devices, so it never saves over them with
 * what it had loaded. Call it once the settings are loaded; returns how to stop.
 */
export function watchSettings(now: () => Settings, apply: (changed: Partial<Settings>) => void) {
    page = { now, apply };
    let retry: ReturnType<typeof setTimeout> | undefined;
    const off = new AbortController();
    async function pull(remote = true) {
        clearTimeout(retry);
        if (dialogOpen()) return void (retry = setTimeout(pull, 500));
        const mine = $state.snapshot(now()) as Settings;
        const next = withMirror(mine);
        if (next !== mine) show(next);
        if (!remote || !hasChrome) return;
        try {
            const { settings } = await readSync();
            if (off.signal.aborted || settings === "torn") return;
            if (dialogOpen()) return void (retry = setTimeout(pull, 500));
            takeRemote(settings);
        } catch {}
    }
    const { signal } = off;
    addEventListener("storage", (e) => e.key === MIRROR && void pull(false), { signal });
    addEventListener("pagehide", flushNow, { signal });
    // a tab that was frozen or kept for Back has missed the events
    addEventListener("pageshow", (e) => e.persisted && void pull(), { signal });
    document.addEventListener("visibilitychange", () => !document.hidden && void pull(), { signal });
    const onChanged = (changed: Record<string, unknown>) => {
        if (Object.keys(changed).some((key) => key.startsWith(KEY))) void pull();
    };
    if (hasChrome) chrome.storage.sync.onChanged.addListener(onChanged);
    return () => {
        off.abort();
        clearTimeout(retry);
        flushNow();
        page = null;
        if (hasChrome) chrome.storage.sync.onChanged.removeListener(onChanged);
    };
}

const SAFE_SCHEMES = ["http:", "https:", ...INTERNAL_SCHEMES];

export function normalizeUrl(input: string) {
    const s = input.trim();
    if (!s) return null;
    try {
        const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`);
        // a pasted list or a backup must not slip in javascript: or data: links
        return SAFE_SCHEMES.includes(url.protocol) ? url.toString() : null;
    } catch {
        return null;
    }
}

/** Icon from the browser's own favicon cache, so typing sends no requests. */
export function favicon(origin: string, size = 18) {
    if (typeof chrome === "undefined" || !chrome.runtime?.id) return "";
    const url = new URL(chrome.runtime.getURL("/_favicon/"));
    url.searchParams.set("pageUrl", origin);
    url.searchParams.set("size", String(Math.ceil(size * (devicePixelRatio || 1))));
    return url.toString();
}

/** shortcuts from a parsed JSON list (`[{ name, url }]`, `{ shortcuts: [...] }`, or a YASD export) */
export function parseShortcutsJson(json: unknown): Shortcut[] {
    const make = (title: string | undefined, raw: unknown) => {
        const url = typeof raw === "string" ? normalizeUrl(raw) : null;
        return url ? [{ title: title?.trim() || hostOf(url), url }] : [];
    };
    const yasd = (json as { yasd?: Yasd } | null)?.yasd;
    if (Array.isArray(yasd?.bookmarks)) return fromYasd(yasd!, make);
    const list = Array.isArray(json) ? json : Array.isArray((json as { shortcuts?: unknown })?.shortcuts) ? (json as { shortcuts: unknown[] }).shortcuts : [];
    return list.flatMap((x: { title?: string; name?: string; url?: unknown }) => make(x?.title || x?.name, x?.url));
}

/** shortcuts from a JSON list (`[{ name, url }]` or `{ shortcuts: [...] }`) or plain text, one `[name] url` per line */
export function parseShortcuts(text: string): Shortcut[] {
    try {
        return parseShortcutsJson(JSON.parse(text));
    } catch {
        return text.split("\n").flatMap((line) => {
            const [first, ...rest] = line.trim().split(/\s+/);
            const url = normalizeUrl(rest.length ? rest.at(-1)! : first);
            return url ? [{ title: rest.length ? first.trim() : hostOf(url), url }] : [];
        });
    }
}

type Yasd = {
    bookmarks: { id?: string; title?: string; url?: unknown; index?: number; folderid?: string }[];
    folders?: { id: string; title?: string; index?: number; parentFolderid?: string | null }[];
};

/** Yet Another Speed Dial's export: bookmarks and folders by parent id, rebuilt as a tree */
function fromYasd(yasd: Yasd, make: (title: string | undefined, raw: unknown) => Shortcut[]): Shortcut[] {
    const folders = yasd.folders ?? [];
    const ids = new Set(folders.map((f) => f.id));
    const byIndex = (a: { index?: number }, b: { index?: number }) => (a.index ?? 0) - (b.index ?? 0);
    // a folder's parent that isn't exported (the speed dial root itself) means the top level
    const within = (parent: string | null | undefined, id: string | null) => (parent && ids.has(parent) ? parent : null) === id;
    const build = (id: string | null, depth: number): Shortcut[] => {
        const here = [
            ...folders.filter((f) => within(f.parentFolderid, id)).map((f) => ({ index: f.index, folder: f })),
            ...yasd.bookmarks.filter((b) => within(b.folderid, id)).map((b) => ({ index: b.index, bookmark: b })),
        ].sort(byIndex);
        return here.flatMap((node) => {
            if ("bookmark" in node) return make(node.bookmark.title, node.bookmark.url);
            if (depth >= MAX_DEPTH) return [];
            const items = build(node.folder.id, depth + 1);
            return items.length ? [{ title: node.folder.title?.trim() || "Folder", url: "", items }] : [];
        });
    };
    return build(null, 0);
}

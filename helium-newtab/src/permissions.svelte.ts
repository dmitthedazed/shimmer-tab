// Optional permissions, asked for only when the matching option is turned on, so the
// install prompt doesn't ask for access to every site or to the browsing history.
const SITES: chrome.permissions.Permissions = { origins: ["https://*/*", "http://*/*"] };
const POLICY: chrome.permissions.Permissions = { origins: ["file:///etc/chromium/policies/*"] };
const TOP_SITES: chrome.permissions.Permissions = { permissions: ["topSites"] };
const RECENT_TABS: chrome.permissions.Permissions = { permissions: ["sessions"] };
const PLACES: chrome.permissions.Permissions = { permissions: ["tabs", "bookmarks", "history"] };
const BOOKMARKS: chrome.permissions.Permissions = { permissions: ["bookmarks"] };
/** PLACES without the bookmarks, to give back while a bookmark folder still needs those */
const TABS_HISTORY: chrome.permissions.Permissions = { permissions: ["tabs", "history"] };

const api = typeof chrome !== "undefined" ? chrome.permissions : undefined;

/** The plain web page (GitHub Pages): no extension APIs, and other sites can't be read. */
export const WEB = import.meta.env.MODE === "web";

/** `epoch` bumps on every change so icons can re-resolve with the new access. */
export const perms = $state({ sites: false, policy: false, topSites: false, recentTabs: false, places: false, bookmarks: false, epoch: 0 });

async function refresh() {
    if (!api) return;
    const [sites, policy, topSites, recentTabs, places, bookmarks] = await Promise.all([
        api.contains(SITES),
        api.contains(POLICY),
        api.contains(TOP_SITES),
        api.contains(RECENT_TABS),
        api.contains(PLACES),
        api.contains(BOOKMARKS),
    ]);
    Object.assign(perms, { sites, policy, topSites, recentTabs, places, bookmarks, epoch: perms.epoch + 1 });
}

refresh();
api?.onAdded.addListener(refresh);
api?.onRemoved.addListener(refresh);

/** Reading other sites (for their own icons). Outside the extension there's nothing to ask. */
export async function canReadSites() {
    return api ? api.contains(SITES) : !WEB;
}

const sets = { sites: SITES, policy: POLICY, topSites: TOP_SITES, recentTabs: RECENT_TABS, places: PLACES, bookmarks: BOOKMARKS, tabsHistory: TABS_HISTORY };
export type Access = keyof typeof sets;

/** Call straight from a click: Chrome only shows the prompt during a user gesture. */
export async function grant(kind: Access) {
    if (!api) return true;
    try {
        return await api.request(sets[kind]);
    } catch {
        return false;
    }
}

function originPerm(url: string): chrome.permissions.Permissions | null {
    try {
        return { origins: [`${new URL(url).origin}/*`] };
    } catch {
        return null;
    }
}

/** true when `url`'s site can be read; asked before a fetch, so it never fails on CORS */
export async function hasOrigin(url: string) {
    if (!api) return true;
    const perm = originPerm(url);
    return perm ? api.contains(perm).catch(() => false) : false;
}

/** Reading one site, e.g. an engine's suggestions. Call straight from a click, like `grant`. */
export async function grantOrigin(url: string) {
    if (!api) return true;
    const perm = originPerm(url);
    return perm ? api.request(perm).catch(() => false) : false;
}

export async function revoke(kind: Access) {
    if (!api) return;
    try {
        await api.remove(sets[kind]);
    } catch {}
}

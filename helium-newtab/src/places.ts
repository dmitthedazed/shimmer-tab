import { normalize, scoreEither } from "./fuzzy";
import { openInternal } from "./open";

// Open tabs, bookmarks and history for the search bar. All of it is read and matched here:
// nothing leaves the browser.

export type Place = {
    kind: "tab" | "bookmark" | "history";
    title: string;
    url: string;
    tabId?: number;
    windowId?: number;
};

const MAX = 7;

export const shortUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

// this page and other new tabs are nowhere to go; a bookmarklet can't be opened from here
const skip = (url: string) =>
    url.startsWith(chrome.runtime.getURL("")) || /^((chrome|helium):\/\/(newtab|new-tab-page)|javascript:)/i.test(url);

type Indexed = Place & { t: string; u: string; visits: number };

const index = (place: Place, visits = 0): Indexed => ({
    ...place,
    t: place.title.toLowerCase(),
    u: shortUrl(place.url).toLowerCase(),
    visits,
});

// bookmarks and history are read once and kept until they change
let stored: Promise<Indexed[]> | null = null;
let watching = false;
const forget = () => void (stored = null);

function watchChanges() {
    if (watching) return;
    watching = true;
    const clear = forget;
    for (const ev of [chrome.bookmarks.onCreated, chrome.bookmarks.onRemoved, chrome.bookmarks.onChanged, chrome.bookmarks.onMoved, chrome.history.onVisited, chrome.history.onVisitRemoved]) {
        ev?.addListener(clear);
    }
}

async function readStored(): Promise<Indexed[]> {
    watchChanges();
    const [tree, history] = await Promise.all([
        chrome.bookmarks.getTree(),
        chrome.history.search({ text: "", startTime: 0, maxResults: 5000 }),
    ]);
    const out: Indexed[] = [];
    const walk = (nodes: chrome.bookmarks.BookmarkTreeNode[]) => {
        for (const n of nodes) {
            if (n.url && !skip(n.url)) out.push(index({ kind: "bookmark", title: n.title || shortUrl(n.url), url: n.url }));
            if (n.children) walk(n.children);
        }
    };
    walk(tree);
    for (const h of history) {
        if (!h.url || skip(h.url)) continue;
        const visits = (h.visitCount ?? 0) + 3 * (h.typedCount ?? 0);
        out.push(index({ kind: "history", title: h.title || shortUrl(h.url), url: h.url }, visits));
    }
    return out;
}

/** open tabs other than this one, the last used first */
async function openTabs(): Promise<Indexed[]> {
    const [all, self] = await Promise.all([chrome.tabs.query({}), chrome.tabs.getCurrent()]);
    return all
        .filter((t) => t.id !== self?.id && !t.incognito && t.url && !skip(t.url))
        .sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0))
        .map((t) => index({ kind: "tab", title: t.title || shortUrl(t.url!), url: t.url!, tabId: t.id, windowId: t.windowId }));
}

const KIND_FILTER = { t: "tab", b: "bookmark", h: "history" } as const;

/** `pick`: the first match is close enough that Enter should take it rather than search.
 * Prefix `@t`, `@b`, or `@h` narrows results to open tabs, bookmarks, or history. */
export async function findPlaces(text: string): Promise<{ places: Place[]; pick: boolean }> {
    const fm = text.match(/^@(t|b|h)(?:\s+(.*))?$/i);
    const onlyKind = fm ? KIND_FILTER[fm[1].toLowerCase() as keyof typeof KIND_FILTER] : null;
    const q = normalize(fm ? (fm[2] ?? "") : text);
    if (!q && (!onlyKind || onlyKind === "tab")) return { places: (await openTabs()).slice(0, MAX), pick: false };

    const [tabs, rest] = await Promise.all([
        !onlyKind || onlyKind === "tab" ? openTabs() : Promise.resolve([]),
        !onlyKind || onlyKind !== "tab" ? (stored ??= readStored()) : Promise.resolve([]),
    ]);
    if (!q && onlyKind) {
        const pool = rest.filter((p) => p.kind === onlyKind);
        if (onlyKind === "history") pool.sort((a, b) => b.visits - a.visits);
        return { places: pool.slice(0, MAX), pick: false };
    }
    const byUrl = new Map<string, { place: Indexed; score: number; strong: boolean }>();
    const visit = (list: Indexed[]) => {
        for (const place of list) {
            if (onlyKind && place.kind !== onlyKind) continue;
            const match = scoreEither(q, place.t, place.u);
            if (!match) continue;
            const score =
                place.kind === "tab"
                    ? match * 1.1
                    : place.kind === "bookmark"
                      ? match * 1.05
                      : match + Math.min(0.15, Math.log2(1 + place.visits) * 0.02);
            // a history title alone doesn't take Enter from the search, an address does
            const strong = q.length >= 2 && (place.u.startsWith(q) || (place.kind !== "history" && place.t.startsWith(q)));
            const seen = byUrl.get(place.url);
            if (!seen) byUrl.set(place.url, { place, score, strong });
            else {
                seen.score = Math.max(seen.score, score);
                seen.strong ||= strong;
            }
        }
    };
    // tabs come first, so a page that is open stays "switch to tab"
    visit(tabs);
    visit(rest);
    const ranked = [...byUrl.values()].sort((a, b) => b.score - a.score).slice(0, MAX);
    return { places: ranked.map((r) => r.place), pick: !!ranked[0]?.strong };
}

/** switches to an open tab (and drops this new one), or opens the page here */
export async function goTo(place: Place) {
    if (place.tabId !== undefined) {
        try {
            const self = await chrome.tabs.getCurrent();
            await chrome.tabs.update(place.tabId, { active: true });
            if (place.windowId !== undefined) await chrome.windows.update(place.windowId, { focused: true });
            if (self?.id) await chrome.tabs.remove(self.id);
            return;
        } catch {
            // the tab was closed since it was listed: open its page instead
        }
    }
    if (!openInternal(place.url)) location.href = place.url;
}

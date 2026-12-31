// Bangs (!g, !yt, …) from Helium's own catalog, bundled as deflate-compressed public/bangs.bin
// (refresh with `pnpm bangs:refresh`) and resolved like exsesx/helium-new-tab does.
// The compact catalog is only fetched and decompressed once a bang is typed.
import { createBangResolver } from "./lib/bangs.js";
import type { CustomBang } from "./storage.svelte";

export type BangMatch = { url: string; service: string; siteOrigin: string };
type Resolver = (text: string) => BangMatch | null;

// the user's own (Settings → Search), looked up before the catalog
let own: CustomBang[] = $state([]);
export const setCustomBangs = (list: CustomBang[]) => void (own = list);

function resolveOwn(text: string): BangMatch | null {
    const m = text.match(/(?:^|\s)!(\S+)/);
    const bang = m && own.find((b) => b.trigger === m[1].toLowerCase());
    if (!bang) return null;
    const rest = (text.slice(0, m.index) + " " + text.slice(m.index! + m[0].length)).trim();
    const siteOrigin = new URL(bang.url.replace("%s", "x")).origin;
    // a bare bang opens the site, like the catalog's do
    return { url: rest ? bang.url.replace("%s", encodeURIComponent(rest)) : siteOrigin, service: bang.service, siteOrigin };
}

let resolver: Resolver | null = $state(null);
type Entry = { s: string; ts: string[]; u: string; f?: number };
let catalog: Entry[] = [];
let request: Promise<void> | undefined;

export const hasBang = (text: string) => /(?:^|\s)!\S+/.test(text);

function loadBangs() {
    request ??= fetch("bangs.bin")
        .then((res) => {
            if (!res.ok || !res.body) throw new Error("Bang catalog unavailable");
            return new Response(res.body.pipeThrough(new DecompressionStream("deflate-raw"))).text();
        })
        .then((text) => {
            const entries: Entry[] = [];
            for (const line of text.split("\n")) {
                if (!line) continue;
                const [s, ts, rawU, f] = line.split("\t");
                const u = (/^https?:\/\//.test(rawU) ? rawU : `https://${rawU}`).replaceAll("{s}", "{searchTerms}");
                entries.push(f ? { s, ts: ts.split(" "), u, f: Number(f) } : { s, ts: ts.split(" "), u });
            }
            catalog = entries;
            resolver = createBangResolver(entries) as Resolver;
        })
        .catch(() => {
            request = undefined;
        });
    return request;
}

/** Sync lookup for the hint; null until the catalog is loaded. */
export function resolveBang(text: string) {
    if (!hasBang(text)) return null;
    const mine = resolveOwn(text);
    if (mine) return mine;
    if (!resolver) loadBangs();
    return resolver?.(text) ?? null;
}

/** For submit: waits for the catalog if needed. */
export async function resolveBangAsync(text: string) {
    if (!hasBang(text)) return null;
    const mine = resolveOwn(text);
    if (mine) return mine;
    await loadBangs();
    return resolver?.(text) ?? null;
}

// what most people mean when they start typing a bang
const POPULAR = [
    "youtube.com", "google.com", "github.com", "en.wikipedia.org", "reddit.com", "duckduckgo.com",
    "amazon.com", "x.com", "twitter.com", "ya.ru", "wikipedia.org", "maps.google.com", "translate.google.com",
    "stackoverflow.com", "imdb.com", "twitch.tv", "spotify.com", "netflix.com", "music.youtube.com",
    "chatgpt.com", "perplexity.ai", "npmjs.com", "developer.mozilla.org", "archlinux.org",
];

const POPULAR_RANK = new Map(POPULAR.map((host, i) => [host, i]));
const entryMeta = new WeakMap<Entry, { origin: string; host: string; boost: number }>();
function metaOf(entry: Entry) {
    let m = entryMeta.get(entry);
    if (!m) {
        let origin = "";
        try {
            const url = new URL(entry.u);
            if (!url.hostname.includes("{")) origin = url.origin;
        } catch {}
        const host = origin.replace(/^https?:\/\/(www\.)?/, "");
        const boost = POPULAR_RANK.get(host) ?? -1;
        m = { origin, host, boost };
        entryMeta.set(entry, m);
    }
    return m;
}

export type BangSuggestion = { trigger: string; service: string; origin: string };

/**
 * Bangs whose trigger starts with `prefix`, for autocomplete. The catalog is roughly
 * ordered by popularity, so that order ranks them; an exact trigger match comes first.
 */
export function suggestBangs(prefix: string, limit = 6): BangSuggestion[] {
    const p = prefix.toLowerCase();
    const suggest = (b: CustomBang) => ({ trigger: b.trigger, service: b.service, origin: new URL(b.url.replace("%s", "x")).origin });
    const exact = own.filter((b) => b.trigger === p).map(suggest);
    const mine = own
        .filter((b) => b.trigger.startsWith(p) && b.trigger !== p)
        .map(suggest);
    if (!resolver) {
        loadBangs();
        return [...exact, ...mine].slice(0, limit);
    }
    const taken = own.length ? new Set(own.map((b) => b.trigger)) : null;
    const found: (BangSuggestion & { rank: number })[] = [];
    const boosted = new Set<string>();
    for (let i = 0; i < catalog.length && found.length < 200; i++) {
        const entry = catalog[i];
        let best: string | null = null;
        for (const t of entry.ts) {
            const lt = t.toLowerCase();
            if (lt.startsWith(p) && !taken?.has(lt) && (best === null || lt.length < best.length)) best = lt;
        }
        if (best === null) continue;
        const { origin, host, boost: rawBoost } = metaOf(entry);
        // only a service's main bang gets the boost, not all its variants
        const boost = boosted.has(host) ? -1 : rawBoost;
        if (boost >= 0) boosted.add(host);
        // exact trigger first, then well-known services, then catalog order
        const rank = best === p ? -1e6 : boost >= 0 ? -1e5 + boost : i;
        found.push({ trigger: best, service: entry.s, origin, rank });
    }
    const rest = found
        .sort((a, b) => a.rank - b.rank)
        .map(({ trigger, service, origin }) => ({ trigger, service, origin }));
    // Enter takes the first row, so what was typed in full comes before the user's longer ones
    if (rest[0]?.trigger === p) exact.push(rest.shift()!);
    return [...exact, ...mine, ...rest].slice(0, limit);
}

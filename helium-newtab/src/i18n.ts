// UI strings: locales/en.json is the source, Crowdin fills in the other files
// (crowdin.yml). The language follows the browser; anything untranslated stays English.
import en from "./locales/en.json";

type Strings = typeof en;
type Key = Exclude<keyof Strings, "greetings">;

const all = import.meta.glob<Partial<Strings>>(["./locales/*.json", "!./locales/en.json"], { import: "default" });

function pick(): [string, (() => Promise<Partial<Strings>>) | null] {
    for (const tag of navigator.languages ?? [navigator.language]) {
        // files use Chrome's codes: exact (pt_BR), then the language alone (pt)
        for (const name of [tag.replace("-", "_"), tag.split("-")[0]]) {
            if (name === "en") return ["en", null];
            const loader = all[`./locales/${name}.json`];
            if (loader) return [name, loader];
        }
    }
    return ["en", null];
}

const [lang, localeLoader] = pick();
let local: Partial<Strings> = en;
document.documentElement.lang = lang;

/** True when a non-English locale chunk still needs to load before mounting the UI. */
export const needsLocaleLoad = () => localeLoader !== null && local === en;

let loadPromise: Promise<void> | undefined;
/** Loads only the active browser locale (English is bundled inline for zero delay). */
export function initI18n(): Promise<void> {
    if (!localeLoader || local !== en) return Promise.resolve();
    loadPromise ??= localeLoader()
        .then((strings) => {
            if (strings) local = strings;
        })
        .catch(() => {});
    return loadPromise;
}

/** The string for `key`, with `{name}` placeholders filled from `vars`. */
export function t(key: Key, vars?: Record<string, string | number>) {
    const text = (local[key] as string | undefined) || en[key];
    return vars ? text.replace(/\{(\w+)\}/g, (m: string, name: string) => String(vars[name] ?? m)) : text;
}

/** Greeting pools in this language; a pool that isn't translated yet stays English. */
export function greetingTable<T extends Record<string, string[]>>(fallback: T): T {
    const table = (local.greetings ?? {}) as Partial<Record<keyof T, string[]>>;
    return Object.fromEntries(
        Object.entries(fallback).map(([pool, lines]) => {
            const own = table[pool as keyof T]?.filter(Boolean);
            return [pool, own?.length ? own : lines];
        }),
    ) as T;
}

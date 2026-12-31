// UI strings: locales/en.json is the source, Crowdin fills in the other files
// (crowdin.yml). The language follows the browser unless one is picked in Settings → Backup and
// about; anything untranslated stays English.
import { readLs } from "./db";
import en from "./locales/en.json";

type Strings = typeof en;
type Key = Exclude<keyof Strings, "greetings">;

const all = import.meta.glob<Partial<Strings>>(["./locales/*.json", "!./locales/en.json"], { import: "default" });

/** the language picked in the settings, "" to follow the browser. Read from the settings' mirror
 * (storage.svelte.ts), since the strings are needed before the settings are loaded */
const chosen = (() => {
    try {
        const { language } = JSON.parse(readLs("settings-mirror") ?? "{}");
        return typeof language === "string" && (language === "en" || all[`./locales/${language}.json`]) ? language : "";
    } catch {
        return "";
    }
})();

/** for dates and times: the picked language, or whatever the browser uses */
export const locale: string | undefined = chosen.replace("_", "-") || undefined;

// codes that go by another name in the files
function alias(tag: string) {
    if (/^zh\b/i.test(tag)) return /-(hant|tw|hk|mo)\b/i.test(tag) ? "zh_TW" : "zh_CN";
    const lang = tag.split("-")[0];
    return { no: "nb", nn: "nb", iw: "he" }[lang] ?? lang;
}

function pick(): [string, (() => Promise<Partial<Strings>>) | null] {
    for (const tag of chosen ? [chosen] : (navigator.languages ?? [navigator.language])) {
        // files use Chrome's codes: exact (pt_BR), then the language alone (pt)
        for (const name of [tag.replace("-", "_"), alias(tag)]) {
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
document.documentElement.dir = /^(ar|he|fa|ur)(_|$)/.test(lang) ? "rtl" : "ltr";

/** every language there is, by its own name */
export function languages(): { value: string; label: string }[] {
    const codes = ["en", ...Object.keys(all).map((path) => path.slice("./locales/".length, -".json".length))];
    return codes
        .map((value) => {
            const tag = { zh_CN: "zh-Hans", zh_TW: "zh-Hant" }[value] ?? value.replace("_", "-");
            const name = new Intl.DisplayNames([tag], { type: "language" }).of(tag) ?? value;
            return { value, label: name.charAt(0).toLocaleUpperCase(tag) + name.slice(1) };
        })
        .sort((a, b) => a.label.localeCompare(b.label));
}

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

/** Greeting pools in this language. Without any of its own it has the English ones; with some, a
 * pool it lacks (the memes, a day nobody there marks) is just never picked. */
export function greetingTable<T extends Record<string, string[]>>(fallback: T): T {
    const table = (local.greetings ?? {}) as Partial<Record<keyof T, string[]>>;
    return Object.fromEntries(
        Object.entries(fallback).map(([pool, lines]) => {
            const own = table[pool as keyof T]?.filter(Boolean);
            return [pool, own?.length ? own : table.generic?.some(Boolean) ? [] : lines];
        }),
    ) as T;
}

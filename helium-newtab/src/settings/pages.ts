/** where the browser's colors come from (App.svelte), null when they aren't used */
export type ThemeSource = "policy" | "own" | "no-access" | "no-policy" | null;

export const PAGES = ["home", "pictures", "logo", "search", "shortcuts", "clock", "weather", "layout", "data"] as const;
export type Page = (typeof PAGES)[number];

/** the page a `#settings-<name>` address opens (anything else: the first one) */
export function pageFromHash(hash: string): Page | null {
    const name = hash.match(/^#settings-(\w+)/)?.[1];
    return PAGES.find((p) => p === name) ?? null;
}

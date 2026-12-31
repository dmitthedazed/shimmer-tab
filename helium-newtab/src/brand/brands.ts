export type BrowserId =
    | "helium"
    | "brave"
    | "brave-origin"
    | "chrome"
    | "chromium"
    | "edge";

export type BrowserLogoSetting = "auto" | BrowserId | "custom";
export type LogoStyle = "mono" | "color";
export type FaviconMode = "match" | "custom";

export type BrowserMeta = {
    id: BrowserId;
    name: string;
    shortName: string;
};

export const BROWSER_LIST: readonly BrowserMeta[] = [
    { id: "helium", name: "Helium", shortName: "Helium" },
    { id: "brave", name: "Brave", shortName: "Brave" },
    { id: "brave-origin", name: "Brave Origin", shortName: "Brave Origin" },
    { id: "chrome", name: "Google Chrome", shortName: "Chrome" },
    { id: "chromium", name: "Chromium", shortName: "Chromium" },
    { id: "edge", name: "Microsoft Edge", shortName: "Edge" },
] as const;

export const BROWSER_IDS: readonly BrowserId[] = BROWSER_LIST.map((b) => b.id);

const BROWSER_MAP = new Map<BrowserId, BrowserMeta>(BROWSER_LIST.map((b) => [b.id, b]));

export function getBrowserMeta(id: BrowserId): BrowserMeta {
    return BROWSER_MAP.get(id) ?? BROWSER_LIST[0];
}

type NavigatorWithHints = Navigator & {
    brave?: { isBrave?: () => Promise<boolean> };
    userAgentData?: { brands?: ReadonlyArray<{ brand: string; version: string }> };
};

let cachedBrave: boolean | null = null;
let bravePromise: Promise<boolean> | null = null;

// Helium says it is Google Chrome in both its brands and its user agent, and there is nothing
// else to tell the two apart. This is a page for Helium first, so what reads as plain Chrome
// or Chromium counts as Helium; Chrome's and Chromium's marks are picked by hand.
function detectFromHintsAndUa(): BrowserId {
    if (typeof navigator === "undefined") return "helium";
    const nav = navigator as NavigatorWithHints;
    const brands = nav.userAgentData?.brands?.map((b) => b.brand) ?? [];
    if (cachedBrave || brands.includes("Brave")) return "brave";
    if (brands.includes("Microsoft Edge") || /Edg(?:A|iOS)?\//.test(nav.userAgent ?? "")) return "edge";
    return "helium";
}

/** Synchronous best-effort detection for flicker-free initial paint. */
export function detectBrowserSync(): BrowserId {
    return detectFromHintsAndUa();
}

/** Async detection refining Brave via navigator.brave.isBrave() when available. */
export async function detectBrowserAsync(): Promise<BrowserId> {
    if (typeof navigator === "undefined") return "helium";
    const nav = navigator as NavigatorWithHints;
    if (cachedBrave === null && typeof nav.brave?.isBrave === "function") {
        bravePromise ??= nav.brave
            .isBrave()
            .then((v) => {
                cachedBrave = v === true;
                return cachedBrave;
            })
            .catch(() => {
                cachedBrave = false;
                return false;
            });
        await bravePromise;
    }
    return detectFromHintsAndUa();
}

/** Resolves the effective logo ID without overwriting "auto" in persisted settings. */
export function resolveBrowserId(
    setting: BrowserLogoSetting,
    detected: BrowserId,
    hasCustomLogo: boolean,
): BrowserId | "custom" {
    if (setting === "auto") return detected;
    if (setting === "custom") return hasCustomLogo ? "custom" : detected;
    return BROWSER_MAP.has(setting) ? setting : detected;
}

/** a picture as a data URL and nothing else: it ends up in CSS url() and in link hrefs */
export const isSafeDataImage = (s: unknown): s is string => {
    if (typeof s !== "string" || !s.startsWith("data:image/")) return false;
    const comma = s.indexOf(",");
    if (comma < 0) return false;
    if (!/^data:image\/[a-z0-9.+-]+(?:;[a-z0-9=._-]+)*$/i.test(s.slice(0, comma))) return false;
    return !/[\s"'()\\<>]/.test(s.slice(comma + 1));
};

export function encodeSvgDataUrl(svg: string): string {
    return `data:image/svg+xml,${encodeURIComponent(svg).replace(/['()]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`;
}

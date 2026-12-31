// The browser's own pages (chrome://, helium://, brave://, about:, etc.) can't be reached by a plain link
// from this page, so those go through chrome.tabs; everything else is a normal navigation.
export const INTERNAL_SCHEMES = ["chrome:", "helium:", "brave:", "edge:", "about:"];

const isInternal = (url: string) => INTERNAL_SCHEMES.some((p) => url.startsWith(p));

/** Hostname without `www.`, or `fallback` when `url` cannot be parsed. */
export function hostOf(url: string, fallback = ""): string {
    try {
        return new URL(url).hostname.replace(/^www\./, "");
    } catch {
        return fallback;
    }
}

/** Opens `url` here, or in a new background tab; false when the browser can handle it itself. */
export function openInternal(url: string, newTab = false) {
    if (!isInternal(url) || typeof chrome === "undefined" || !chrome.tabs) return false;
    if (newTab) chrome.tabs.create({ url, active: false });
    else chrome.tabs.update({ url });
    return true;
}

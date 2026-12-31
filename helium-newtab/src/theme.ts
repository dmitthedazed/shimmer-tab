// Browser color hack: Chromium has no API that exposes the browser theme to extensions,
// but the color comes from the BrowserThemeColor policy, so we read the policy file
// (needs "Allow access to file URLs") and expand the seed into a Material palette
// the same way Chromium does (tonal spot). The palette library is loaded only to expand a
// new seed; both schemes are kept in localStorage, so tabs paint them synchronously.
import { readLs, writeLs } from "./db";
import { isDark } from "./scheme.svelte";
export { onSchemeChange } from "./scheme.svelte";
import type { Theme } from "./themes";

const POLICY_DIRS = ["/etc/chromium/policies/managed/", "/etc/chromium/policies/recommended/"];
const CACHE = "browser-theme-seed";
const PALETTE = "browser-theme-palette-4"; // -4: gray seeds stay gray
let lastSeed = "";

// CSS variable → MaterialDynamicColors role
const map = {
    "--bg-surface": "surface",
    "--background": "surface",
    "--primary": "onSurface",
    "--secondary": "onSurfaceVariant",
    "--tertiary": "outline",
    "--white": "onPrimary",
    "--helium-blue": "primary",
    "--helium-blue-hover": "primary",
    "--helium-blue-press": "primary",
    "--helium-elevated": "primary",
    "--tooltip-bg": "surfaceContainerHigh",
    "--bg-gradient-start": "surfaceContainerLow",
    "--bg-gradient-end": "primaryContainer",
    "--stars-top": "surfaceContainerLowest",
    "--stars-bottom": "primaryContainer",
    "--star-color": "onPrimaryContainer",
} as const;

type Palette = { seed: string; light: Record<string, string>; dark: Record<string, string> };
let palette: Palette | null = null;

// Tonal spot gives every seed the same colorfulness, so white, black and grays came out blue:
// a seed with no color of its own gets the scheme that has none either.
const GRAY = 6; // chroma
const GRAY_NIGHT = { "--bg-gradient-start": "#131313", "--bg-gradient-end": "#3a3a3a", "--stars-top": "#0e0e0e", "--stars-bottom": "#2a2a2a", "--star-color": "#ffffff" };
const GRAY_DAY = { "--bg-gradient-start": "#fafafa", "--bg-gradient-end": "#cfcfcf", "--stars-top": "#fafafa", "--stars-bottom": "#dadada", "--star-color": "#1f1f1f" };

const PALETTE_ROLES = [
    ["--bg-surface", "n", 6, 98],
    ["--background", "n", 6, 98],
    ["--primary", "n", 90, 10],
    ["--secondary", "nv", 80, 30],
    ["--tertiary", "nv", 60, 50],
    ["--white", "p", 20, 100, 10, 90],
    ["--helium-blue", "p", 80, 40, 100, 0],
    ["--helium-blue-hover", "p", 80, 40, 100, 0],
    ["--helium-blue-press", "p", 80, 40, 100, 0],
    ["--helium-elevated", "p", 80, 40, 100, 0],
    ["--tooltip-bg", "n", 17, 92],
    ["--bg-gradient-start", "n", 10, 96],
    ["--bg-gradient-end", "p", 30, 90, 85, 25],
    ["--stars-top", "n", 4, 100],
    ["--stars-bottom", "p", 30, 90, 85, 25],
    ["--star-color", "p", 90, 30, 0, 100],
] as const;

async function expand(seed: string) {
    // Import only HCT + hex utils via vite alias (skips 2021/2025 DynamicColor specs: ~81 KB -> ~18 KB)
    const [{ Hct }, { argbFromHex, hexFromArgb }] = await Promise.all([
        import("@mcu/hct"),
        import("@mcu/str"),
    ]);
    const colors = (night: boolean) => {
        const hct = Hct.fromInt(argbFromHex(seed));
        const gray = hct.chroma < GRAY;
        const chromas = gray ? { p: 0, n: 0, nv: 0 } : { p: 36, n: 6, nv: 8 };
        const cache = new Map<string, string>();
        const pick = (pal: "p" | "n" | "nv", tone: number) => {
            const k = `${pal}:${tone}`;
            let hex = cache.get(k);
            if (!hex) cache.set(k, (hex = hexFromArgb(Hct.from(hct.hue, chromas[pal], tone).toInt())));
            return hex;
        };
        const all: Record<string, string> = {};
        for (const [prop, pal, td, tl, gd = td, gl = tl] of PALETTE_ROLES) {
            all[prop] = pick(pal, gray ? (night ? gd : gl) : night ? td : tl);
        }
        // its containers are near white at night and near black by day, for contrast: as a
        // background they would swallow the text
        return gray ? { ...all, ...(night ? GRAY_NIGHT : GRAY_DAY) } : all;
    };
    palette = { seed, light: colors(false), dark: colors(true) };
    writeLs(PALETTE, JSON.stringify(palette));
}

let applied = "";

// The wallpaper's colors are for the page, not for the Shimmer and Stars backgrounds (or their
// previews in settings): when the palette is the picture's, these keep their own colors.
const OWN = ["--bg-gradient-start", "--bg-gradient-end", "--stars-top", "--stars-bottom", "--star-color"];
const PICTURE_FLAG = "browser-theme-picture";
let fromPicture = readLs(PICTURE_FLAG) === "1";

function readFile(path: string): Promise<string | null> {
    // fetch() refuses file://, XHR works for extensions with file access
    return new Promise((resolve) => {
        const xhr = new XMLHttpRequest();
        xhr.open("GET", `file://${path}`);
        xhr.onload = () => resolve(xhr.responseText || null);
        xhr.onerror = () => resolve(null);
        try {
            xhr.send();
        } catch {
            resolve(null);
        }
    });
}

async function readPolicySeed(): Promise<string | null> {
    for (const dir of POLICY_DIRS) {
        const listing = await readFile(dir);
        if (!listing) continue;
        const files = [...listing.matchAll(/addRow\("([^"]+\.json)"/g)].map((m) => m[1]);
        for (const name of files.sort()) {
            try {
                const color = JSON.parse((await readFile(dir + name)) ?? "{}").BrowserThemeColor;
                if (typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color)) return color;
            } catch {}
        }
    }
    return null;
}

/** Needs `palette` expanded for this seed. */
function apply(seed: string) {
    if (palette?.seed !== seed) return false;
    lastSeed = seed;
    // follows the forced dark scheme of the starfield too, not just the system
    const key = `${seed}:${isDark()}:${fromPicture}`;
    if (key === applied) return false;
    const root = document.documentElement.style;
    const scheme = isDark() ? "dark" : "light";
    for (const [prop, color] of Object.entries(palette[scheme])) {
        if (fromPicture && OWN.includes(prop)) root.removeProperty(prop);
        else root.setProperty(prop, color);
    }
    applied = key;
    return true;
}

/** Applies the last seed synchronously so new tabs don't flash default colors. */
export function applyCachedBrowserTheme() {
    const seed = readLs(CACHE);
    if (!seed) return;
    try {
        const cached: Palette | null = JSON.parse(readLs(PALETTE) ?? "null");
        if (cached?.seed === seed && cached.light && cached.dark) palette = cached;
        apply(seed);
    } catch {}
}

/** Without "Allow access to file URLs" the policy files can't be read at all. */
export async function hasFileAccess() {
    try {
        return (await chrome.extension?.isAllowedFileSchemeAccess?.()) ?? false;
    } catch {
        return false;
    }
}

/**
 * The policy's color, or `own` when the browser isn't managed (no policy) or its files
 * can't be read; null if there's neither. `changed`: the page colors changed.
 */
export async function applyBrowserTheme(
    own = "",
): Promise<{ changed: boolean; fromPolicy: boolean } | null> {
    const policy = await readPolicySeed();
    const seed = policy ?? (/^#[0-9a-f]{6}$/i.test(own) ? own : null);
    if (!seed) return null;
    fromPicture = false;
    writeLs(CACHE, seed);
    writeLs(PICTURE_FLAG, null);
    if (palette?.seed !== seed) await expand(seed);
    return { changed: apply(seed), fromPolicy: !!policy };
}

/** The picture's most vivid color: the hue with the most saturated weight, averaged; gray for a
 * picture without colors. null: it can't be read. */
export async function pictureSeed(url: string): Promise<string | null> {
    try {
        const img = new Image();
        img.src = url;
        await img.decode();
        const S = 48;
        const ctx = new OffscreenCanvas(S, S).getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(img, 0, 0, S, S);
        const d = ctx.getImageData(0, 0, S, S).data;
        const bins = Array.from({ length: 12 }, () => [0, 0, 0, 0]); // r, g, b, weight
        for (let i = 0; i < d.length; i += 4) {
            const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
            const max = Math.max(r, g, b), min = Math.min(r, g, b);
            const chroma = (max - min) / 255;
            const mid = (max + min) / 510;
            const w = chroma * (1 - Math.abs(2 * mid - 1)); // vivid, not near white/black
            if (w < 0.02) continue;
            const h = max === r ? ((g - b) / (max - min) + 6) % 6 : max === g ? (b - r) / (max - min) + 2 : (r - g) / (max - min) + 4;
            const bin = bins[Math.floor(h * 2) % 12];
            bin[0] += r * w; bin[1] += g * w; bin[2] += b * w; bin[3] += w;
        }
        const best = bins.reduce((a, b) => (b[3] > a[3] ? b : a));
        if (best[3] < 0.5) return "#808080";
        const hex = (v: number) => Math.round(v / best[3]).toString(16).padStart(2, "0");
        return `#${hex(best[0])}${hex(best[1])}${hex(best[2])}`;
    } catch {
        return null;
    }
}

/** Colors from a seed of our own (the wallpaper's); true if the page colors changed. */
export async function applySeedTheme(seed: string): Promise<boolean> {
    fromPicture = true;
    writeLs(CACHE, seed);
    writeLs(PICTURE_FLAG, "1");
    if (palette?.seed !== seed) await expand(seed);
    return apply(seed);
}

/** One of the ready palettes (themes.ts); true if the page colors changed. */
export function applyTheme(theme: Theme): boolean {
    const key = `theme:${theme.name}:${theme.scheme}`;
    if (key === applied) return false;
    const root = document.documentElement.style;
    for (const prop of Object.keys(map)) {
        if (theme.colors[prop]) root.setProperty(prop, theme.colors[prop]);
        else root.removeProperty(prop);
    }
    applied = key;
    lastSeed = "";
    fromPicture = false;
    return true;
}

/** Re-applies the current browser palette after a light/dark change; true if it changed. */
export function refreshBrowserTheme() {
    return lastSeed ? apply(lastSeed) : false;
}

export function clearBrowserTheme() {
    const had = applied !== "";
    if (!had && !lastSeed && !palette) return false;
    const root = document.documentElement.style;
    for (const prop of Object.keys(map)) root.removeProperty(prop);
    applied = "";
    lastSeed = "";
    palette = null;
    fromPicture = false;
    writeLs("picture-accent", null); // older versions
    writeLs(PICTURE_FLAG, null);
    writeLs(CACHE, null);
    writeLs(PALETTE, null);
    return had;
}

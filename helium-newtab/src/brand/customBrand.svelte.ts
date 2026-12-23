import {
    buildFaviconDataUrl,
    detectBrowserAsync,
    detectBrowserSync,
    resolveBrowserId,
    type BrowserId,
    type LogoStyle,
} from "./brands";
import { t } from "../i18n";
import { loadCached, type Settings } from "../storage.svelte";

const DB = "shimmer-tab";
const STORE = "kv";
const KIND_CFG: Record<BrandImageKind, { idbKey: string; mirrorKey: string; mirrorLimit: number }> = {
    logo: { idbKey: "brand:logo", mirrorKey: "brand-logo-mirror", mirrorLimit: 512 * 1024 },
    favicon: { idbKey: "brand:favicon", mirrorKey: "brand-favicon-mirror", mirrorLimit: 200 * 1024 },
};
const MIRROR_FAVICON_HREF = "brand-favicon-href";

const DEFAULT_FAVICON = "./favicon.svg";
const MAX_INPUT_BYTES = 2 * 1024 * 1024;
const MAX_SVG_RAW_BYTES = 64 * 1024;
const MAX_LOGO_PX = 512;
const MAX_FAVICON_PX = 128;

const ALLOWED_MIMES = new Set([
    "image/png",
    "image/jpeg",
    "image/webp",
    "image/svg+xml",
    "image/x-icon",
    "image/vnd.microsoft.icon",
    "image/gif",
]);

const EXT_MIME: Record<string, string> = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".gif": "image/gif",
};

export type BrandImageKind = "logo" | "favicon";

function readLs(key: string): string | null {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

function writeLs(key: string, value: string | null) {
    try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
    } catch {}
}

// Keeps its own IndexedDB helper instead of editing wallpaper.svelte.ts to minimize upstream merge conflicts.
function openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function idbRun<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await openDb();
    try {
        return await new Promise<T>((resolve, reject) => {
            const req = work(db.transaction(STORE, mode).objectStore(STORE));
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    } finally {
        db.close();
    }
}

function saveMirror(kind: BrandImageKind, dataUrl: string | null) {
    const { mirrorKey, mirrorLimit } = KIND_CFG[kind];
    if (dataUrl && dataUrl.length <= mirrorLimit) writeLs(mirrorKey, dataUrl);
    else writeLs(mirrorKey, null);
}

const isSafeDataImage = (s: string | null): s is string => typeof s === "string" && s.startsWith("data:image/");

const cachedSettings = loadCached();
const initialDetected = detectBrowserSync();
const rawLogoMirror = readLs(KIND_CFG.logo.mirrorKey);
const rawFaviconMirror = readLs(KIND_CFG.favicon.mirrorKey);
const initialLogo = isSafeDataImage(rawLogoMirror) ? rawLogoMirror : null;
const initialFavicon = isSafeDataImage(rawFaviconMirror) ? rawFaviconMirror : null;

export const brandState = $state<{
    id: BrowserId | "custom";
    style: LogoStyle;
    customLogo: string | null;
    customFavicon: string | null;
    hasCustomLogo: boolean;
    hasCustomFavicon: boolean;
    detected: BrowserId;
}>({
    id: resolveBrowserId(cachedSettings.browserLogo, initialDetected, !!initialLogo),
    style: cachedSettings.logoStyle,
    customLogo: initialLogo,
    customFavicon: initialFavicon,
    hasCustomLogo: !!initialLogo,
    hasCustomFavicon: !!initialFavicon,
    detected: initialDetected,
});

function setImageState(kind: BrandImageKind, dataUrl: string | null) {
    if (kind === "logo") {
        brandState.customLogo = dataUrl;
        brandState.hasCustomLogo = !!dataUrl;
    } else {
        brandState.customFavicon = dataUrl;
        brandState.hasCustomFavicon = !!dataUrl;
    }
}

function setFaviconLink(href: string | null) {
    if (typeof document === "undefined") return;
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
        link = document.createElement("link");
        link.rel = "icon";
        document.head.appendChild(link);
    }
    if (!href) {
        link.type = "image/svg+xml";
        link.href = DEFAULT_FAVICON;
        return;
    }
    const mime = href.match(/^data:([^;,]+)/)?.[1];
    if (mime) link.type = mime;
    else link.removeAttribute("type");
    link.href = href;
}

let lastFaviconHref: string | null | undefined = undefined;

/** Synchronously applies the mirrored favicon href before Svelte mounts. */
export function applyCachedFavicon() {
    const cached = readLs(MIRROR_FAVICON_HREF);
    if (!isSafeDataImage(cached)) return;
    lastFaviconHref = cached;
    setFaviconLink(cached);
}

/** Keeps brandState's active id/style aligned with settings, detected browser, and custom image availability. */
export function syncBrandState(settings: Pick<Settings, "browserLogo" | "logoStyle">) {
    const nextId = resolveBrowserId(settings.browserLogo, brandState.detected, brandState.hasCustomLogo);
    if (brandState.id !== nextId) brandState.id = nextId;
    if (brandState.style !== settings.logoStyle) brandState.style = settings.logoStyle;
}

/** Updates the page `<link rel="icon">` and mirrors compact data URLs for frame-0 painting. */
export function applyFavicon(settings: Pick<Settings, "browserLogo" | "logoStyle" | "faviconMode">) {
    const activeId = resolveBrowserId(settings.browserLogo, brandState.detected, brandState.hasCustomLogo);
    let href: string | null = null;
    if (settings.faviconMode === "custom" && brandState.customFavicon) {
        href = brandState.customFavicon;
    } else if (activeId === "custom" && brandState.customLogo) {
        href = brandState.customLogo;
    } else if (activeId !== "custom") {
        href = buildFaviconDataUrl(activeId, settings.logoStyle);
    }
    if (href === lastFaviconHref) return;
    lastFaviconHref = href;
    setFaviconLink(href);
    if (href && href.length <= KIND_CFG.favicon.mirrorLimit) writeLs(MIRROR_FAVICON_HREF, href);
    else writeLs(MIRROR_FAVICON_HREF, null);
}

let initialized = false;
const revs: Record<BrandImageKind, number> = { logo: 0, favicon: 0 };

/** Loads persisted custom brand images from IndexedDB and refines browser detection asynchronously. */
export async function initBrand() {
    if (initialized) return;
    initialized = true;
    const startLogoRev = revs.logo;
    const startFaviconRev = revs.favicon;

    const loadIdb = Promise.all([
        idbRun<string | undefined>("readonly", (s) => s.get(KIND_CFG.logo.idbKey)).catch(() => undefined),
        idbRun<string | undefined>("readonly", (s) => s.get(KIND_CFG.favicon.idbKey)).catch(() => undefined),
    ]).then(([logo, favicon]) => {
        if (revs.logo === startLogoRev) {
            const valid = isSafeDataImage(logo ?? null) ? logo! : null;
            setImageState("logo", valid);
            saveMirror("logo", valid);
        }
        if (revs.favicon === startFaviconRev) {
            const valid = isSafeDataImage(favicon ?? null) ? favicon! : null;
            setImageState("favicon", valid);
            saveMirror("favicon", valid);
        }
    });

    const refineDetect = detectBrowserAsync()
        .then((id) => {
            if (brandState.detected !== id) brandState.detected = id;
        })
        .catch(() => {});

    await Promise.all([loadIdb, refineDetect]);
}

function bytesToBase64(bytes: Uint8Array): string {
    let bin = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
        bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
}

function readAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => (typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("read")));
        reader.onerror = () => reject(reader.error ?? new Error("read"));
        reader.readAsDataURL(file);
    });
}

function loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = "async";
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("decode"));
        img.src = src;
    });
}

function inferMime(file: File): string | null {
    const type = file.type.split(";")[0].trim().toLowerCase();
    if (type) return ALLOWED_MIMES.has(type) ? type : null;
    const lower = file.name.toLowerCase();
    for (const [ext, mime] of Object.entries(EXT_MIME)) {
        if (lower.endsWith(ext)) return mime;
    }
    return null;
}

function rasterize(img: HTMLImageElement, kind: BrandImageKind): string | null {
    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    if (!nw || !nh) return null;

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    if (kind === "favicon") {
        const side = Math.min(MAX_FAVICON_PX, Math.max(nw, nh));
        canvas.width = side;
        canvas.height = side;
        const scale = Math.min(side / nw, side / nh);
        const w = nw * scale;
        const h = nh * scale;
        ctx.drawImage(img, (side - w) / 2, (side - h) / 2, w, h);
        return canvas.toDataURL("image/png");
    }

    const scale = Math.min(1, MAX_LOGO_PX / Math.max(nw, nh));
    canvas.width = Math.max(1, Math.round(nw * scale));
    canvas.height = Math.max(1, Math.round(nh * scale));
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const png = canvas.toDataURL("image/png");
    if (png.length <= 256 * 1024) return png;
    const webp = canvas.toDataURL("image/webp", 0.92);
    return webp.startsWith("data:image/webp") && webp.length < png.length ? webp : png;
}

/** Validates, normalizes, and saves a custom logo or favicon image locally. Returns an error message or null. */
export async function setCustomImage(kind: BrandImageKind, file: File): Promise<string | null> {
    const mime = inferMime(file);
    if (!mime) return t("brand_invalid_format");
    if (file.size === 0) return t("not_an_image");
    if (file.size > MAX_INPUT_BYTES) return t("brand_image_too_big");

    let dataUrl: string | null = null;

    if (mime === "image/svg+xml" && file.size <= MAX_SVG_RAW_BYTES) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
        if (!/<svg[\s>]/i.test(text)) return t("not_an_image");
        const candidate = `data:image/svg+xml;base64,${bytesToBase64(bytes)}`;
        try {
            await loadImage(candidate);
            dataUrl = candidate;
        } catch {
            return t("not_an_image");
        }
    } else {
        const objUrl = URL.createObjectURL(file);
        try {
            const img = await loadImage(objUrl);
            if (mime === "image/gif") {
                // Keep raw GIF bytes so animated logos and favicons retain their animation
                const raw = await readAsDataUrl(file);
                if (isSafeDataImage(raw)) dataUrl = raw;
            } else {
                try {
                    dataUrl = rasterize(img, kind);
                } catch {
                    dataUrl = null;
                }
                if (!dataUrl && file.size <= 128 * 1024) {
                    const raw = await readAsDataUrl(file);
                    if (isSafeDataImage(raw)) dataUrl = raw;
                }
            }
        } catch {
            // Some browsers cannot decode certain multi-size ICOs via Image when canvas is skipped
            if ((mime === "image/x-icon" || mime === "image/vnd.microsoft.icon") && file.size <= 128 * 1024) {
                try {
                    const raw = await readAsDataUrl(file);
                    const normalized = raw.replace(/^data:[^;,]+/, `data:${mime}`);
                    if (isSafeDataImage(normalized)) dataUrl = normalized;
                } catch {}
            }
        } finally {
            URL.revokeObjectURL(objUrl);
        }
    }

    if (!dataUrl || !isSafeDataImage(dataUrl)) return t("not_an_image");

    const rev = ++revs[kind];
    try {
        await idbRun("readwrite", (s) => s.put(dataUrl, KIND_CFG[kind].idbKey));
    } catch {
        // Still apply in memory/mirror for this session if IndexedDB is unavailable
    }
    if (revs[kind] === rev) {
        setImageState(kind, dataUrl);
        saveMirror(kind, dataUrl);
    }
    return null;
}

/** Removes a custom logo or favicon image and returns a callback to undo the removal. */
export function removeCustomImage(kind: BrandImageKind): () => void {
    const prev = kind === "logo" ? brandState.customLogo : brandState.customFavicon;
    const rev = ++revs[kind];
    setImageState(kind, null);
    saveMirror(kind, null);
    idbRun("readwrite", (s) => s.delete(KIND_CFG[kind].idbKey)).catch(() => {});

    return () => {
        if (!prev || revs[kind] !== rev) return;
        revs[kind]++;
        setImageState(kind, prev);
        saveMirror(kind, prev);
        idbRun("readwrite", (s) => s.put(prev, KIND_CFG[kind].idbKey)).catch(() => {});
    };
}

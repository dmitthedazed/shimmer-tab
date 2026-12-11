// Pictures the user uploads as shortcut icons. Like the wallpapers they live in IndexedDB
// (db.ts, keys `ic:<uuid>`), never in the synced settings: a link only carries `img:<uuid>`.
// The picture stays on this device; elsewhere the link shows its automatic icon.
// They are squared and downscaled to 192 px WebP on upload and measured once like a site
// icon (icons.ts analyze), so the icon containers, single color and dark knockout just work.
import { analyze, siteIcon, type Fit, type SiteIcon } from "./icons";
import { run, transact } from "./db";

const SIZE = 192;
/** bigger files are refused before decoding */
export const MAX_BYTES = 15 * 1024 * 1024;
const key = (id: string) => `ic:${id}`;
/** ids no link used, and since when (localStorage), so removed links can still be undone */
const ORPHANS = "icon-orphans";
const ORPHAN_AGE = 24 * 60 * 60 * 1000;

type Stored = { blob: Blob; fit?: Fit; fullBleed: boolean; at: number };

export class IconError extends Error {
    constructor(readonly reason: "too_big" | "not_read") {
        super(reason);
    }
}

function loadImage(blob: Blob): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new IconError("not_read"));
        };
        img.src = url;
    });
}

/** any pixel of the picture itself (not the padding around it) let through */
function transparent(img: HTMLImageElement, w: number, h: number) {
    const n = 64;
    const c = document.createElement("canvas");
    c.width = c.height = n;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    const k = n / Math.max(w, h);
    const dw = Math.max(1, Math.round(w * k));
    const dh = Math.max(1, Math.round(h * k));
    ctx.drawImage(img, 0, 0, dw, dh);
    const { data } = ctx.getImageData(0, 0, dw, dh);
    for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return true;
    return false;
}

/** squared 192 px WebP and its shape; photos are cropped to fill, logos with transparency fit inside */
async function prepare(file: Blob): Promise<Omit<Stored, "at">> {
    if (file.size > MAX_BYTES) throw new IconError("too_big");
    if (file.type && !file.type.startsWith("image/")) throw new IconError("not_read");
    const img = await loadImage(file);
    try {
        const svg = file.type.includes("svg");
        // an SVG without a size of its own draws at the tile size
        const w = img.naturalWidth || (svg ? SIZE : 0);
        const h = img.naturalHeight || (svg ? SIZE : 0);
        if (!w || !h) throw new IconError("not_read");
        const cover = !svg && !transparent(img, w, h);
        const k = (cover ? Math.max : Math.min)(SIZE / w, SIZE / h);
        const c = document.createElement("canvas");
        c.width = c.height = SIZE;
        const ctx = c.getContext("2d", { willReadFrequently: true })!;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, (SIZE - w * k) / 2, (SIZE - h * k) / 2, w * k, h * k);
        const shape = analyze(ctx, SIZE);
        const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/webp", 0.9));
        if (!blob) throw new IconError("not_read");
        return { blob, ...shape };
    } finally {
        URL.revokeObjectURL(img.src);
    }
}

/** stores a picture; returns the `icon` value for the link. Throws IconError. */
export async function addIcon(file: Blob, id: string = crypto.randomUUID()): Promise<string> {
    const icon = await prepare(file);
    await transact((s) => void s.put({ ...icon, at: Date.now() } satisfies Stored, key(id)));
    memo.delete(id);
    return `img:${id}`;
}

function dataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });
}

const memo = new Map<string, Promise<SiteIcon | null>>();

/** the picture as a SiteIcon, or null when this device doesn't have it */
function uploaded(id: string): Promise<SiteIcon | null> {
    let icon = memo.get(id);
    if (!icon) {
        icon = run<Stored | undefined>("readonly", (s) => s.get(key(id)))
            // a data URL, like the site icons: the same on every page load, so the single-color
            // masks cached by src (tint.ts) are found again
            .then(async (v) => (v?.blob ? { src: await dataUrl(v.blob), fit: v.fit, fullBleed: v.fullBleed } : null))
            .catch(() => null);
        memo.set(id, icon);
    }
    return icon;
}

/**
 * What a link's `icon` value shows: an uploaded picture, or another site's icon. null when
 * there is nothing to show (picture not on this device, the other site has no icon), and the
 * link falls back to its own automatic icon.
 */
export async function customIcon(ref: string): Promise<SiteIcon | null> {
    if (ref.startsWith("img:")) return uploaded(ref.slice(4));
    if (ref.startsWith("site:")) {
        const icon = await siteIcon(ref.slice(5)).catch(() => null);
        return icon?.src ? icon : null;
    }
    return null;
}

/** the stored picture of an `img:` value, for backups */
export async function iconData(id: string): Promise<{ type: string; data: string } | null> {
    const v = await run<Stored | undefined>("readonly", (s) => s.get(key(id))).catch(() => undefined);
    if (!v?.blob) return null;
    const bytes = new Uint8Array(await v.blob.arrayBuffer());
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { type: v.blob.type, data: btoa(bin) };
}

/** a picture from a backup, under its old id; goes through the same checks as an upload */
export async function restoreIcon(id: string, data: unknown): Promise<boolean> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) return false;
    const d = data as { type?: unknown; data?: unknown } | null;
    if (typeof d?.data !== "string" || typeof d.type !== "string" || !d.type.startsWith("image/")) return false;
    try {
        const bin = atob(d.data);
        const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
        await addIcon(new Blob([bytes], { type: d.type }), id);
        return true;
    } catch {
        return false;
    }
}

/**
 * Deletes pictures no link has used for a day. Not right away: the Undo after removing a
 * shortcut, or a dialog in another tab that hasn't saved yet, still needs the picture.
 */
export async function sweepIcons(used: string[]) {
    try {
        const keys = await run<IDBValidKey[]>("readonly", (s) => s.getAllKeys());
        const ids = keys.flatMap((k) => (typeof k === "string" && k.startsWith("ic:") ? [k.slice(3)] : []));
        const keep = new Set(used);
        const was: Record<string, number> = JSON.parse(localStorage.getItem(ORPHANS) ?? "{}") ?? {};
        const now: Record<string, number> = {};
        const gone: string[] = [];
        for (const id of ids) {
            if (keep.has(id)) continue;
            const since = was[id] ?? Date.now();
            if (Date.now() - since > ORPHAN_AGE) gone.push(id);
            else now[id] = since;
        }
        if (gone.length) await transact((s) => gone.forEach((id) => s.delete(key(id))));
        localStorage.setItem(ORPHANS, JSON.stringify(now));
    } catch {}
}

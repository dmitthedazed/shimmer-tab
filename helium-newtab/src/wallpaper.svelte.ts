// The custom wallpapers live in IndexedDB, not in the synced settings: they are far too big
// for chrome.storage. They are downscaled on import, so they stay cheap to decode and draw.
// localStorage holds the small index (ids, looks, which one is on) that the first frame
// needs synchronously.
import { t } from "./i18n";
import { loadCached } from "./storage.svelte";
import { run, transact } from "./db";
import { isDefault, place, type Frame } from "./framing";
const OLD = "wallpaper"; // before several pictures: one still...
const OLD_ANIM = "wallpaper-anim"; // ...and its GIF
const OLD_LOOK = "wallpaper-look";
const SET = "wallpaper-set";
const blobKey = (id: string) => `wp:${id}`;
const MAX = 2560;

// How text stays readable on any picture, worked out at import for each blur level from
// what the window shows of it (cover crop, the same blur): the scheme whose text needs the
// least veil over the picture, that veil (the scrim) but no more than CEIL so the picture
// stays present, and for the rest a halo right behind the text (lock.css, data-picture).
// Text on a picture is neutral, white or near black (lock.css, data-over), so these hold 4.5:1.
const BLURS = [0, 8, 20, 40];
const DARK_MAX = 0.04; // relative luminance the backdrop may reach under light text
const LIGHT_MIN = 0.52; // and may not drop below under dark text
const BLACK = [0, 0, 0]; // the veil has no color of its own, so the picture keeps its colors
const WHITE = [255, 255, 255];
const FLOOR = [0.25, 0.1]; // least veil, dark / light
const CEIL = 0.65;
/** judged in cells of this many px: 2 px catches fine bright detail, blur spreads it wider */
const cellPx = (blur: number) => Math.max(2, blur / 2);
const BASE = "#262626"; // under a transparent picture (ImageBg.svelte)

// With the veil off (Dim picture) only the halo helps, so the text takes the scheme that most of
// the picture already suits, and the halo covers the rest: `bare`.
export type Look = { light: boolean; scrim: number[]; halo: number[]; bare?: { light: boolean; halo: number[] } };
/** for a picture that could not be judged */
const WORST: Look = { light: false, scrim: BLURS.map(() => CEIL), halo: BLURS.map(() => 1) };

const LIN = Float32Array.from({ length: 256 }, (_, c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const luma = (r: number, g: number, b: number) =>
    0.2126 * LIN[(r + 0.5) | 0] + 0.7152 * LIN[(g + 0.5) | 0] + 0.0722 * LIN[(b + 0.5) | 0];

/** the least veil that brings every one of these pixels to the target: one bright cell is enough to fail */
function need(px: Uint8ClampedArray, light: boolean): number {
    const veil = light ? WHITE : BLACK;
    const ok = (r: number, g: number, b: number, a: number) => {
        const l = luma(r + (veil[0] - r) * a, g + (veil[1] - g) * a, b + (veil[2] - b) * a);
        return light ? l >= LIGHT_MIN : l <= DARK_MAX;
    };
    // single pass: only tighten `hi` (8-step binary search) when a pixel violates the current value
    let hi = 0;
    for (let o = 0; o < px.length; o += 4) {
        const r = px[o], g = px[o + 1], b = px[o + 2];
        if (ok(r, g, b, hi)) continue;
        let lo = hi, next = 1;
        for (let i = 0; i < 8; i++) {
            const mid = (lo + next) / 2;
            if (ok(r, g, b, mid)) next = mid;
            else lo = mid;
        }
        hi = next;
        if (hi >= 1) return 1;
    }
    return hi;
}

/** the frame as the window shows it: object-fit cover over the bleed ImageBg adds, then blurred;
 * a picture with a frame of its own sits in it, over its blurred copy */
function cells(ctx: OffscreenCanvasRenderingContext2D, frame: ImageBitmap, blur: number, at?: Frame) {
    const { width: w, height: h } = ctx.canvas;
    const b = (blur * w) / innerWidth;
    const s = Math.max((w + 4 * b) / frame.width, (h + 4 * b) / frame.height);
    ctx.filter = "none";
    ctx.fillStyle = BASE;
    ctx.fillRect(0, 0, w, h);
    ctx.filter = at ? `blur(${(40 * w) / innerWidth}px)` : b ? `blur(${b}px)` : "none";
    ctx.drawImage(frame, (w - frame.width * s) / 2, (h - frame.height * s) / 2, frame.width * s, frame.height * s);
    if (at) {
        ctx.filter = b ? `blur(${b}px)` : "none";
        const to = place(at, w, h);
        ctx.drawImage(frame, to.left, to.top, to.w, to.h);
    }
    return ctx.getImageData(0, 0, w, h).data;
}

/** an animation is judged by its worst frame */
function judge(frames: ImageBitmap[], at?: Frame): Look {
    const needs = [BLURS.map(() => 0), BLURS.map(() => 0)];
    let bright = 0; // share of cells dark text reads on better
    const canvas = new OffscreenCanvas(1, 1);
    BLURS.forEach((blur, i) => {
        const w = Math.round(Math.min(960, innerWidth / cellPx(blur)));
        const h = Math.round(Math.min(960, Math.max(16, (w * innerHeight) / innerWidth)));
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        ctx.imageSmoothingQuality = "high";
        for (const frame of frames) {
            const px = cells(ctx, frame, blur, at);
            if (!i) bright += brightShare(px) / frames.length;
            for (const light of [0, 1]) needs[light][i] = Math.max(needs[light][i], need(px, !!light));
        }
    });
    const total = (n: number[]) => n.reduce((a, b) => a + b);
    // dark text only where it needs clearly less veil: dark is Helium's look on a picture
    const light = total(needs[1]) + 0.15 * BLURS.length < total(needs[0]);
    const round = (n: number) => Math.round(n * 100) / 100;
    const scrim = needs[+light].map((n) => round(Math.min(CEIL, Math.max(FLOOR[+light], n))));
    // the share of the remaining picture the halo has to cover right behind the text
    const halo = needs[+light].map((n, i) => round(n > scrim[i] ? (n - scrim[i]) / (1 - scrim[i]) : 0));
    const over = bright > 0.5;
    return { light, scrim, halo, bare: { light: over, halo: needs[+over].map(round) } };
}

/** 0.18: where black and white text have the same contrast */
function brightShare(px: Uint8ClampedArray) {
    let n = 0;
    for (let o = 0; o < px.length; o += 4) if (luma(px[o], px[o + 1], px[o + 2]) > 0.18) n++;
    return (n * 4) / px.length;
}

const waitFor = (el: HTMLMediaElement, event: string) =>
    new Promise<void>((resolve, reject) => {
        const late = setTimeout(() => reject(new Error("timeout")), 10_000);
        el.addEventListener(event, () => (clearTimeout(late), resolve()), { once: true });
        el.addEventListener("error", () => (clearTimeout(late), reject(el.error)), { once: true });
    });

/** the first frame in full and a few more, small, for judging; throws if the browser can't play it */
async function videoFrames(file: Blob): Promise<ImageBitmap[]> {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    try {
        video.muted = true;
        video.preload = "auto";
        video.src = url;
        await waitFor(video, "loadeddata");
        if (!video.videoWidth) throw new Error("no picture");
        const frames = [await createImageBitmap(video)];
        const n = Number.isFinite(video.duration) ? 6 : 0;
        for (let i = 1; i <= n; i++) {
            const seeked = waitFor(video, "seeked");
            video.currentTime = (video.duration * i) / (n + 1);
            await seeked;
            frames.push(await createImageBitmap(video, { resizeWidth: Math.min(960, video.videoWidth) }));
        }
        return frames;
    } finally {
        video.removeAttribute("src");
        video.load();
        URL.revokeObjectURL(url);
    }
}

/** up to 48 frames spread over a GIF (every frame of a short one), for judging it */
async function gifFrames(file: Blob): Promise<ImageBitmap[]> {
    const decoder = new ImageDecoder({ data: file.stream(), type: "image/gif" });
    try {
        await decoder.tracks.ready;
        const count = decoder.tracks.selectedTrack?.frameCount ?? 1;
        const n = Math.min(48, count);
        const frames: ImageBitmap[] = [];
        for (let i = 0; i < n; i++) {
            const { image } = await decoder.decode({ frameIndex: Math.floor((i * count) / n) });
            frames.push(await createImageBitmap(image));
            image.close();
        }
        return frames;
    } finally {
        decoder.close();
    }
}

/** `next` and `due`: which picture comes after `cur` and when, so public/boot.js can show its preview.
 * `thumbs`: a few hundred bytes per picture, drawn blurred on the first frame until IndexedDB has the real one */
type Index = { ids: string[]; looks: Record<string, Look>; thumbs?: Record<string, string>; frames?: Record<string, Frame>; cur: string | null; at: number; next?: string | null; due?: number };

const THUMB = 40;
/** the picture at 40 px as a data URL, or "" if it can't be drawn */
async function thumbOf(picture: Blob | ImageBitmap): Promise<string> {
    try {
        const bitmap = picture instanceof Blob ? await createImageBitmap(picture) : picture;
        const k = THUMB / Math.max(bitmap.width, bitmap.height);
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(bitmap.width * k));
        c.height = Math.max(1, Math.round(bitmap.height * k));
        const ctx = c.getContext("2d")!;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(bitmap, 0, 0, c.width, c.height);
        if (picture instanceof Blob) bitmap.close();
        return c.toDataURL("image/webp", 0.7);
    } catch {
        return "";
    }
}

function readLook(): Look | null {
    try {
        const look = JSON.parse(localStorage.getItem(OLD_LOOK) ?? "null");
        return look?.scrim?.length === BLURS.length ? look : null;
    } catch {
        return null;
    }
}

function readIndex(): Index | null {
    try {
        const index = JSON.parse(localStorage.getItem(SET) ?? "null");
        return Array.isArray(index?.ids) ? { looks: {}, cur: null, at: 0, ...index } : null;
    } catch {
        return null;
    }
}

function writeIndex() {
    const { wallpaperEvery: every } = loadCached();
    index.next = upcoming(index);
    index.due = every === "never" ? Number.MAX_SAFE_INTEGER : index.at + PERIOD[every];
    try {
        localStorage.setItem(SET, JSON.stringify(index));
    } catch {}
}

const PERIOD = { tab: 0, hour: 3600e3, day: 86400e3, never: Infinity };

/** the picture to show now: the same one until it is due, then the one picked to follow it */
function choose(index: Index): string | null {
    const { wallpaperEvery: every, wallpaperOrder: order } = loadCached();
    const { ids, cur, next } = index;
    if (!ids.length) return null;
    if (cur && ids.includes(cur) && Date.now() - index.at < PERIOD[every] && index.at <= Date.now()) return cur;
    // the order may have been changed since `next` was picked
    if (order === "random" && next && next !== cur && ids.includes(next)) return next;
    return upcoming(index);
}

/** the next in order, or a random other */
function upcoming({ ids, cur }: Index): string | null {
    const { wallpaperOrder: order } = loadCached();
    if (!ids.length) return null;
    const at = cur ? ids.indexOf(cur) : -1;
    if (order === "order" || ids.length < 2) return ids[(at + 1) % ids.length];
    const rest = ids.filter((id) => id !== cur);
    return rest[Math.floor(Math.random() * rest.length)];
}

const initialIndex = readIndex();
let index: Index = initialIndex ?? { ids: [], looks: {}, cur: null, at: 0 };
{
    const next = choose(index);
    if (next !== index.cur) {
        index.cur = next;
        index.at = Date.now();
        if (index.ids.length) writeIndex();
    }
}

/** the wallpaper on screen: `url` is a still (a GIF's first frame), `animUrl` the GIF itself;
 * `items` are all the pictures, as stills, for the settings */
export const wallpaper = $state<{
    id: string | null;
    url: string | null;
    animUrl: string | null;
    /** `animUrl` is a video, not a GIF */
    video: boolean;
    look: Look | null;
    loaded: boolean;
    items: { id: string; url: string; video: boolean }[];
    /** how the current picture sits in the window, null: it covers it, centered */
    frame: Frame | null;
    /** the current picture's small preview, known before the first frame */
    thumb: string;
}>({
    id: null,
    url: null,
    animUrl: null,
    video: false,
    look: (index.cur && index.looks[index.cur]) || (initialIndex ? null : readLook()),
    loaded: false,
    items: [],
    thumb: (index.cur && index.thumbs?.[index.cur]) || "",
    frame: (index.cur && index.frames?.[index.cur]) || null,
});

/** moving and resizing the current picture (WallpaperAdjust.svelte) */
export const adjust = $state({ open: false });

/** scheme, veil and halo for this blur level. `veil`: how much of the veil is drawn, 0 when it is
 * off; what it then leaves uncovered, the halo takes over */
export function lookAt(blur: number, veil = 1) {
    const look = wallpaper.look ?? WORST;
    const i = Math.max(0, BLURS.indexOf(blur));
    if (!veil && look.bare) return { light: look.bare.light, scrim: 0, halo: look.bare.halo[i] };
    const scrim = look.scrim[i] * veil;
    const full = look.halo[i] ? look.scrim[i] + look.halo[i] * (1 - look.scrim[i]) : look.scrim[i];
    return { light: look.light, scrim, halo: veil === 1 ? look.halo[i] : (full - scrim) / (1 - scrim) };
}

type Entry = { still: Blob; anim?: Blob };
const isVideo = (blob?: Blob) => !!blob?.type.startsWith("video/");

function show(entry: Entry | null) {
    // a little later: the old picture is still fading out, and a video reads on as it plays
    const old = [wallpaper.url, wallpaper.animUrl];
    setTimeout(() => old.forEach((url) => url && URL.revokeObjectURL(url)), 2000);
    wallpaper.url = entry ? URL.createObjectURL(entry.still) : null;
    wallpaper.animUrl = entry?.anim ? URL.createObjectURL(entry.anim) : null;
    wallpaper.video = isVideo(entry?.anim);
    wallpaper.frame = (index.cur && index.frames?.[index.cur]) || null;
    wallpaper.id = entry ? index.cur : null;
    wallpaper.look = (index.cur && index.looks[index.cur]) || null;
    wallpaper.loaded = true;
}

const get = (id: string) => run<Entry | undefined>("readonly", (s) => s.get(blobKey(id)));

let listed = 0;

/** the pictures' stills for the settings grid; reuses ObjectURLs for unchanged IDs */
async function loadItems() {
    const run = ++listed;
    const prev = new Map(wallpaper.items.map((it) => [it.id, it]));
    const items: typeof wallpaper.items = [];
    for (const id of index.ids) {
        const cached = prev.get(id);
        if (cached) {
            items.push(cached);
            continue;
        }
        const entry = await get(id).catch(() => undefined);
        if (entry) items.push({ id, url: URL.createObjectURL(entry.still), video: isVideo(entry.anim) });
    }
    const kept = new Set((run === listed ? items : wallpaper.items).map((it) => it.url));
    const dropped = run === listed ? wallpaper.items : items;
    if (run === listed) wallpaper.items = items;
    for (const item of dropped) if (!kept.has(item.url)) URL.revokeObjectURL(item.url);
}

/** one picture from before the list, or an index that localStorage lost: rebuilt from what IndexedDB holds */
async function recover() {
    const [still, anim] = await Promise.all([
        run<Blob | undefined>("readonly", (s) => s.get(OLD)),
        run<Blob | undefined>("readonly", (s) => s.get(OLD_ANIM)),
    ]);
    if (still) {
        const id = crypto.randomUUID();
        const entry: Entry = anim ? { still, anim } : { still };
        // tabs restored together all migrate at once: only the first one still finds the old key
        await transact((s) => {
            const old = s.get(OLD);
            old.onsuccess = () => {
                if (!old.result) return;
                s.put(entry, blobKey(id));
                s.delete(OLD);
                s.delete(OLD_ANIM);
            };
        });
        index.looks[id] = readLook() ?? (await lookOf(still));
    }
    const keys = await run<IDBValidKey[]>("readonly", (s) => s.getAllKeys());
    const ids = keys.flatMap((k) => (typeof k === "string" && k.startsWith("wp:") ? [k.slice(3)] : []));
    const looks: Index["looks"] = {};
    for (const id of ids) {
        const entry = await get(id);
        looks[id] = index.looks[id] ?? (entry ? await lookOf(entry.still) : WORST);
    }
    index.looks = looks;
    index.ids = ids;
    index.cur = choose(index);
    index.at = Date.now();
    writeIndex();
    try {
        localStorage.removeItem(OLD_LOOK);
    } catch {}
}

async function lookOf(still: Blob, at?: Frame): Promise<Look> {
    const bitmap = await createImageBitmap(still).catch(() => null);
    if (!bitmap) return WORST;
    const look = judge([bitmap], at);
    bitmap.close();
    return look;
}

export async function loadWallpaper() {
    if (wallpaper.loaded) return;
    try {
        if (!initialIndex && !readIndex()) await recover();
        const entry = index.cur ? await get(index.cur) : undefined;
        show(entry ?? null);
        // pictures from before the previews get theirs once, for the next tabs
        let dirty = false;
        for (const id of index.ids) {
            // and how text reads on them with the veil off
            const hasBare = !!index.looks[id]?.bare;
            if (index.thumbs?.[id] !== undefined && hasBare) continue;
            const still = id === index.cur ? entry?.still : (await get(id))?.still;
            if (!still) continue;
            (index.thumbs ??= {})[id] ??= await thumbOf(still);
            if (!hasBare) {
                const fresh = await lookOf(still, index.frames?.[id]);
                index.looks[id] = index.looks[id] ? { ...index.looks[id], bare: fresh.bare } : fresh;
            }
            dirty = true;
            if (id === index.cur) wallpaper.look = index.looks[id] ?? null;
        }
        if (dirty) writeIndex();
    } catch {
        if (!wallpaper.loaded) show(null);
    }
    loadItems();
}

const MAX_GIF = 25 * 1024 * 1024;
const MAX_VIDEO = 100 * 1024 * 1024;

/**
 * Adds a picture and makes it the one on screen: stills are downscaled to at most 2560 px
 * WebP; a GIF or a video is kept as it is, with its first frame as the still. Returns an
 * error message, or null.
 */
async function readFrames(source: Blob, still?: Blob): Promise<ImageBitmap[]> {
    if (isVideo(source)) return videoFrames(source);
    if (source.type === "image/gif") return typeof ImageDecoder === "undefined" ? [] : gifFrames(source).catch(() => []);
    return [await createImageBitmap(still ?? source)];
}

export async function addWallpaper(file: File): Promise<string | null> {
    const gif = file.type === "image/gif";
    const video = isVideo(file);
    if (video && file.size > MAX_VIDEO) return t("video_too_big");
    if (gif && file.size > MAX_GIF) return t("gif_too_big");
    let frames: ImageBitmap[] = [];
    let bitmap: ImageBitmap | null = null;
    try {
        frames = video ? await videoFrames(file) : [];
        bitmap = frames[0] ?? (await createImageBitmap(file));
        const scale = Math.min(1, MAX / Math.max(bitmap.width, bitmap.height));
        const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
        canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const still = await canvas.convertToBlob({ type: "image/webp", quality: 0.88 });

        // a GIF whose frames can't be read is judged as the worst picture
        if (gif) frames = await readFrames(file);
        else if (!video) frames = [bitmap];
        const look = frames.length ? judge(frames) : WORST;
        const thumb = await thumbOf(bitmap);

        if (!wallpaper.loaded) await loadWallpaper();
        const id = crypto.randomUUID();
        const entry: Entry = gif || video ? { still, anim: file } : { still };
        await transact((s) => void s.put(entry, blobKey(id)));
        index.ids.push(id);
        index.looks[id] = look;
        (index.thumbs ??= {})[id] = thumb;
        index.cur = id;
        index.at = Date.now();
        writeIndex();
        show(entry);
        loadItems();
        return null;
    } catch (e) {
        if ((e as DOMException)?.name === "QuotaExceededError") return t("no_room");
        return t(video ? "video_not_read" : "not_an_image");
    } finally {
        const closed = new Set(frames);
        for (const frame of closed) frame.close();
        if (bitmap && !closed.has(bitmap)) bitmap.close();
    }
}

/** puts this picture on screen now */
export async function selectWallpaper(id: string) {
    const entry = await get(id).catch(() => undefined);
    if (!entry) return;
    index.cur = id;
    index.at = Date.now();
    writeIndex();
    show(entry);
}

/** puts the current picture this way (null: as at first) and judges anew what is now under the text */
export async function savePlace(frame: Frame | null) {
    const id = index.cur;
    if (!id) return;
    const at = frame && !isDefault(frame) ? frame : null;
    wallpaper.frame = at;
    if (at) (index.frames ??= {})[id] = at;
    else delete index.frames?.[id];
    writeIndex();
    const entry = await get(id).catch(() => undefined);
    if (!entry) return;
    let frames: ImageBitmap[] = [];
    try {
        frames = await readFrames(entry.anim ?? entry.still, entry.still);
        if (!frames.length) return;
        index.looks[id] = judge(frames, at ?? undefined);
        writeIndex();
        if (index.cur === id) wallpaper.look = index.looks[id];
    } catch {
    } finally {
        for (const f of frames) f.close();
    }
}

/** removes a picture; the returned function puts it back (for Undo) */
export async function removeWallpaper(id: string): Promise<() => Promise<void>> {
    const entry = await get(id).catch(() => undefined);
    const [look, thumb, frame] = [index.looks[id], index.thumbs?.[id], index.frames?.[id]];
    const at = index.ids.indexOf(id);
    const wasOn = index.cur === id;
    const restore = async () => {
        if (!entry || index.ids.includes(id)) return;
        await transact((s) => void s.put(entry, blobKey(id)));
        index.ids.splice(Math.min(Math.max(0, at), index.ids.length), 0, id);
        if (look) index.looks[id] = look;
        if (thumb) (index.thumbs ??= {})[id] = thumb;
        if (frame) (index.frames ??= {})[id] = frame;
        if (wasOn || !index.cur) {
            index.cur = id;
            index.at = Date.now();
            writeIndex();
            show(entry);
        } else writeIndex();
        loadItems();
    };
    await transact((s) => void s.delete(blobKey(id))).catch(() => {});
    index.ids = index.ids.filter((x) => x !== id);
    delete index.looks[id];
    delete index.thumbs?.[id];
    delete index.frames?.[id];
    if (wasOn) {
        index.cur = index.ids.length ? index.ids[Math.floor(Math.random() * index.ids.length)] : null;
        index.at = Date.now();
    }
    writeIndex();
    if (wasOn) show(index.cur ? ((await get(index.cur).catch(() => undefined)) ?? null) : null);
    loadItems();
    return restore;
}

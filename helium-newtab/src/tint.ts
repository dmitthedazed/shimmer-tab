// Single-color icons. A tint color can't simply replace an icon's pixels: YouTube would lose
// its play triangle and app icons would turn into flat squares. So we build an alpha mask per
// icon: the main body of a logo stays solid and near-white/near-black details (low saturation,
// far from the dominant lightness) become cut-outs. Opaque app icons get the reverse, iOS-style:
// a faint plate with the glyph at full strength. The mask is then filled with the tint in CSS.

const N = 192;
const cache = new Map<string, Promise<string>>();
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const NORM_SQ = 441 * 441;
const lumOf = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const rgbDist = (d: Uint8ClampedArray, o: number, bg: number[]) => {
    const dr = d[o] - bg[0], dg = d[o + 1] - bg[1], db = d[o + 2] - bg[2];
    return Math.sqrt((dr * dr + dg * dg + db * db) / NORM_SQ);
};

function load(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
    });
}

async function sampleIcon(src: string, blur = 0) {
    const img = await load(src);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = N;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.imageSmoothingQuality = "high";
    if (blur) ctx.filter = `blur(${blur}px)`;
    // same contain-fit as the <img>, so the mask lines up with the fit transform
    const w = img.naturalWidth || N;
    const h = img.naturalHeight || N;
    const k = N / Math.max(w, h);
    ctx.drawImage(img, (N - w * k) / 2, (N - h * k) / 2, w * k, h * k);
    return { canvas, ctx, image: ctx.getImageData(0, 0, N, N) };
}

/** Most common color among opaque pixels (4 bits per channel buckets, averaged); `band` px along the edge only. */
function dominantColor(d: Uint8ClampedArray, inset = 0.1, band = N): number[] {
    // skip the outer band: frames and white corners around a tile aren't its background
    const lo = Math.round(N * inset), hi = N - lo;
    const buckets = new Uint32Array(4096 * 4);
    let bestKey = -1, bestCount = 0;
    for (let y = lo; y < hi; y++) {
        let o = (y * N + lo) * 4;
        for (let x = lo; x < hi; x++, o += 4) {
            if (d[o + 3] < 200 || Math.min(x, y, N - 1 - x, N - 1 - y) > band) continue;
            const key = (((d[o] >> 4) << 8) | ((d[o + 1] >> 4) << 4) | (d[o + 2] >> 4)) << 2;
            buckets[key] += d[o];
            buckets[key + 1] += d[o + 1];
            buckets[key + 2] += d[o + 2];
            const c = ++buckets[key + 3];
            if (c > bestCount) {
                bestCount = c;
                bestKey = key;
            }
        }
    }
    return bestKey < 0
        ? [255, 255, 255]
        : [buckets[bestKey] / bestCount, buckets[bestKey + 1] / bestCount, buckets[bestKey + 2] / bestCount];
}

/**
 * The background of an opaque icon, or null when it has none: a tile split into colors
 * (Microsoft's four squares) is all artwork.
 */
function background(d: Uint8ClampedArray): number[] | null {
    const share = (bg: number[], lo: number, hi: number, ring = false) => {
        let near = 0, all = 0;
        for (let y = lo; y < hi; y++) {
            for (let x = lo; x < hi; x++) {
                // the ring is a thin band along the edge
                if (ring && Math.min(x, y, N - 1 - x, N - 1 - y) > N * 0.06) continue;
                const o = (y * N + x) * 4;
                if (d[o + 3] < 200) continue;
                all++;
                if (rgbDist(d, o, bg) < 0.16) near++;
            }
        }
        return all ? near / all : 0;
    };
    const main = dominantColor(d);
    // a colored frame around a white middle (npm) is the background, a black outline (Notion) or a dark
    // texture (Steam) isn't
    const edge = dominantColor(d, 0.03, N * 0.06);
    const sat = (Math.max(...edge) - Math.min(...edge)) / Math.max(1, ...edge);
    if (sat > 0.5 && Math.max(...edge) > 90 && share(edge, Math.round(N * 0.03), Math.round(N * 0.97), true) > 0.9) return edge;
    return share(main, 0, N) >= 0.4 ? main : null;
}

function dilate(src: Float32Array): Float32Array {
    const out = new Float32Array(src.length);
    for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
            let m = 0;
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    const xx = x + dx, yy = y + dy;
                    if (xx >= 0 && yy >= 0 && xx < N && yy < N) m = Math.max(m, src[yy * N + xx]);
                }
            }
            out[y * N + x] = m;
        }
    }
    return out;
}

/**
 * How far each pixel is from the logo's body becomes how much of it is cut out. Measured against
 * the strongest detail of this icon: a white plane on light blue (Telegram) is cut as cleanly as
 * a white one on black, not left half gray.
 */
function cutDetails(details: Float32Array, alphas: Float32Array) {
    const hist = new Uint32Array(101);
    let total = 0;
    for (let i = 0; i < details.length; i++) {
        if (alphas[i] < 0.9) continue;
        hist[Math.round(clamp(details[i]) * 100)]++;
        total++;
    }
    // the strongest contrast that is more than a few stray pixels
    let top = 100;
    for (let seen = 0; top > 0 && (seen += hist[top]) < total * 0.01; ) top--;
    const max = top / 100;
    let between = 0;
    for (let b = Math.ceil(max * 35); b < max * 65; b++) between += hist[b];
    // flat artwork; in a gradient a hard cut would draw a line that isn't there
    const flat = max >= 0.35 && between < total * 0.15;
    for (let i = 0; i < details.length; i++)
        details[i] = flat ? clamp((details[i] / max - 0.35) / 0.3) : clamp((details[i] - 0.3) / 0.3);
}

async function build(src: string, opaque: boolean): Promise<string> {
    // the browser's own favicon is 16 or 32 px drawn large: the steps between its pixels are
    // smoothed away and the edge made sharp again, instead of a blurred shape in one color
    const small = !src.startsWith("data:");
    const { canvas, ctx, image } = await sampleIcon(src, small ? 4 : 0);
    const d = image.data;
    const hard = (v: number, at = 0.5) => (small ? clamp((v - at) / 0.24 + 0.5) : v);

    const pixels = N * N;
    const hist = new Uint32Array(256);
    let opaqueCount = 0;
    for (let i = 0; i < pixels; i++) {
        const o = i * 4;
        if (d[o + 3] <= 128) continue;
        hist[Math.min(255, Math.max(0, lumOf(d[o], d[o + 1], d[o + 2]) | 0))]++;
        opaqueCount++;
    }
    let dominant = 0;
    if (opaqueCount) {
        const target = opaqueCount >> 1;
        let acc = 0;
        for (let b = 0; b < 256; b++) {
            acc += hist[b];
            if (acc > target) {
                dominant = b / 255;
                break;
            }
        }
    }

    const bg = opaque ? background(d) : null;
    const plate = !!bg;

    const details = new Float32Array(pixels);
    const alphas = new Float32Array(pixels);
    for (let i = 0; i < pixels; i++) {
        const o = i * 4;
        const a = d[o + 3] / 255;
        let detail: number;
        if (bg) {
            // the glyph is anything that differs from the background color
            detail = clamp((rgbDist(d, o, bg) - 0.12) / 0.2);
        } else {
            // near-white/near-black details on a logo body become cut-outs
            const r = d[o] / 255, g = d[o + 1] / 255, b = d[o + 2] / 255;
            const max = Math.max(r, g, b), min = Math.min(r, g, b);
            const sat = max === 0 ? 0 : (max - min) / max;
            detail = Math.abs(lumOf(r, g, b) - dominant) * clamp(1 - sat * 2.5);
        }
        details[i] = detail;
        alphas[i] = hard(a, 0.38);
    }

    if (!bg) cutDetails(details, alphas);

    // some app icons cut their glyph out of the tile (LinkedIn's "in"): holes inside
    // the tile are glyph too; the rounded corners outside it get clipped by CSS
    if (plate) {
        let x0 = N, y0 = N, x1 = -1, y1 = -1;
        for (let i = 0; i < N * N; i++) {
            if (alphas[i] < 0.5) continue;
            const x = i % N, y = Math.floor(i / N);
            x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        }
        const m = Math.round(N * 0.12); // stay clear of the corner rounding
        for (let i = 0; i < N * N; i++) {
            const x = i % N, y = Math.floor(i / N);
            const inside = x > x0 + m && x < x1 - m && y > y0 + m && y < y1 - m;
            if (inside && alphas[i] < 0.5) {
                details[i] = 1 - alphas[i] * 2;
                alphas[i] = 1;
            }
        }
    }

    if (small) for (let i = 0; i < pixels; i++) details[i] = hard(details[i]);

    // thin glyphs (Wikipedia's serif W) wash out at icon size: thicken them by a pixel
    const glyph = plate && !small ? dilate(details) : details;
    for (let i = 0; i < N * N; i++) {
        const strength = plate ? 0.22 + 0.78 * glyph[i] : 1 - 0.88 * glyph[i];
        d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255;
        d[i * 4 + 3] = Math.round(255 * alphas[i] * strength);
    }
    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL("image/webp", 0.92);
}

// Masks are kept in localStorage too, so a new tab paints icons already tinted instead of
// showing the colored ones for a moment while the masks are rebuilt.
const STORE = "tint-mask3:";
const fingerprint = (key: string) => {
    let h = 5381;
    for (let i = 0; i < key.length; i++) h = ((h << 5) + h + key.charCodeAt(i)) | 0;
    return `${STORE}${(h >>> 0).toString(36)}.${key.length}`;
};
const maskKey = (src: string, opaque: boolean) => `${opaque ? 1 : 0}${src}`;

// localStorage is shared with the settings mirror, weather and icon caches: only the masks of
// the last MAX_STORED icons are kept (oldest out first), and masks of earlier builds go
const MAX_STORED = 160;
const INDEX = "tint-mask-index3";
function remember(storeKey: string, mask: string) {
    try {
        const raw = localStorage.getItem(INDEX);
        let keys: string[] = JSON.parse(raw ?? "null") ?? [];
        if (!Array.isArray(keys)) keys = [];
        if (!raw) {
            // first run with an index: drop whatever an older build left behind
            for (const k of Object.keys(localStorage))
                if (k.startsWith("tint-mask") && k !== INDEX) localStorage.removeItem(k);
        }
        keys = keys.filter((k) => k !== storeKey);
        keys.push(storeKey);
        while (keys.length > MAX_STORED) localStorage.removeItem(keys.shift()!);
        localStorage.setItem(INDEX, JSON.stringify(keys));
        localStorage.setItem(storeKey, mask);
    } catch {} // full: it is rebuilt next time
}

const syncMaskMemo = new Map<string, string>();
/** the mask if a previous tab already built it: synchronous, for the first frame */
export function cachedMask(src: string, opaque: boolean): string {
    const key = maskKey(src, opaque);
    const hit = syncMaskMemo.get(key);
    if (hit !== undefined) return hit;
    try {
        const val = localStorage.getItem(fingerprint(key)) ?? "";
        syncMaskMemo.set(key, val);
        return val;
    } catch {
        return "";
    }
}

/** Alpha mask (data URL) for tinting an icon. */
export function tintMask(src: string, opaque: boolean) {
    const key = maskKey(src, opaque);
    let mask = cache.get(key);
    if (!mask) {
        mask = build(src, opaque);
        cache.set(key, mask);
        mask.then(
            (m) => {
                syncMaskMemo.set(key, m);
                remember(fingerprint(key), m);
            },
            () => cache.delete(key),
        );
    }
    return mask;
}

// White app icons (Wikipedia, Arch) glare as bright tiles on a dark container plate.
// There we drop their white background and show just the artwork, like any logo.
const knockouts = new Map<string, Promise<string | null>>();

async function buildKnockout(src: string): Promise<string | null> {
    const { canvas, ctx, image } = await sampleIcon(src);
    const d = image.data;
    const bg = dominantColor(d);
    if (lumOf(bg[0], bg[1], bg[2]) / 255 < 0.85) return null; // only near-white backgrounds
    let sum = 0, weight = 0;
    for (let i = 0; i < d.length; i += 4) {
        d[i + 3] = Math.round(d[i + 3] * clamp((rgbDist(d, i, bg) - 0.06) / 0.18));
        const a = d[i + 3] / 255;
        sum += a * (lumOf(d[i], d[i + 1], d[i + 2]) / 255);
        weight += a;
    }
    // black artwork (Wikipedia's W, Notion's N) would vanish on the dark plate: make it light
    if (weight && sum / weight < 0.35) {
        for (let i = 0; i < d.length; i += 4) {
            d[i] = 0xe3; d[i + 1] = 0xe6; d[i + 2] = 0xf2;
        }
    }
    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL("image/png");
}

/** The icon without its near-white background, or null if it doesn't have one. */
export function knockout(src: string) {
    let result = knockouts.get(src);
    if (!result) {
        result = buildKnockout(src).catch(() => null);
        knockouts.set(src, result);
    }
    return result;
}

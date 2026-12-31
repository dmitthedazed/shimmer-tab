// Motion borrowed from Prism: its Tooltip scales in from 0.8 with a fade in 0.15s,
// its CopyIcon swaps icons by scaling them, buttons press to 0.97 in 0.2s.
import { tick } from "svelte";
import { flip as svelteFlip } from "svelte/animate";
import { fade as svelteFade, slide as svelteSlide } from "svelte/transition";

const reduced = typeof window !== "undefined" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
/** True when the OS asks for reduced motion. */
export const reducedMotion = () => !!reduced?.matches;

/** Speed mode (Settings → Layout and effects, data-fx set by App.svelte): no motion at all. */
export const speed = () => typeof document !== "undefined" && document.documentElement.dataset.fx === "performance";
/** no movement: Speed mode or the system's reduced motion */
export const still = () => speed() || reducedMotion();

const NONE = { duration: 0 };

// Animation speed (Settings → Layout and effects): every duration and delay is multiplied by
// `k`, 1 / speed, and the wallpapers' own motion runs 1 / k as fast. CSS reads it as
// --motion (the star drift too); the shimmer and the weather sky (patched Prism and
// atmosphere, see patches/) as globalThis.__shimmerMotion. Both are set here so a new tab
// mounts at the right speed.
export const SPEEDS = [0.5, 0.75, 1, 1.5, 2] as const;
let k = 1;
export function setMotionSpeed(speed: number) {
    k = 1 / (SPEEDS.includes(speed as (typeof SPEEDS)[number]) ? speed : 1);
    if (typeof document !== "undefined") document.documentElement.style.setProperty("--motion", String(k));
    (globalThis as { __shimmerMotion?: number }).__shimmerMotion = k;
}
/** a duration (or delay) in ms at the chosen animation speed */
export const ms = (n: number) => n * k;

type Timing = { duration?: number | ((d: number) => number); delay?: number };

/** the same params at the chosen speed; `fallback` is the Svelte function's own default */
function scale<P extends Timing>(params: P | undefined, fallback: Timing["duration"]): P {
    const d = params?.duration ?? fallback;
    return {
        ...params,
        duration: typeof d === "function" ? (x: number) => ms(d(x)) : ms(d ?? 0),
        delay: ms(params?.delay ?? 0),
    } as P;
}

// Unified smooth exponential-out easing (matches --ease-out in lock.css)
const sampleBezier = (p1: number, p2: number, s: number) =>
    3 * (1 - s) * (1 - s) * s * p1 + 3 * (1 - s) * s * s * p2 + s * s * s;
const bezier = (x1: number, y1: number, x2: number, y2: number) => (t: number) => {
    if (t <= 0 || t >= 1) return t;
    let lo = 0, hi = 1, u = t;
    for (let i = 0; i < 8; i++) {
        u = (lo + hi) / 2;
        if (sampleBezier(x1, x2, u) < t) lo = u;
        else hi = u;
    }
    return sampleBezier(y1, y2, u);
};
export const easeOut = bezier(0.22, 1, 0.36, 1);

export const flip: typeof svelteFlip = (node, rects, params) =>
    still() ? NONE : svelteFlip(node, rects, { easing: easeOut, ...scale(params, (d) => Math.sqrt(d) * 120) });
export const fade: typeof svelteFade = (node, params) => (still() ? NONE : svelteFade(node, scale(params, 300)));
export const slide: typeof svelteSlide = (node, params) =>
    still() ? NONE : svelteSlide(node, { easing: easeOut, ...scale(params, 300) });

type PopParams = { duration?: number; outDuration?: number; from?: number; y?: number };

/**
 * Helium Prism appear/disappear with open/close asymmetry: opening invites, closing
 * gets out of the way faster with half the travel. Uses `transform` (not `translate`)
 * so it composes cleanly with centered dialogs using `translate: -50% -50%`.
 * With reduced motion it degrades to a pure opacity fade; in Speed mode nothing runs.
 */
export function pop(
    _node: Element,
    { duration = 180, outDuration, from = 0.84, y = 0 }: PopParams = {},
    options?: { direction?: "in" | "out" | "both" },
) {
    if (speed()) return NONE;
    const make = (closing: boolean) => {
        const s = reduced?.matches ? 1 : closing ? Math.min(1, from + (1 - from) * 0.4) : from;
        const dy = reduced?.matches ? 0 : closing ? y * 0.5 : y;
        const d = closing ? (outDuration ?? Math.round(duration * 0.68)) : duration;
        return {
            duration: ms(d),
            easing: easeOut,
            css: (t: number) => {
                const p = 1 - t;
                const scaleVal = s + (1 - s) * t;
                const transform =
                    s !== 1 && dy
                        ? `transform: translate3d(0, ${(dy * p).toFixed(2)}px, 0) scale(${scaleVal.toFixed(4)});`
                        : s !== 1
                          ? `transform: scale(${scaleVal.toFixed(4)});`
                          : dy
                            ? `transform: translate3d(0, ${(dy * p).toFixed(2)}px, 0);`
                            : "";
                return `opacity: ${t};${transform}`;
            },
        };
    };
    if (options?.direction === "in" || options?.direction === "out") return make(options.direction === "out");
    return (({ direction }: { direction: "in" | "out" }) => make(direction === "out")) as unknown as ReturnType<typeof make>;
}

/** Floating panel / dialog / toast surface entrance and quicker exit. */
export const panelPop = (node: Element, params: PopParams = {}, options?: { direction?: "in" | "out" | "both" }) =>
    pop(node, { from: 0.96, y: 8, duration: 220, outDuration: 140, ...params }, options);

/** Anchored dropdown / menu / autocomplete list (pass negative `y` to drop down, positive to rise up). */
export const menuPop = (node: Element, params: PopParams = {}, options?: { direction?: "in" | "out" | "both" }) =>
    pop(node, { from: 0.97, y: -5, duration: 180, outDuration: 120, ...params }, options);

/** A settings row (or a group of them) opening up in its list: height and fade, synced with panel morph. */
export function grow(node: Element, { duration = 220 } = {}) {
    if (still()) return NONE;
    const h = (node as HTMLElement).offsetHeight;
    return {
        duration: ms(duration),
        easing: easeOut,
        // the list's 2px gap comes and goes with it
        css: (t: number) => `overflow: hidden; height: ${t * h}px; opacity: ${t}; margin-top: ${(t - 1) * 2}px;`,
    };
}

/**
 * Svelte attachment that feathers the top/bottom edges of a scrollable container only
 * while content actually extends beyond that edge (zero visual cost when everything fits).
 */
export function scrollFade(node: HTMLElement) {
    node.setAttribute("data-scroll-fade", "");
    const MAX = 28;
    let raf = 0;
    let lastTop = -1;
    let lastBottom = -1;
    const update = () => {
        raf = 0;
        const top = Math.round(Math.min(MAX, Math.max(0, node.scrollTop)) * 2) / 2;
        const rest = node.scrollHeight - node.clientHeight - node.scrollTop;
        const bottom = Math.round(Math.min(MAX, Math.max(0, rest)) * 2) / 2;
        if (top !== lastTop) {
            lastTop = top;
            node.style.setProperty("--fade-top", `${top}px`);
        }
        if (bottom !== lastBottom) {
            lastBottom = bottom;
            node.style.setProperty("--fade-bottom", `${bottom}px`);
        }
    };
    const schedule = () => {
        if (!raf) raf = requestAnimationFrame(update);
    };
    let observedChild: Element | null = null;
    const watchChild = () => {
        const next = node.firstElementChild;
        if (next === observedChild) return;
        if (observedChild) ro.unobserve(observedChild);
        observedChild = next;
        if (next) ro.observe(next);
    };
    const ro = new ResizeObserver(schedule);
    const mo = new MutationObserver(() => {
        watchChild();
        schedule();
    });
    ro.observe(node);
    watchChild();
    mo.observe(node, { childList: true, subtree: true });
    node.addEventListener("scroll", schedule, { passive: true });
    update();
    return () => {
        if (raf) cancelAnimationFrame(raf);
        ro.disconnect();
        mo.disconnect();
        node.removeEventListener("scroll", schedule);
    };
}

// Background switch: the new wallpaper flows into the old one (see `reveal`), while the
// old one sinks back (slight zoom and dim) underneath.
let origin: { x: number; y: number } | null = null;
if (typeof window !== "undefined") {
    window.addEventListener("pointerdown", (e) => (origin = { x: e.clientX, y: e.clientY }), true);
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Liquid flow: a smooth noise field (biased by distance from the click) is thresholded
// a bit further every frame, so the new wallpaper seeps through in growing, merging
// blobs with soft edges until it fills the screen. The mask is tiny (W×H) and the browser
// upscales it smoothly, which is what makes the edges look fluid.
const MW = 64;
const MH = 40;

function fbm(w: number, h: number, seed: number) {
    const iseed = (seed * 1000) | 0;
    // fast integer hash for three-octave value noise (no Math.sin per sample)
    const rand = (x: number, y: number) => {
        let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(iseed, 1442695041);
        n = Math.imul(n ^ (n >>> 13), 1274126177);
        return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    };
    const smooth = (t: number) => t * t * (3 - 2 * t);
    const noise = (x: number, y: number) => {
        const xi = Math.floor(x), yi = Math.floor(y);
        const xf = smooth(x - xi), yf = smooth(y - yi);
        const a = rand(xi, yi), b = rand(xi + 1, yi), c = rand(xi, yi + 1), d = rand(xi + 1, yi + 1);
        return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
    };
    const out = new Float32Array(w * h);
    const scale = 96 / w; // keep the same visual blob frequency at smaller mask resolution
    for (let y = 0; y < h; y++) {
        const sy = y * scale;
        for (let x = 0; x < w; x++) {
            const sx = x * scale;
            let v = 0, amp = 0.55, f = 1 / 14;
            for (let o = 0; o < 3; o++) {
                v += amp * noise(sx * f, sy * f);
                amp *= 0.5;
                f *= 2;
            }
            out[y * w + x] = v;
        }
    }
    return out;
}

/** Shared 1× DPR viewport canvas loop with phase-locked fps stepping and hidden-tab pause. */
export function canvasLoop(
    canvas: HTMLCanvasElement,
    getFps: () => number,
    onDraw: (w: number, h: number, clockSec: number, resized: boolean) => void,
) {
    let w = 0, h = 0, raf = 0, last = 0, drawn = -1, clock = 0;
    const paint = (resized: boolean) => onDraw(w, h, clock, resized);
    const tick = (now: number) => {
        if (document.hidden) {
            raf = 0;
            return;
        }
        raf = requestAnimationFrame(tick);
        const step = Math.floor((now * Math.max(1, getFps())) / 1000);
        if (step === drawn) return;
        drawn = step;
        const dt = last ? Math.min(200, now - last) / 1000 : 0;
        last = now;
        clock += dt / k;
        paint(false);
    };
    const run = () => {
        cancelAnimationFrame(raf);
        raf = 0;
        last = 0;
        if (!document.hidden) raf = requestAnimationFrame(tick);
    };
    const resize = () => {
        canvas.width = w = Math.max(1, innerWidth);
        canvas.height = h = Math.max(1, innerHeight);
        paint(true);
    };
    resize();
    run();
    addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", run);
    return {
        redraw: () => paint(false),
        stop() {
            cancelAnimationFrame(raf);
            removeEventListener("resize", resize);
            document.removeEventListener("visibilitychange", run);
        },
    };
}

function maskTransition(
    el: HTMLElement,
    cw: number,
    ch: number,
    duration: number,
    easing: ((t: number) => number) | undefined,
    render: (t: number, data: Uint8ClampedArray) => void,
) {
    const canvas = document.createElement("canvas");
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext("2d")!;
    const image = ctx.createImageData(cw, ch);
    const data = image.data;
    let lastT = -1;

    const frame = (t: number) => {
        if (t !== 0 && t !== 1 && Math.abs(t - lastT) < 0.016) return;
        lastT = t;
        render(t, data);
        ctx.putImageData(image, 0, 0);
        el.style.maskImage = `url(${canvas.toDataURL()})`;
    };

    el.style.zIndex = "1";
    el.style.maskSize = "100% 100%";
    el.style.maskRepeat = "no-repeat";
    frame(0);
    return {
        duration: ms(duration),
        ...(easing && { easing }),
        tick: (t: number) => {
            frame(t);
            if (t === 1) {
                el.style.maskImage = "";
                el.style.maskSize = "";
                el.style.maskRepeat = "";
                el.style.zIndex = "";
            }
        },
    };
}

export function reveal(node: Element, { duration = 1100 } = {}) {
    if (still()) return NONE;
    const { innerWidth: w, innerHeight: h } = window;
    const { x, y } = origin ?? { x: w / 2, y: h / 2 };
    const size = MW * MH;
    const noise = fbm(MW, MH, Math.random() * 1000);
    // where each mask cell starts to fill: mostly noise, nearer the click goes first
    const far = Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
    const start = new Float32Array(size);
    for (let j = 0; j < MH; j++) {
        const py = ((j + 0.5) / MH) * h - y;
        for (let i = 0; i < MW; i++) {
            const d = Math.hypot(((i + 0.5) / MW) * w - x, py) / far;
            start[j * MW + i] = 0.55 * noise[j * MW + i] + 0.45 * d;
        }
    }
    const soft = 0.12;
    const invSoft = 1 / soft;
    return maskTransition(node as HTMLElement, MW, MH, duration, easeInOut, (t, data) => {
        // threshold sweeps past the whole field (start values span roughly 0..1)
        const edge = -soft + t * (1 + 2 * soft);
        for (let k = 0; k < size; k++) {
            const a = Math.min(1, Math.max(0, (edge - start[k]) * invSoft));
            data[k * 4 + 3] = (255 * a * a * (3 - 2 * a)) | 0;
        }
    });
}

const FROZEN = [
    "--background",
    "--bg-surface",
    "--bg-gradient-start",
    "--bg-gradient-end",
    "--helium-elevated",
    "--stars-top",
    "--stars-bottom",
    "--star-color",
];

export function recede(node: Element, { duration = 1100 } = {}) {
    if (still()) return NONE;
    // keep the old wallpaper's own colors while the page recolors around it: the shimmer
    // re-reads these variables as it draws, so pin them on the layer it lives in
    const el = node as HTMLElement;
    const style = getComputedStyle(el);
    el.style.backgroundColor = style.backgroundColor;
    for (const name of FROZEN) {
        const value = style.getPropertyValue(name);
        if (value) el.style.setProperty(name, value);
    }
    return {
        duration: ms(duration),
        easing: easeInOut,
        // t runs 1 → 0 on the way out; stays opaque so nothing muddy shows through
        css: (t: number) => `z-index: 0; scale: ${1 + (1 - t) * 0.04};`,
    };
}

/**
 * Crossfades the whole page into whatever `update` changes (a new color palette) using the
 * View Transitions API; falls back to an instant change.
 */
export async function morphPage(update: () => unknown) {
    if (!document.startViewTransition || still()) return update();
    const morph = document.startViewTransition(async () => {
        await update();
        await tick();
    });
    // a second change right after skips the first one's animation: nothing to report
    morph.ready.catch(() => {});
    await morph.finished;
}

// Stars → shimmer: the shimmer's stripes punch down from the top, one per shimmer stripe
// (same ~110px width), staggered from the center outward like the shimmer's own intro.
const STRIPE_TARGET = 110;

export function drop(node: Element, { duration = 1000 } = {}) {
    if (still()) return NONE;
    const count = Math.max(1, Math.round(window.innerWidth / STRIPE_TARGET));
    const PX = 4; // compact mask (4px/stripe × 48px high ≈ 5× fewer pixels than 8×120)
    const MH2 = 48;
    const cw = count * PX;
    const center = (count - 1) / 2;
    const maxDelay = Math.ceil(center) || 1;
    const fall = 0.55; // share of the duration one stripe takes to reach the bottom
    const soft = 0.18; // soft leading edge, share of the height
    const invSoft = 1 / soft;
    const ease = (t: number) => 1 - Math.pow(1 - t, 3);
    const delays = Array.from({ length: count }, (_, s) => (Math.abs(s - center) / maxDelay) * (1 - fall));
    return maskTransition(node as HTMLElement, cw, MH2, duration, undefined, (t, data) => {
        for (let s = 0; s < count; s++) {
            const front = ease(Math.min(1, Math.max(0, (t - delays[s]) / fall))) * (1 + soft);
            const x0 = s * PX;
            for (let y = 0; y < MH2; y++) {
                const v = (255 * Math.min(1, Math.max(0, (front - y / MH2) * invSoft))) | 0;
                let row = (y * cw + x0) * 4 + 3;
                for (let k = 0; k < PX; k++, row += 4) data[row] = v;
            }
        }
    });
}

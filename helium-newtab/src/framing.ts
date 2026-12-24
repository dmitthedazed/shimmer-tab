// How a picture sits in the window. By default it covers it, centered; a frame of its own
// (WallpaperAdjust.svelte) moves and resizes it. public/boot.js repeats this for the first frame.

/** `x`, `y`: which part shows, 0–1 like object-position. `zoom`: 0 the whole picture, 1 fills
 * the window, up to MAX_ZOOM times that. `r`: the picture's width / height. */
export type Frame = { x: number; y: number; zoom: number; r: number };
export const MAX_ZOOM = 3;

export const isDefault = (f: Frame) => f.zoom === 1 && f.x === 0.5 && f.y === 0.5;

/** where the picture goes in a `W` × `H` window */
export function place({ x, y, zoom, r }: Frame, W: number, H: number) {
    const whole = Math.min(W, H * r);
    const cover = Math.max(W, H * r);
    const w = (whole + (cover - whole) * Math.min(1, zoom)) * Math.max(1, zoom);
    const h = w / r;
    return { w, h, left: (W - w) * x, top: (H - h) * y };
}

/** the same in CSS, so it follows the window by itself */
export function frameStyle({ x, y, zoom, r }: Frame) {
    const part = Math.min(1, zoom);
    const w = `calc((min(100vw, 100vh * ${r}) * ${1 - part} + max(100vw, 100vh * ${r}) * ${part}) * ${Math.max(1, zoom)})`;
    return `--w: ${w}; width: var(--w); height: calc(var(--w) / ${r}); left: calc((100vw - var(--w)) * ${x}); top: calc((100vh - var(--w) / ${r}) * ${y});`;
}

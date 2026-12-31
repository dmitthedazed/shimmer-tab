// Smoothed pointer position for cursor-reactive backgrounds, exposed as CSS variables
// (--mx/--my in -1..1 from the center) only on subscribed elements rather than :root, so
// moving the cursor never forces a full-page style recalculation or wakes unrelated observers.
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
const fine = window.matchMedia("(pointer: fine)");

let tx = innerWidth / 2, ty = innerHeight / 2;
let x = tx, y = ty;
let frame = 0;
const targets = new Set<HTMLElement>();

let lastMx = "", lastMy = "";

function norm(px: number, py: number): [string, string] {
    return [((px / (innerWidth || 1)) * 2 - 1).toFixed(4), ((py / (innerHeight || 1)) * 2 - 1).toFixed(4)];
}

function applyVars(el: HTMLElement, mx: string, my: string) {
    el.style.setProperty("--mx", mx);
    el.style.setProperty("--my", my);
}

/** Subscribes an element to smoothed --mx/--my pointer parallax; returns its release. */
export function trackPointer(el: HTMLElement) {
    targets.add(el);
    applyVars(el, ...norm(x, y));
    return () => {
        targets.delete(el);
        if (!targets.size && frame) {
            cancelAnimationFrame(frame);
            frame = 0;
        }
    };
}

function step() {
    if (!targets.size || document.hidden) {
        frame = 0;
        return;
    }
    x += (tx - x) * 0.08;
    y += (ty - y) * 0.08;
    const [mx, my] = norm(x, y);
    if (mx !== lastMx || my !== lastMy) {
        lastMx = mx;
        lastMy = my;
        for (const el of targets) applyVars(el, mx, my);
    }
    frame = Math.abs(tx - x) + Math.abs(ty - y) > 0.3 ? requestAnimationFrame(step) : 0;
}

window.addEventListener(
    "pointermove",
    (e) => {
        if (!targets.size || document.hidden || reduce.matches || !fine.matches || e.pointerType === "touch") return;
        tx = e.clientX;
        ty = e.clientY;
        if (!frame) frame = requestAnimationFrame(step);
    },
    { passive: true },
);

document.addEventListener("visibilitychange", () => {
    if (document.hidden && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
    }
});

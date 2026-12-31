<script lang="ts">
    // Snow that settles on the search bar (New Year days, see season.ts). Flakes land on its top
    // edge and pile up; the cursor sweeps them along and off. The pile is kept between tabs and
    // grows while none is open, so a new tab doesn't start bare. Nothing is drawn once it is
    // full and still.
    import { onMount } from "svelte";
    import { readLs, writeLs } from "./db";
    import { fade } from "./motion";

    type Props = { /** the page is nearly white: greyer snow */ pale?: boolean };
    let { pale = false }: Props = $props();

    let canvas: HTMLCanvasElement;
    let recolor: (() => void) | undefined;

    $effect(() => {
        void pale;
        recolor?.();
    });

    const KEY = "snow-pile";
    const SIDE = 40, ABOVE = 56, UNDER = 40; // room around the bar for what falls
    const COL = 3; // px per column of the pile
    const MAX = 12; // px, how deep it gets
    const REFILL = 10 * 60e3; // from bare to full while no tab is open
    const BRUSH = 15; // px around the cursor
    const GRAVITY = 520;

    type Bit = { x: number; y: number; vx: number; vy: number; r: number; age: number };

    onMount(() => {
        const ctx = canvas.getContext("2d")!;
        const bar = canvas.parentElement!.querySelector<HTMLElement>(".input-field")!;
        let w = 0, barH = 0, radius = 0;
        let pile: number[] = [];
        let smoothA = new Float32Array(0);
        let smoothB = new Float32Array(0);
        let flakes: Bit[] = []; // on their way down to the bar
        let crumbs: Bit[] = []; // swept off it
        let frame = 0, last = 0, nextFlake = 0;
        let fillColor = "#eef2fa";
        let edgeColor = "transparent";
        let dirty = true;
        let barRect: DOMRect | null = null;
        let rectDirty = true;
        let rectAt = 0;

        function readColors() {
            const style = getComputedStyle(canvas);
            fillColor = style.color;
            edgeColor = style.getPropertyValue("--edge").trim() || "transparent";
            dirty = true;
            wake();
        }
        const refreshRect = () => {
            rectDirty = true;
        };

        /** how deep the snow may get at a column: drifts, thin towards the round corners */
        const limit = (i: number) => {
            const x = (i + 0.5) * COL;
            const edge = Math.min(1, Math.max(0, (Math.min(x, pile.length * COL - x) - 4) / 70));
            const drift = 0.72 + 0.17 * Math.sin(x * 0.019 + 1) + 0.11 * Math.sin(x * 0.047 + 4);
            return MAX * drift * Math.sin((edge * Math.PI) / 2) ** 0.8;
        };
        /** the bar's own top edge at x, down along its corners */
        const ground = (x: number) => {
            const d = radius - Math.min(x, w - x);
            return d > 0 ? radius - Math.sqrt(Math.max(0, radius * radius - d * d)) : 0;
        };

        const resample = (from: number[], n: number) =>
            Array.from({ length: n }, (_, i) => {
                const at = (i / Math.max(1, n - 1)) * (from.length - 1), a = Math.floor(at);
                return from[a] + ((from[a + 1] ?? from[a]) - from[a]) * (at - a);
            });

        function restore(n: number) {
            const wave = [0.021, 0.047, 0.11].map((f) => [f, Math.random() * 7]);
            const bumps = (i: number) => 1 + wave.reduce((s, [f, p]) => s + Math.sin(i * f * COL + p) * 0.14, 0);
            let saved: number[] | null = null, grown = 0.5;
            try {
                const s = JSON.parse(readLs(KEY) ?? "null");
                if (Array.isArray(s?.h) && s.h.length > 1 && s.h.every(Number.isFinite)) {
                    saved = resample(s.h, n);
                    grown = Math.min(1, Math.max(0, Date.now() - s.at) / REFILL);
                }
            } catch {}
            pile = Array.from({ length: n }, (_, i) => Math.max(0, Math.min(limit(i), (saved?.[i] ?? 0) + MAX * grown * bumps(i))));
        }

        function save() {
            if (!pile.length) return;
            writeLs(KEY, JSON.stringify({ at: Date.now(), h: resample(pile, 100).map((v) => Math.round(v * 10) / 10) }));
        }

        function resize() {
            refreshRect();
            const nw = bar.offsetWidth, nh = bar.offsetHeight;
            if (!nw || !nh || (nw === w && nh === barH)) return;
            w = nw;
            barH = nh;
            radius = Math.min(parseFloat(getComputedStyle(bar).borderTopLeftRadius) || 0, barH / 2);
            const dpr = Math.min(devicePixelRatio || 1, 1.5);
            canvas.width = Math.round((w + SIDE * 2) * dpr);
            canvas.height = Math.round((ABOVE + barH + UNDER) * dpr);
            canvas.style.width = `${w + SIDE * 2}px`;
            canvas.style.height = `${ABOVE + barH + UNDER}px`;
            ctx.setTransform(dpr, 0, 0, dpr, SIDE * dpr, ABOVE * dpr); // 0,0 is the bar's corner
            const n = Math.round(w / COL);
            if (pile.length) pile = resample(pile, n);
            else restore(n);
            smoothA = new Float32Array(n);
            smoothB = new Float32Array(n);
            readColors();
            dirty = true;
            draw();
            wake();
        }

        const full = () => pile.every((h, i) => h >= limit(i) * 0.85);

        /** steep sides slump; true while something moved */
        function settle() {
            let moved = false;
            for (let i = 1; i < pile.length; i++) {
                const d = pile[i] - pile[i - 1];
                if (Math.abs(d) <= 1.6) continue;
                const slip = (Math.abs(d) - 1.6) * 0.25 * Math.sign(d);
                pile[i] -= slip;
                pile[i - 1] += slip;
                if (Math.abs(slip) > 0.05) moved = true;
            }
            return moved;
        }

        function land(x: number) {
            const c = Math.round(x / COL);
            for (let k = -3; k <= 3; k++) {
                const i = c + k;
                if (i >= 0 && i < pile.length) pile[i] = Math.max(pile[i], Math.min(limit(i), pile[i] + 0.9 * Math.exp((-k * k) / 3)));
            }
        }

        function crumble(x: number, amount: number, vx: number) {
            for (let n = Math.min(4, amount * 0.35 + Math.random()); n >= 1 && crumbs.length < 160; n--)
                crumbs.push({
                    x: x + (Math.random() - 0.5) * 8,
                    y: ground(x) - Math.random() * 7,
                    vx: vx * (0.25 + Math.random() * 0.5) + (Math.random() - 0.5) * 50,
                    vy: -30 - Math.random() * 90,
                    r: 0.8 + Math.random() * 1.5,
                    age: 0,
                });
        }

        /** the cursor went from x0 to x1 along the top edge, at `v` px a second */
        function sweep(x0: number, x1: number, v: number) {
            const dir = Math.sign(x1 - x0);
            const from = Math.max(0, Math.floor((Math.min(x0, x1) - BRUSH) / COL));
            const to = Math.min(pile.length - 1, Math.ceil((Math.max(x0, x1) + BRUSH) / COL));
            let taken = 0;
            for (let i = from; i <= to; i++) {
                if (pile[i] < 0.2) continue;
                const cut = pile[i] * 0.85;
                pile[i] -= cut;
                taken += cut;
                crumble(i * COL, cut, v);
            }
            if (!dir || !taken) return;
            // the rest is pushed ahead of the cursor, and off the end of the bar
            let push = taken * 0.4;
            for (let i = dir > 0 ? to + 1 : from - 1; push > 0.1 && i >= 0 && i < pile.length; i += dir) {
                const add = Math.min(push, Math.max(0, limit(i) * 1.5 - pile[i]), 3);
                pile[i] += add;
                push -= add;
            }
        }

        function draw() {
            dirty = false;
            ctx.clearRect(-SIDE, -ABOVE, w + SIDE * 2, ABOVE + barH + UNDER);
            ctx.fillStyle = fillColor;
            const n = pile.length;
            if (!n) return;
            // drawn a little smoother than it is kept (reusing Float32Array buffers)
            for (let i = 0; i < n; i++) smoothA[i] = pile[i];
            let src = smoothA, dst = smoothB;
            for (let k = 0; k < 3; k++) {
                for (let i = 0; i < n; i++) dst[i] = ((i > 0 ? src[i - 1] : 0) + src[i] * 2 + (i + 1 < n ? src[i + 1] : 0)) * 0.25;
                const tmp = src; src = dst; dst = tmp;
            }
            const shape = src;
            const drawEdge = edgeColor !== "transparent";
            if (drawEdge) {
                ctx.strokeStyle = edgeColor;
                ctx.lineWidth = 1;
            }
            // runs of columns with snow on them, each a soft hump down to the bar
            for (let a = 0; a < n; a++) {
                if (shape[a] < 0.3) continue;
                let b = a;
                while (b + 1 < n && shape[b + 1] >= 0.3) b++;
                const xa = (a + 0.5) * COL, ga = ground(xa);
                const xb = (b + 0.5) * COL, gb = ground(xb);
                ctx.beginPath();
                ctx.moveTo(xa - 1, ga);
                for (let i = a; i < b; i++) {
                    const xi = (i + 0.5) * COL, yi = ground(xi) - shape[i];
                    const xj = (i + 1.5) * COL, yj = ground(xj) - shape[i + 1];
                    ctx.quadraticCurveTo(xi, yi, (xi + xj) * 0.5, (yi + yj) * 0.5);
                }
                ctx.lineTo(xb, gb - shape[b]);
                if (drawEdge) ctx.stroke();
                ctx.lineTo(xb + 1, gb + 1);
                for (let i = b; i >= a; i--) {
                    const xi = (i + 0.5) * COL;
                    ctx.lineTo(xi, ground(xi) + 1);
                }
                ctx.closePath();
                ctx.fill();
                a = b;
            }
            for (let i = 0; i < flakes.length; i++) {
                const f = flakes[i];
                ctx.globalAlpha = Math.max(0, Math.min(1, f.age * 2));
                ctx.beginPath();
                ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
                ctx.fill();
            }
            for (let i = 0; i < crumbs.length; i++) {
                const c = crumbs[i];
                ctx.globalAlpha = Math.max(0, Math.min(1, 1.6 - c.age * 1.8));
                ctx.beginPath();
                ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalAlpha = 1;
        }

        function step(now: number) {
            if (document.hidden) {
                frame = 0;
                return;
            }
            frame = requestAnimationFrame(step);
            // flakes alone need 30 frames a second, what the cursor throws gets them all
            if (!crumbs.length && !dirty && now - last < 30) return;
            const dt = Math.min(0.05, (now - last) / 1000);
            last = now;
            const filled = full();
            let changed = dirty;
            if (!filled && now > nextFlake) {
                nextFlake = now + 180 + Math.random() * 320;
                flakes.push({ x: radius + Math.random() * (w - radius * 2), y: -ABOVE + 4, vx: (Math.random() - 0.5) * 12, vy: 26 + Math.random() * 14, r: 1 + Math.random(), age: 0 });
                changed = true;
            }
            if (flakes.length) {
                changed = true;
                let write = 0;
                for (let i = 0; i < flakes.length; i++) {
                    const f = flakes[i];
                    f.age += dt;
                    f.x += f.vx * dt;
                    f.y += f.vy * dt;
                    const idx = Math.max(0, Math.min(pile.length - 1, Math.floor(f.x / COL)));
                    if (f.y < ground(f.x) - pile[idx]) flakes[write++] = f;
                    else land(f.x);
                }
                flakes.length = write;
            }
            if (crumbs.length) {
                changed = true;
                let write = 0;
                for (let i = 0; i < crumbs.length; i++) {
                    const c = crumbs[i];
                    c.age += dt;
                    c.vy += GRAVITY * dt;
                    c.vx *= 1 - 1.5 * dt;
                    c.x += c.vx * dt;
                    c.y += c.vy * dt;
                    if (c.age < 0.9 && c.y < barH + UNDER) crumbs[write++] = c;
                }
                crumbs.length = write;
            }
            const moving = settle();
            if (changed || moving) draw();
            if (filled && !moving && !flakes.length && !crumbs.length) {
                cancelAnimationFrame(frame);
                frame = 0;
            }
        }
        function wake() {
            if (frame || !w || document.hidden) return;
            last = performance.now();
            frame = requestAnimationFrame(step);
        }

        let prev: { x: number; y: number; t: number } | null = null;
        function onmove(e: PointerEvent) {
            if (document.hidden) return;
            if (rectDirty || !barRect || e.timeStamp - rectAt > 250) {
                barRect = bar.getBoundingClientRect();
                rectDirty = false;
                rectAt = e.timeStamp;
            }
            const r = barRect;
            const p = { x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp };
            const was = prev && p.t - prev.t < 120 ? prev : p;
            prev = p;
            // on the snow, or across it since the last event
            if (Math.max(p.y, was.y) < -MAX - 8 || Math.min(p.y, was.y) > 14) return;
            if (Math.max(p.x, was.x) < -BRUSH || Math.min(p.x, was.x) > w + BRUSH) return;
            // a menu over the bar keeps the cursor to itself
            if ((e.target as Element | null)?.closest?.(".bang-list, .engines, .dialog, [role='dialog']")) return;
            const v = Math.max(-420, Math.min(420, ((p.x - was.x) / Math.max(8, p.t - was.t)) * 1000));
            sweep(was.x, p.x, v);
            dirty = true;
            wake();
        }

        const onvis = () => {
            if (document.hidden) {
                save();
                cancelAnimationFrame(frame);
                frame = 0;
            } else {
                refreshRect();
                wake();
            }
        };
        const shell = canvas.closest(".shell");
        const onShellEnd = (e: Event) => {
            if (e.target === shell || e.target === bar) refreshRect();
        };
        const watch = new ResizeObserver(resize);
        watch.observe(bar);
        if (shell) shell.addEventListener("transitionend", onShellEnd);
        const themeWatch = new MutationObserver(readColors);
        themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-dark", "data-light", "data-picture", "data-black"] });
        recolor = readColors;
        resize();
        addEventListener("pointermove", onmove, { passive: true });
        addEventListener("resize", refreshRect, { passive: true });
        addEventListener("scroll", refreshRect, { passive: true });
        addEventListener("pagehide", save);
        document.addEventListener("visibilitychange", onvis);
        return () => {
            recolor = undefined;
            save();
            cancelAnimationFrame(frame);
            watch.disconnect();
            themeWatch.disconnect();
            if (shell) shell.removeEventListener("transitionend", onShellEnd);
            removeEventListener("pointermove", onmove);
            removeEventListener("resize", refreshRect);
            removeEventListener("scroll", refreshRect);
            removeEventListener("pagehide", save);
            document.removeEventListener("visibilitychange", onvis);
        };
    });
</script>

<canvas bind:this={canvas} class={["snow-cap", pale && "pale"]} aria-hidden="true" transition:fade={{ duration: 200 }}></canvas>

<style>
    .snow-cap {
        --edge: transparent;
        position: absolute;
        top: -56px;
        left: -40px;
        z-index: 1;
        max-width: none;
        color: #eef2fa;
        pointer-events: none;
    }

    /* white on a light page: a faint edge tells it from the wallpaper */
    :global(:root[data-light]) .snow-cap {
        --edge: rgb(70 85 110 / 0.28);
        color: #fff;
    }

    :global(:root[data-light]) .snow-cap.pale {
        color: #f4f6fa;
    }
</style>

<script lang="ts" module>
    // [x, y, radius, opacity] in repeating tiles; fixed, so every tab snows the same
    type Flake = [number, number, number, number];
    const FAR_W = 240, FAR_H = 900, NEAR_W = 380, NEAR_H = 1000;
    const FAR_PERIOD = 45_000, NEAR_PERIOD = 32_000;
    const FAR: Flake[] = [
        [18, 40, 1.2, 0.6], [150, 95, 1.5, 0.5], [70, 190, 1, 0.7], [205, 260, 1.4, 0.55], [110, 345, 1.2, 0.6],
        [30, 430, 1.5, 0.5], [180, 505, 1.1, 0.7], [90, 610, 1.4, 0.5], [225, 690, 1.2, 0.6], [45, 770, 1.3, 0.55], [140, 850, 1, 0.7],
    ];
    const NEAR: Flake[] = [
        [60, 80, 2.4, 0.75], [260, 230, 3, 0.6], [150, 400, 2.2, 0.8], [330, 560, 2.8, 0.6], [40, 710, 2.6, 0.7], [220, 880, 2.2, 0.75],
    ];
    // One pre-rendered soft flake sprite cached per color (dark/light), reused across all draws
    const sprites = new Map<string, HTMLCanvasElement>();
    function getSprite(rgb: string): HTMLCanvasElement {
        let s = sprites.get(rgb);
        if (s) return s;
        const size = 24;
        s = document.createElement("canvas");
        s.width = s.height = size;
        const ctx = s.getContext("2d")!;
        const r = size / 2;
        const grad = ctx.createRadialGradient(r, r, r * 0.34, r, r, r);
        grad.addColorStop(0, `rgb(${rgb})`);
        grad.addColorStop(1, `rgb(${rgb} / 0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);
        sprites.set(rgb, s);
        return s;
    }
</script>

<script lang="ts">
    // Sparse snow over the wallpaper in the New Year days (season.ts).
    // Uses a single 1× DPR viewport canvas (instead of two oversized HiDPI CSS layers with
    // will-change: transform) for minimal VRAM, zero style recalcs, and capped GPU work.
    import { onMount } from "svelte";

    type Props = {
        /** the page is nearly white: grey flakes */
        pale?: boolean;
        /** max frames per second (balanced: 24, beauty: 30) */
        fps?: number;
    };
    let { pale = false, fps = 24 }: Props = $props();

    let canvas: HTMLCanvasElement;
    let shown = $state(false);

    onMount(() => {
        const ctx = canvas.getContext("2d", { alpha: true });
        if (!ctx) return;
        let w = 0, h = 0;
        let raf = 0;
        let lastDraw = 0;
        let clock = 0;
        let lastTick = 0;
        let sprite = getSprite("255 255 255");
        // Track previous flake rects so each frame clears only the tiny spots that had flakes
        // (~0.5% of the viewport) instead of wiping and re-uploading 100% of the canvas.
        let prevRects = new Float32Array(0);
        let prevCount = 0;

        const readColor = () => {
            const rgb = getComputedStyle(canvas).getPropertyValue("--flake").trim() || "255 255 255";
            sprite = getSprite(rgb);
        };

        const resize = () => {
            w = innerWidth;
            h = innerHeight;
            // Soft snow dots need only 1× CSS resolution (4× fewer pixels on 2× HiDPI).
            canvas.width = Math.max(1, w);
            canvas.height = Math.max(1, h);
            prevCount = 0;
            draw();
        };

        const recordRect = (x: number, y: number, d: number) => {
            const idx = prevCount * 3;
            if (idx + 3 > prevRects.length) {
                const next = new Float32Array(Math.max(192, prevRects.length * 2));
                next.set(prevRects);
                prevRects = next;
            }
            prevRects[idx] = x;
            prevRects[idx + 1] = y;
            prevRects[idx + 2] = d;
            prevCount++;
        };

        const clearPrev = () => {
            for (let i = 0; i < prevCount; i++) {
                const idx = i * 3;
                const x = prevRects[idx] - 1;
                const y = prevRects[idx + 1] - 1;
                const d = prevRects[idx + 2] + 2;
                ctx.clearRect(x, y, d, d);
            }
            prevCount = 0;
        };

        const drawLayer = (flakes: Flake[], tw: number, th: number, ox: number, oy: number) => {
            const startX = -(((-ox % tw) + tw) % tw);
            const startY = -(((-oy % th) + th) % th);
            for (let ty = startY; ty < h; ty += th) {
                for (let tx = startX; tx < w; tx += tw) {
                    for (let i = 0; i < flakes.length; i++) {
                        const f = flakes[i];
                        const x = tx + f[0];
                        const y = ty + f[1];
                        const d = f[2] * 2.6;
                        if (x + d < 0 || x - d > w || y + d < 0 || y - d > h) continue;
                        const lx = x - d * 0.5;
                        const ly = y - d * 0.5;
                        ctx.globalAlpha = f[3];
                        ctx.drawImage(sprite, lx, ly, d, d);
                        recordRect(lx, ly, d);
                    }
                }
            }
        };

        const draw = () => {
            clearPrev();
            const fp = (clock / FAR_PERIOD) % 1;
            const np = (clock / NEAR_PERIOD) % 1;
            drawLayer(FAR, FAR_W, FAR_H, fp * FAR_W, fp * FAR_H);
            drawLayer(NEAR, NEAR_W, NEAR_H, -np * NEAR_W, np * NEAR_H);
            ctx.globalAlpha = 1;
        };

        const tick = (now: number) => {
            if (document.hidden) {
                raf = 0;
                return;
            }
            raf = requestAnimationFrame(tick);
            const minGap = 1000 / Math.max(1, fps) - 3;
            if (lastDraw && now - lastDraw < minGap) return;
            const dt = lastTick ? Math.min(200, now - lastTick) : 0;
            lastTick = now;
            lastDraw = now;
            const speed = 1 / ((globalThis as { __shimmerMotion?: number }).__shimmerMotion || 1);
            clock += dt * speed;
            draw();
        };

        const syncVis = () => {
            if (document.hidden) {
                cancelAnimationFrame(raf);
                raf = 0;
                lastTick = 0;
            } else if (!raf) {
                lastTick = performance.now();
                lastDraw = 0;
                raf = requestAnimationFrame(tick);
            }
        };

        readColor();
        const themeWatch = new MutationObserver(() => {
            readColor();
            draw();
        });
        themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-light", "data-dark"] });
        const paleWatch = new MutationObserver(() => {
            readColor();
            draw();
        });
        paleWatch.observe(canvas, { attributes: true, attributeFilter: ["class"] });

        resize();
        const showRaf = requestAnimationFrame(() => (shown = true));
        addEventListener("resize", resize, { passive: true });
        document.addEventListener("visibilitychange", syncVis);
        if (!document.hidden) raf = requestAnimationFrame(tick);

        return () => {
            cancelAnimationFrame(showRaf);
            cancelAnimationFrame(raf);
            themeWatch.disconnect();
            paleWatch.disconnect();
            removeEventListener("resize", resize);
            document.removeEventListener("visibilitychange", syncVis);
        };
    });
</script>

<canvas bind:this={canvas} class={["snow", pale && "pale", shown && "shown"]} aria-hidden="true"></canvas>

<style>
    .snow {
        position: fixed;
        inset: 0;
        z-index: 0;
        width: 100%;
        height: 100%;
        contain: strict;
        pointer-events: none;
        --flake: 255 255 255;
        opacity: 0;
        transition: opacity calc(0.45s * var(--motion, 1)) ease;
    }

    .snow.shown {
        opacity: 1;
    }

    :global(:root[data-light]) .snow.pale {
        --flake: 150 160 175;
    }
</style>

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
    import { canvasLoop } from "./motion";

    type Props = {
        /** the page is nearly white: grey flakes */
        pale?: boolean;
        /** max frames per second (balanced: 24, beauty: 30) */
        fps?: number;
    };
    let { pale = false, fps = 24 }: Props = $props();

    let canvas: HTMLCanvasElement;
    let shown = $state(false);
    let repaint: (() => void) | undefined;

    $effect(() => {
        void pale;
        repaint?.();
    });

    onMount(() => {
        const ctx = canvas.getContext("2d", { alpha: true });
        if (!ctx) return;
        let sprite = getSprite("255 255 255");

        const readColor = () => {
            const rgb = getComputedStyle(canvas).getPropertyValue("--flake").trim() || "255 255 255";
            sprite = getSprite(rgb);
        };

        const drawLayer = (flakes: Flake[], w: number, h: number, tw: number, th: number, ox: number, oy: number) => {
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
                        ctx.globalAlpha = f[3];
                        ctx.drawImage(sprite, x - d * 0.5, y - d * 0.5, d, d);
                    }
                }
            }
        };

        readColor();
        const loop = canvasLoop(canvas, () => fps, (w, h, clockSec) => {
            ctx.clearRect(0, 0, w, h);
            const msClock = clockSec * 1000;
            const fp = (msClock / FAR_PERIOD) % 1;
            const np = (msClock / NEAR_PERIOD) % 1;
            drawLayer(FAR, w, h, FAR_W, FAR_H, fp * FAR_W, fp * FAR_H);
            drawLayer(NEAR, w, h, NEAR_W, NEAR_H, -np * NEAR_W, np * NEAR_H);
            ctx.globalAlpha = 1;
        });
        repaint = () => {
            readColor();
            loop.redraw();
        };

        const themeWatch = new MutationObserver(repaint);
        themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-light", "data-dark"] });
        const showRaf = requestAnimationFrame(() => (shown = true));

        return () => {
            repaint = undefined;
            cancelAnimationFrame(showRaf);
            themeWatch.disconnect();
            loop.stop();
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

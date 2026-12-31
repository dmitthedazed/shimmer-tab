<script lang="ts" module>
    // [x, start of the fall] as fractions; fixed, so every tab gets the same
    const DROPS: [number, number][] = [];
    for (let i = 0; i < 320; i++) DROPS.push([(i * 0.6180339887) % 1, (i * 0.7548776662 + 0.31 * (i % 7)) % 1]);
    // Far to near: [length px, px per second, width px, opacity]. A flake is a streak with no
    // length: its round ends make a dot.
    type Depth = [number, number, number, number];
    const RAIN: Depth[] = [[13, 430, 1, 0.24], [20, 600, 1, 0.36], [30, 800, 1.4, 0.44]];
    const SNOW: Depth[] = [[0, 26, 2, 0.45], [0, 38, 3, 0.6], [0, 54, 4.4, 0.7]];
    // slant, window area per drop, sideways sway px
    const KINDS = {
        rain: { depths: RAIN, slant: 0.05, area: 10000, sway: 0 },
        storm: { depths: RAIN, slant: 0.16, area: 6000, sway: 0 },
        snow: { depths: SNOW, slant: 0.12, area: 8000, sway: 14 },
    };
</script>

<script lang="ts">
    // Rain or snow over the weather wallpaper, on one 1× canvas, three strokes a frame. Drawn
    // here and not by the sky's shader, whose drops are dimmed together with the sky.
    import { onMount } from "svelte";
    import { canvasLoop } from "./motion";

    type Props = {
        kind: keyof typeof KINDS;
        /** max frames per second */
        fps?: number;
    };
    let { kind, fps = 24 }: Props = $props();

    let canvas: HTMLCanvasElement;

    onMount(() => {
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        // read once: while this layer fades out, `kind` is already the next weather
        const { depths, slant, area, sway } = KINDS[kind];
        const color = kind === "snow" ? "rgb(240 244 255)" : "rgb(205 218 250)";
        const loop = canvasLoop(canvas, () => fps, (w, h, clock) => {
            ctx.clearRect(0, 0, w, h);
            ctx.strokeStyle = color;
            ctx.lineCap = "round";
            const count = Math.min(DROPS.length, Math.round((w * h) / area));
            depths.forEach(([length, speed, width, alpha], depth) => {
                ctx.globalAlpha = alpha;
                ctx.lineWidth = width;
                ctx.beginPath();
                const path = h + length * 2 + 10;
                for (let i = depth; i < count; i += depths.length) {
                    const [across, start] = DROPS[i];
                    const y = ((start * path + clock * speed) % path) - length - 5;
                    const x = across * (w + h * slant) - y * slant + sway * Math.sin(clock * 0.5 + i);
                    ctx.moveTo(x, y);
                    ctx.lineTo(x + length * slant, y - length);
                }
                ctx.stroke();
            });
        });
        return () => loop.stop();
    });
</script>

<canvas bind:this={canvas} aria-hidden="true"></canvas>

<style>
    canvas {
        position: fixed;
        inset: 0;
        width: 100%;
        height: 100%;
        contain: strict;
        pointer-events: none;
    }
</style>

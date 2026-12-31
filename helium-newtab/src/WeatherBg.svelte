<script lang="ts">
    import { onMount } from "svelte";
    import { fade, reducedMotion } from "./motion";
    import Falling from "./Falling.svelte";
    import type { Sky } from "./sky";

    const FALL_KIND: Partial<Record<Sky, "rain" | "storm" | "snow">> = {
        rain: "rain",
        thunderstorm: "storm",
        snow: "snow",
    };

    // The sky is @takustaqu/atmosphere (MIT): one WebGL fragment shader that draws clouds,
    // lightning, sun and stars for a preset and a time of day. It is loaded on demand, so it
    // costs nothing unless this wallpaper is picked.
    type Props = {
        sky?: Sky;
        /** local hour 0..24 at the place when it was read; the viewer's clock when omitted */
        hour?: number;
        /** weather changes arrive in well under a second (previews), not over a few */
        brisk?: boolean;
        /** frame cap of the sky */
        fps?: number;
        /** full resolution (the Beauty effects mode) */
        fine?: boolean;
    };
    let { sky = "clear", hour, brisk = false, fps = 30, fine = false }: Props = $props();

    // Falling rain and snow go over the sky, not into it: the sky is dimmed so that text reads,
    // and the shader's own drops went out with it. A still sky (Speed, reduced motion) keeps those.
    const falling = $derived(fps > 0 && !reducedMotion());
    const kind = $derived(FALL_KIND[sky]);

    const nowHour = () => {
        const d = new Date();
        return d.getHours() + d.getMinutes() / 60;
    };
    // the sun keeps moving while the tab stays open
    let readAt = Date.now();
    let beat = $state(0);
    $effect(() => {
        void hour;
        readAt = Date.now();
    });
    $effect(() => {
        let id = 0;
        const sync = (bump = false) => {
            clearInterval(id);
            id = 0;
            if (document.hidden) return;
            if (bump) beat++;
            id = window.setInterval(() => beat++, 60_000);
        };
        const onVis = () => sync(true);
        document.addEventListener("visibilitychange", onVis);
        sync();
        return () => {
            clearInterval(id);
            document.removeEventListener("visibilitychange", onVis);
        };
    });
    const cur = $derived.by(() => {
        void beat;
        return { sky, hour: hour === undefined ? nowHour() : (hour + (Date.now() - readAt) / 3.6e6) % 24 };
    });

    // Helium grade. The shader's photo look is pushed into Helium's deep blue: a cool tint
    // with part of the color drained, highlights bleached and the exposure pulled down by
    // daylight and by how bright the sky preset is, so Prism's light text always reads.
    // The camera faces north-west, away from the sun's path: no disc, only the glow of dusk.
    // The canvas is screened over Helium's gradient, which keeps the night navy, not black.
    const DAY_EXPOSURE: Record<Sky, number> = {
        clear: -2.5,
        fair: -2.8,
        summer: -3,
        overcast: -3.3,
        fog: -3.5,
        rain: -3.1,
        thunderstorm: -2.6,
        snow: -3.5,
    };
    const smooth = (a: number, b: number, x: number) => {
        const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
        return t * t * (3 - 2 * t);
    };
    // the library's sun rises at 6 and sets at 18
    const daylight = (h: number) => smooth(5.4, 7.5, h) * (1 - smooth(16.8, 18.6, h));
    const grade = (sky: Sky, hour: number) => ({
        weather: sky,
        time: hour,
        particles: { precipitation: !falling },
        tone: {
            exposure: -0.4 + (DAY_EXPOSURE[sky] + 0.4) * daylight(hour),
            contrast: 1,
            knee: 0.45,
            bleach: 0.7,
        },
        filter: { amount: 1, tint: [0.55, 0.7, 1.2] as const, saturation: 0.7, lift: 0 },
        sunset: { warmth: 0.6, glow: 0.5 },
        camera: { yaw: -0.5, pitch: 0.6 },
    });

    // Sunlit dusk clouds and the like outshine the table. The light probe measures the frame
    // and the canvas fades toward the gradient under it until it is below these (linear
    // luminance). Outside the shader, so it never fights the sky's own transitions.
    const CEILING = { average: 0.013, peak: 0.028 };
    const PROBE = { grid: [6, 4] as [number, number], environment: false };
    let gain = $state(1);
    const limit = (light: import("@takustaqu/atmosphere").AtmosphereLight | null) => {
        const frame = light?.frame;
        if (!frame) return;
        const cells = frame.grid.cells;
        let peak = 0;
        for (let i = 0; i < cells.length; i++) if (cells[i].luminance > peak) peak = cells[i].luminance;
        const over = Math.min(CEILING.average / frame.average.luminance, CEILING.peak / peak);
        // opacity mixes display-encoded values, luminance is about their 2.2 power
        const next = Math.min(1, Math.max(0.3, over ** (1 / 2.2)));
        if (Math.abs(next - gain) > 0.03) gain = next;
    };

    let canvas: HTMLCanvasElement | undefined = $state();
    // A resized canvas is cleared until the next frame. Frameless windows resize the page
    // whenever the toolbar slides in, so the canvas grows but keeps its size for such small
    // shrinks; a window made much smaller gets a canvas its size again (one blink, once).
    let box = $state({ w: innerWidth, h: innerHeight });
    $effect(() => {
        const grow = () => {
            if (innerWidth < box.w * 0.8 || innerHeight < box.h * 0.8) box = { w: innerWidth, h: innerHeight };
            else if (innerWidth > box.w || innerHeight > box.h)
                box = { w: Math.max(box.w, innerWidth), h: Math.max(box.h, innerHeight) };
        };
        addEventListener("resize", grow, { passive: true });
        return () => removeEventListener("resize", grow);
    });
    let atmosphere: import("@takustaqu/atmosphere").Atmosphere | undefined = $state();
    let ready = $state(false);
    // Atmosphere keeps this object and reads the cap every frame, so a new cap applies live;
    // fps <= 0 (Speed mode) renders a single still frame and stops the loop.
    let options: import("@takustaqu/atmosphere").AtmosphereOptions | undefined = $state.raw();
    const snap = (instance: import("@takustaqu/atmosphere").Atmosphere) => {
        instance.jump(grade(cur.sky, cur.hour));
        limit(instance.measureLight(PROBE));
    };

    $effect(() => {
        if (!atmosphere || !ready) return;
        const g = grade(cur.sky, cur.hour);
        if (options) options.fps = fps || 30;
        if (fps <= 0) {
            atmosphere.stop();
            atmosphere.jump(g);
            limit(atmosphere.measureLight(PROBE));
        } else {
            atmosphere.start();
            atmosphere.set(g);
            if (brisk) limit(atmosphere.measureLight(PROBE));
        }
    });

    onMount(() => {
        let gone = false;
        let instance: typeof atmosphere;
        import("@takustaqu/atmosphere").then(({ Atmosphere }) => {
            if (gone || !canvas) return;
            options = {
                ...grade(cur.sky, cur.hour),
                fps: fps || 30,
                animator: brisk ? { tau: 0.35 } : undefined,
                // only acts when a frame overruns its budget: weak GPUs get a softer sky
                // instead of a stuttering one
                adaptiveResolution: true,
                // soft clouds: 0.4 of the window's resolution instead of the library's 0.55 looks
                // the same and saves about a quarter of the work
                ...(!fine && { resolutionScale: Math.min(devicePixelRatio, 1.5) * 0.4 }),
                // know the gain before the canvas fades in. A cached shader can report
                // ready from inside the constructor, before `instance` is assigned.
                onReady: (ok) => {
                    const settle = () => {
                        if (gone || !instance) return;
                        // no WebGL or a failed shader: the gradient stays, the loop rests
                        if (!ok) instance.stop();
                        else if (!ready) {
                            if (fps <= 0) snap(instance);
                            else {
                                instance.start();
                                limit(instance.measureLight(PROBE));
                            }
                        }
                        ready = ok;
                    };
                    if (instance) settle();
                    else queueMicrotask(settle);
                },
                lightProbe: { ...PROBE, rate: 0.25 },
                onLight: limit,
            };
            instance = new Atmosphere(canvas, options);
            atmosphere = instance;
        });
        return () => {
            gone = true;
            // the canvas goes with this component, so free its GPU context now
            instance?.dispose({ loseContext: true });
        };
    });
</script>

<div class="sky" aria-hidden="true">
    <canvas bind:this={canvas} style:opacity={ready ? gain : 0} style:width="{box.w}px" style:height="{box.h}px"></canvas>
</div>
{#key kind}
    {#if falling && kind}
        <div aria-hidden="true" transition:fade|global={{ duration: 700 }}><Falling {kind} {fps} /></div>
    {/if}
{/key}

<style>
    /* Stars' colors until the shader has compiled, then the sky fades in over them */
    .sky {
        position: fixed;
        inset: 0;
        z-index: 0;
        overflow: hidden;
        isolation: isolate;
        contain: strict;
        background: linear-gradient(hsl(234 40% 14%), hsl(230 47% 29%));
    }

    /* the Black theme keeps pixels off where there is no sky light */
    :global(:root[data-black]) .sky {
        background: #000;
    }

    canvas {
        position: absolute;
        top: 0;
        left: 0;
        transition: opacity calc(1.5s * var(--motion, 1)) ease;
        mix-blend-mode: screen;
    }
</style>

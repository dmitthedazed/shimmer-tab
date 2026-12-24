<script lang="ts" module>
    // the entrance plays once per page, not every time you switch back to the stars
    let introPlayed = false;
</script>

<script lang="ts">
    import { onMount } from "svelte";
    import { trackPointer } from "./pointer";
    import { ms } from "./motion";

    // Starfield after ErrorZeros' Helium New Tab.
    // starSize compensates for previews that are scaled down.
    // replay: the entrance again on demand (Settings → Layout and effects → Play intro)
    type Props = { preview?: boolean; starSize?: number; intro?: boolean; replay?: boolean; onintro?: () => void; still?: boolean };
    let { preview = false, starSize = 1, intro = false, replay = false, onintro, still = false }: Props = $props();

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const playing = (replay || (intro && !introPlayed)) && !preview && !reduce;
    if (playing) introPlayed = true;

    let warp: HTMLCanvasElement | undefined = $state();
    let farEl: HTMLDivElement | undefined = $state();
    let nearEl: HTMLDivElement | undefined = $state();

    // still (the Speed effects mode): no cursor parallax, so nothing restyles the layers per move
    $effect(() => {
        if (preview || still) return;
        const offs: (() => void)[] = [];
        if (farEl) offs.push(trackPointer(farEl));
        if (nearEl) offs.push(trackPointer(nearEl));
        return () => offs.forEach((off) => off());
    });

    // Entrance: dropping out of hyperspace. Streaks fly out of the center and brake,
    // a flash marks the arrival, then the starfield settles in from the depth.
    const WARP = ms(550);
    onMount(() => {
        if (!playing || !warp) return;
        const canvas = warp;
        const ctx = canvas.getContext("2d")!;
        const dpr = Math.min(devicePixelRatio || 1, 1.5);
        const w = innerWidth, h = innerHeight;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        ctx.scale(dpr, dpr);
        const cx = w / 2, cy = h / 2;
        const focal = Math.max(w, h) * 0.6;
        const stars = Array.from({ length: 420 }, () => ({
            x: (Math.random() - 0.5) * w * 2.2,
            y: (Math.random() - 0.5) * h * 2.2,
            z: Math.random() * 1000 + 50,
            hue: 220 + Math.random() * 40,
        }));
        const start = performance.now();
        let last = start, frame = 0;
        let finished = false;
        const finishIntro = () => {
            if (finished) return;
            finished = true;
            cancelAnimationFrame(frame);
            frame = 0;
            onintro?.();
        };

        const draw = (now: number) => {
            if (document.hidden) return finishIntro();
            const t = Math.min(1, (now - start) / WARP);
            const dt = Math.min(48, now - last);
            last = now;
            // speed: full warp, then a hard brake towards the end
            const speed = 3.2 * Math.pow(1 - t, 2.2) + 0.02;
            ctx.clearRect(0, 0, w, h);
            // deep space dark that lifts as we arrive
            ctx.fillStyle = `rgba(0, 0, 0, ${(0.92 * (1 - t) ** 1.5).toFixed(3)})`;
            ctx.fillRect(0, 0, w, h);
            ctx.lineCap = "round";
            for (const s of stars) {
                const pz = s.z;
                s.z -= speed * dt;
                if (s.z < 1) {
                    s.z = 1000;
                    continue;
                }
                const x = (s.x / s.z) * focal + cx, y = (s.y / s.z) * focal + cy;
                const px = (s.x / pz) * focal + cx, py = (s.y / pz) * focal + cy;
                const near = 1 - s.z / 1050;
                ctx.strokeStyle = `hsla(${s.hue}, 90%, ${78 + near * 20}%, ${Math.min(1, near * 1.6) * (1 - t * 0.85)})`;
                ctx.lineWidth = 0.6 + near * 2.2;
                ctx.beginPath();
                ctx.moveTo(px, py);
                ctx.lineTo(x, y);
                ctx.stroke();
            }
            if (t < 1) frame = requestAnimationFrame(draw);
            else frame = 0;
        };
        const onVis = () => {
            if (document.hidden) finishIntro();
        };
        document.addEventListener("visibilitychange", onVis);
        frame = requestAnimationFrame(draw);
        const done = setTimeout(finishIntro, WARP * 0.65);
        return () => {
            cancelAnimationFrame(frame);
            clearTimeout(done);
            document.removeEventListener("visibilitychange", onVis);
        };
    });
</script>

<div bind:this={farEl} class={["stars", preview && "preview", still && "still", playing && "arrive"]} style:--star-size={starSize} aria-hidden="true"></div>
{#if !preview}
    <!-- a sparse, brighter layer "closer" to you: moves more with the cursor (parallax) -->
    <div bind:this={nearEl} class={["near", still && "still", playing && "arrive-near"]} aria-hidden="true"></div>
{/if}
{#if playing}
    <canvas bind:this={warp} class="warp" aria-hidden="true"></canvas>
    <div class="flash" aria-hidden="true"></div>
{/if}

<style>
    /* the tiles live on ::before, which drifts by transform: the compositor moves it
       instead of the page repainting a full-screen background every frame */
    .stars {
        --star: var(--star-color, #ffffff);
        --k: var(--star-size, 1);
        position: fixed;
        inset: 0;
        z-index: 0;
        overflow: hidden;
        contain: layout style paint;
        background: linear-gradient(
            var(--stars-top, hsl(234 40% 14%)),
            var(--stars-bottom, hsl(230 47% 29%))
        );
    }

    .stars::before {
        content: "";
        position: absolute;
        inset: 0 -350px 0 0;
        background:
            radial-gradient(calc(1px * var(--k)) calc(1px * var(--k)) at 20px 30px, var(--star), transparent),
            radial-gradient(calc(1.5px * var(--k)) calc(1.5px * var(--k)) at 70px 150px, var(--star), transparent),
            radial-gradient(calc(1px * var(--k)) calc(1px * var(--k)) at 120px 80px, var(--star), transparent),
            radial-gradient(calc(2px * var(--k)) calc(2px * var(--k)) at 200px 220px, var(--star), transparent),
            radial-gradient(calc(1.5px * var(--k)) calc(1.5px * var(--k)) at 280px 60px, var(--star), transparent),
            radial-gradient(calc(1px * var(--k)) calc(1px * var(--k)) at 310px 180px, var(--star), transparent);
        background-size: 350px 350px;
        /* 30 steps a second: they drift under a pixel each, and between them nothing is drawn */
        animation: drift calc(20s * var(--motion, 1)) steps(600) infinite;
    }

    /* settings tile: a still frame */
    .stars.preview {
        position: absolute;
    }

    .stars.preview::before,
    .still::before {
        animation: none !important;
    }

    /* Beauty: every frame the display has */
    :global(:root[data-fx="beauty"]) .stars::before,
    :global(:root[data-fx="beauty"]) .near::before {
        animation-timing-function: linear;
    }

    /* parallax: the far field drifts a little against the cursor, the near one more */
    .stars:not(.preview) {
        inset: -24px;
        translate: calc(var(--mx, 0) * -10px) calc(var(--my, 0) * -10px);
    }

    :global(:root[data-fx="performance"]) .stars:not(.preview),
    :global(:root[data-fx="performance"]) .near {
        translate: none;
    }

    .near {
        --star: var(--star-color, #ffffff);
        position: fixed;
        inset: -60px;
        z-index: 0;
        overflow: hidden;
        contain: layout style paint;
        pointer-events: none;
        opacity: 0.85;
        translate: calc(var(--mx, 0) * -32px) calc(var(--my, 0) * -32px);
    }

    .near::before {
        content: "";
        position: absolute;
        inset: 0 -600px 0 0;
        background:
            radial-gradient(2.5px 2.5px at 60px 90px, var(--star), transparent),
            radial-gradient(2px 2px at 410px 260px, var(--star), transparent),
            radial-gradient(3px 3px at 230px 470px, var(--star), transparent),
            radial-gradient(2px 2px at 520px 40px, var(--star), transparent);
        background-size: 600px 560px;
        animation: drift-near calc(34s * var(--motion, 1)) steps(1020) infinite;
    }

    @keyframes drift-near {
        to {
            transform: translateX(-600px);
        }
    }

    .arrive-near {
        animation: arrive calc(0.7s * var(--motion, 1)) cubic-bezier(0.16, 1, 0.3, 1) calc(0.3s * var(--motion, 1)) both;
    }

    @media (prefers-reduced-motion: reduce) {
        .near::before {
            animation: none;
        }
    }

    /* the field settles in from the depth once the warp brakes */
    .arrive {
        animation: arrive calc(0.7s * var(--motion, 1)) cubic-bezier(0.16, 1, 0.3, 1) calc(0.3s * var(--motion, 1)) both;
    }

    @keyframes arrive {
        from {
            opacity: 0;
            scale: 1.35;
            filter: brightness(2.2);
        }
    }

    .warp {
        position: fixed;
        inset: 0;
        z-index: 0;
        width: 100vw;
        height: 100vh;
        pointer-events: none;
        animation: warp-out calc(0.3s * var(--motion, 1)) ease calc(0.4s * var(--motion, 1)) both;
    }

    @keyframes warp-out {
        to {
            opacity: 0;
        }
    }

    /* arrival flash */
    .flash {
        position: fixed;
        top: 50%;
        left: 50%;
        z-index: 0;
        width: 140vmax;
        height: 140vmax;
        border-radius: 50%;
        background: radial-gradient(
            circle,
            color-mix(in srgb, var(--star-color, #d6e0ff) 90%, transparent) 0%,
            color-mix(in srgb, var(--star-color, #8ca0ff) 35%, transparent) 18%,
            color-mix(in srgb, var(--star-color, #5064dc) 8%, transparent) 40%,
            transparent 62%
        );
        pointer-events: none;
        translate: -50% -50%;
        opacity: 0;
        animation: flash calc(0.55s * var(--motion, 1)) cubic-bezier(0.2, 0.8, 0.2, 1) calc(0.3s * var(--motion, 1)) both;
    }

    @keyframes flash {
        0% {
            opacity: 0;
            scale: 0.05;
        }
        18% {
            opacity: 1;
        }
        100% {
            opacity: 0;
            scale: 1;
        }
    }

    @keyframes drift {
        to {
            transform: translateX(-350px);
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .stars::before {
            animation: none;
        }
    }
</style>

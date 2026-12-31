<script lang="ts">
    import { onMount } from "svelte";
    import { frameStyle, type Frame } from "./framing";
    import { wallpaper, loadWallpaper, lookAt } from "./wallpaper.svelte";
    import { ms, reducedMotion } from "./motion";

    /** blur radius in px; veil: how much of the readability veil is drawn (0: off); play: GIFs and
     * videos move */
    type Props = { blur?: number; veil?: number; play?: boolean };
    let { blur = 0, veil = 1, play = true }: Props = $props();

    // A new tab starts from the picture's small preview (known at once, from localStorage), blurred,
    // so no other color shows while IndexedDB hands over the real one.
    let thumb = $state(wallpaper.loaded ? "" : wallpaper.thumb);
    const quick = !!thumb;

    let thumbTimer: ReturnType<typeof setTimeout> | undefined;
    let layerTimer: ReturnType<typeof setTimeout> | undefined;

    onMount(() => {
        document.getElementById("boot")?.remove();
        return () => {
            clearTimeout(thumbTimer);
            clearTimeout(layerTimer);
        };
    });

    loadWallpaper();

    // a GIF or a video plays unless the system asks for less motion; then its first frame stays.
    // A video also rests in Speed: decoding it is the most a wallpaper can cost.
    const moves = $derived(!!wallpaper.animUrl && !reducedMotion() && (play || !wallpaper.video));
    const src = $derived(moves ? wallpaper.animUrl : wallpaper.url);
    // veil worked out at import for how much blur is on, so text always reads
    const look = $derived(lookAt(blur, veil));

    // a new picture fades in over the previous one, which is dropped once it is covered
    type Layer = { key: number; src: string; still: string; video: boolean; frame: Frame | null; shown: boolean };
    let layers = $state<Layer[]>([]);
    let key = 0;
    $effect(() => {
        const [s, frame] = [src, wallpaper.frame];
        if (!s) return;
        const last = layers.at(-1);
        if (last?.src === s) last.frame = frame;
        else layers.push({ key: key++, src: s, still: wallpaper.thumb || wallpaper.url!, video: moves && wallpaper.video, frame, shown: false });
    });

    function loaded(k: number) {
        const i = layers.findIndex((l) => l.key === k);
        if (i < 0 || layers[i].shown) return;
        layers[i].shown = true;
        if (thumb) {
            clearTimeout(thumbTimer);
            thumbTimer = setTimeout(() => (thumb = ""), ms(400));
        }
        if (i > 0) {
            clearTimeout(layerTimer);
            layerTimer = setTimeout(() => (layers = layers.filter((l) => l.key >= k)), ms(700));
        }
    }

    // a hidden tab has no use for the next frames; release the decoder immediately on unmount
    function pauseHidden(video: HTMLVideoElement) {
        const sync = () => (document.hidden ? video.pause() : void video.play().catch(() => {}));
        sync();
        document.addEventListener("visibilitychange", sync);
        return () => {
            document.removeEventListener("visibilitychange", sync);
            video.pause();
            video.removeAttribute("src");
            video.load();
        };
    }

    const ready = (e: Event, k: number) => {
        // a picture that is ready at once would get its class before it was ever painted
        // hidden, and pop in instead of fading: settle the hidden style first
        void (e.currentTarget as HTMLElement).offsetWidth;
        loaded(k);
    };
    const drop = (k: number) => {
        layers = layers.filter((l) => l.key !== k);
        if (!layers.length) thumb = "";
    };
</script>

<div class={["image", blur > 0 && "blurred", layers.length > 1 && "switching"]} style:--blur="{blur}px" aria-hidden="true">
    {#if thumb}
        <img src={thumb} alt="" class="thumb" decoding="sync" />
        {#if wallpaper.frame}
            <img src={thumb} alt="" class="framed" style={frameStyle(wallpaper.frame)} decoding="sync" />
        {/if}
    {/if}
    {#each layers as layer (layer.key)}
        <!-- decoded off the main thread; fades in over the gradient / previous picture once ready -->
        <div class={["layer", "bg-fade", quick && layer.key === 0 && "quick", layer.shown && "shown"]}>
            {#if layer.frame}
                <!-- around a picture smaller than the window, and behind its blurred edges (thumb avoids blurring 2560px) -->
                <img src={layer.still} alt="" class="thumb around" decoding="async" />
            {/if}
            {#if layer.video}
                <video
                    src={layer.src}
                    class={["media", layer.frame && "framed"]}
                    style={layer.frame && frameStyle(layer.frame)}
                    muted
                    loop
                    autoplay
                    preload="auto"
                    playsinline
                    disablepictureinpicture
                    onloadeddata={(e) => ready(e, layer.key)}
                    onerror={() => drop(layer.key)}
                    {@attach pauseHidden}
                ></video>
            {:else}
                <img
                    src={layer.src}
                    alt=""
                    class={["media", layer.frame && "framed"]}
                    style={layer.frame && frameStyle(layer.frame)}
                    decoding="async"
                    onload={(e) => ready(e, layer.key)}
                    onerror={() => drop(layer.key)}
                />
            {/if}
        </div>
    {/each}
    <!-- public/boot.js works out the same veil for the first frame -->
    <div
        class={["scrim", look.light && "light"]}
        style:opacity={look.scrim}
    ></div>
</div>

<style>
    /* while the picture decodes, under a transparent one, or when there is none yet */
    .image {
        --ease-bg: cubic-bezier(0.215, 0.61, 0.355, 1);
        position: fixed;
        inset: 0;
        z-index: 0;
        overflow: hidden;
        contain: strict;
        background: #262626;
    }

    .layer {
        position: absolute;
        inset: 0;
        opacity: 0;
        scale: 1.05;
        transition:
            opacity calc(0.7s * var(--motion, 1)) var(--ease-bg),
            scale calc(0.9s * var(--motion, 1)) var(--ease-bg);
    }

    /* bleed past the edges so the blur never fades to transparent at the border */
    .media {
        position: absolute;
        inset: calc(var(--blur) * -2);
        width: calc(100% + var(--blur) * 4);
        height: calc(100% + var(--blur) * 4);
        object-fit: cover;
        filter: blur(var(--blur));
        transition: filter calc(0.25s * var(--motion, 1)) ease;
    }

    .image:not(.blurred) .media {
        filter: none;
    }

    /* moved or resized: frameStyle() says where */
    .framed {
        position: absolute;
        inset: auto;
        max-width: none;
        object-fit: fill;
    }

    /* Speed: a plain fade, no zoom (lock.css leaves .bg-fade's transitions alone) */
    :global(:root[data-fx="performance"]) .layer {
        scale: 1;
        transition: opacity calc(0.4s * var(--motion, 1)) linear;
    }

    /* Prism's motion: fades in while settling from a slight zoom */
    .layer.shown {
        opacity: 1;
        scale: 1;
    }

    /* over its own preview the picture only sharpens: no zoom, no slow fade */
    .layer.quick,
    :global(:root[data-fx="performance"]) .layer.quick {
        scale: 1;
        transition: opacity calc(0.2s * var(--motion, 1)) linear;
    }

    /* bleeds past the edges, where the blur would let the gradient through */
    .thumb {
        position: absolute;
        inset: -40px;
        width: calc(100% + 80px);
        height: calc(100% + 80px);
        object-fit: cover;
        filter: blur(16px);
    }

    .thumb.around {
        filter: blur(40px);
        inset: -80px;
        width: calc(100% + 160px);
        height: calc(100% + 160px);
    }

    /* black under light text, white under dark: it dims the picture, never tints it */
    .scrim {
        position: absolute;
        inset: 0;
        background: #000;
        transition:
            opacity calc(0.25s * var(--motion, 1)) ease,
            background-color calc(0.6s * var(--motion, 1)) ease;
    }

    /* the veil follows the picture's own fade, so it doesn't jump ahead of it */
    .switching .scrim {
        transition:
            opacity calc(0.7s * var(--motion, 1)) var(--ease-bg),
            background-color calc(0.7s * var(--motion, 1)) var(--ease-bg);
    }

    .scrim.light {
        background: #fff;
    }
</style>

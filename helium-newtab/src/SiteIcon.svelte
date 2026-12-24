<script lang="ts">
    import { measure, siteIcon, type Fit, type SiteIcon } from "./icons";
    import { perms } from "./permissions.svelte";
    import { cachedMask, knockout, tintMask } from "./tint";
    import { fade } from "./motion";
    import { isDark } from "./scheme.svelte";
    import { customIcon } from "./customIcons";
    import BrowserLogo from "./brand/BrowserLogo.svelte";
    import { getBrowserMeta } from "./brand/brands";
    import { brandState } from "./brand/customBrand.svelte";
    import { INTERNAL_SCHEMES } from "./open";

    type Props = {
        url: string;
        title?: string;
        size?: number;
        contained?: boolean;
        /** CSS color to paint the icon in, or null for its own colors */
        tint?: string | null;
        /** the link's own icon choice (Shortcut.icon): an uploaded picture or another site's icon */
        custom?: string;
        /** look up the site's own icon; off, a link without a custom icon shows its letter */
        auto?: boolean;
    };
    let { url, title = "", size = 48, contained = false, tint = null, custom: ref = "", auto = true }: Props = $props();

    // logos sit at this share of their optical size inside a container
    const INSET = 0.6;


    let found = $state<SiteIcon | null>(null) as SiteIcon | null;

    // the link's own choice comes first, even over the local tiles below (a router, a dev
    // server); a picture this device doesn't have falls back to the automatic icon
    let custom = $state<SiteIcon | null>(null) as SiteIcon | null;
    let customDone = $state(true);
    $effect(() => {
        custom = null;
        customDone = !ref;
        if (!ref) return;
        let alive = true;
        customIcon(ref).then((i) => {
            if (!alive) return;
            custom = i;
            customDone = true;
        });
        return () => (alive = false);
    });

    const icon = $derived(custom ?? found);

    const dark = $derived(isDark());

    // A tile of our own instead of a favicon: a dev server on this machine (code glyph and
    // its port), or one of the browser's own pages (the Helium mark and the page's name).
    const local = $derived.by(() => {
        if (custom || !customDone || !auto) return null;
        try {
            const u = new URL(url);
            if (INTERNAL_SCHEMES.includes(u.protocol)) {
                return { internal: true, label: "" }; // the name under the tile already says which
            }
            const h = u.hostname.replace(/\.+$/, "");
            const isLocal =
                h === "localhost" || h.endsWith(".localhost") || h === "[::1]" || h === "0.0.0.0" || /^127\./.test(h);
            return isLocal ? { internal: false, label: u.port } : null;
        } catch {
            return null;
        }
    });

    $effect(() => {
        void perms.epoch; // look again when access to sites changes
        if (local || custom || !customDone) return;
        if (!auto) return void (found = { src: "", fullBleed: false });
        let alive = true;
        siteIcon(url).then((i) => alive && (found = i));
        return () => (alive = false);
    });

    const src = $derived(icon?.src ? (dark && icon.dark ? icon.dark : icon.src) : "");
    const opaque = $derived(!!icon && (icon.fullBleed || !!icon.fit?.f));

    // white app icons on a dark container plate: show just the artwork instead
    let plain: { src: string; fit: Fit } | null = $state(null);
    $effect(() => {
        plain = null;
        if (!contained || !dark || tint || !opaque || !src) return;
        let alive = true;
        knockout(src).then(async (k) => {
            if (!k || !alive) return;
            const shape = await measure(k);
            if (alive && shape) plain = { src: k, fit: shape.fit };
        });
        return () => (alive = false);
    });

    const transform = $derived.by(() => {
        if (!icon?.src) return "";
        if (plain) {
            const f = plain.fit;
            return `scale(${f.s * INSET}) translate(${f.x * 100}%, ${f.y * 100}%)`;
        }
        const fit = icon.fit ?? { s: 0.82, x: 0, y: 0 };
        // app icons and filled-square logos already are a tile: let them become the container
        if (contained && (icon.fullBleed || fit.f)) {
            return `scale(${1.02 / (fit.b ?? 1)}) translate(${fit.x * 100}%, ${fit.y * 100}%)`;
        }
        const k = contained ? INSET : 1;
        return `scale(${fit.s * k}) translate(${fit.x * 100}%, ${fit.y * 100}%)`;
    });

    let mask = $state("");
    // the colored icon stays hidden while the mask is being made, unless it cannot be made
    let maskFailed = $state(false);
    $effect(() => {
        mask = tint && src ? cachedMask(src, opaque) : "";
        maskFailed = false;
        if (!tint || !src) return;
        let alive = true;
        tintMask(src, opaque).then((m) => alive && (mask = m), () => alive && (maskFailed = true));
        return () => (alive = false);
    });

    const host = $derived.by(() => {
        try {
            return new URL(url).hostname.replace(/^www\./, "");
        } catch {
            return url;
        }
    });
    const letter = $derived((title || host).trim().charAt(0).toUpperCase() || "?");
    const hue = $derived.by(() => {
        let h = 7;
        for (let i = 0; i < host.length; i++) h = (h * 31 + host.charCodeAt(i)) % 360;
        return h;
    });
    const colorPlate = $derived(
        !!local?.internal &&
            !tint &&
            (brandState.id === "custom" || brandState.style === "color" || !getBrowserMeta(brandState.id).hasColor),
    );
</script>

<span
    class={["site-icon", contained && "contained", (local || (icon && !icon.src)) && "letter", local && "local", local?.internal && "internal", colorPlate && "plate", tint && "tint", !icon && !local && "loading"]}
    style:--size="{size}px"
    style:--hue={hue}
    style:--tint={tint}
    aria-hidden="true"
>
    {#if local}
        {#if local.internal}
            {#if tint && brandState.id === "custom" && brandState.customLogo}
                <span
                    class="tinted custom-tint"
                    style:background-color={tint}
                    style:mask-image="url({brandState.customLogo})"
                ></span>
            {:else}
                <BrowserLogo
                    id={brandState.id}
                    style={brandState.style}
                    height={Math.round(size * (colorPlate ? 0.62 : 0.5))}
                    customSrc={brandState.customLogo}
                    tint={!!tint}
                />
            {/if}
        {:else}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="m8 7-5 5 5 5M16 7l5 5-5 5" />
            </svg>
        {/if}
        {#if local.label}
            <span class="port">{local.label}</span>
        {/if}
    {:else if icon?.src}
        <!-- both stay mounted so switching single-color mode crossfades -->
        <img
            class={[icon.fullBleed && !plain && "app", tint && !maskFailed && "hidden"]}
            src={plain?.src ?? src}
            alt=""
            decoding="async"
            draggable="false"
            style:transform={transform}
        />
        {#if tint && mask}
            <span
                class={["tinted", opaque && "app"]}
                style:background-color={tint}
                style:mask-image="url({mask})"
                style:transform={transform}
                transition:fade={{ duration: 250 }}
            ></span>
        {/if}
    {:else if icon}
        {letter}
    {/if}
</span>

<style>
    .site-icon {
        position: relative;
        transition:
            background-color calc(0.25s * var(--motion, 1)),
            box-shadow calc(0.25s * var(--motion, 1));
        display: grid;
        place-items: center;
        flex-shrink: 0;
        width: var(--size);
        height: var(--size);
        border-radius: calc(var(--size) * 0.28);
    }

    img {
        /* explicit size: a percentage height doesn't resolve in the grid cell,
           and tall SVGs would then grow to their own aspect ratio */
        width: var(--size);
        height: var(--size);
        object-fit: contain;
        animation: appear calc(0.25s * var(--motion, 1)) ease;
        transition:
            transform calc(0.25s * var(--motion, 1)) ease,
            opacity calc(0.25s * var(--motion, 1)) ease,
            border-radius calc(0.25s * var(--motion, 1)) ease;
    }

    img,
    .tinted {
        grid-area: 1 / 1;
    }

    img.hidden {
        animation: none;
        opacity: 0;
    }

    img.app {
        border-radius: 22%;
    }

    .contained {
        overflow: hidden;
        background: var(--icon-plate, #fff);
        box-shadow:
            inset 0 1px 0 rgb(255 255 255 / 0.72),
            0 0 0 1px var(--icon-plate-edge, rgb(0 0 0 / 0.06)),
            var(--shadow-tile);
    }

    .contained img.app {
        border-radius: 0;
    }

    :global(:root[data-dark]) .contained {
        --icon-plate: color-mix(in srgb, var(--primary) 12%, var(--background));
        --icon-plate-edge: color-mix(in srgb, var(--primary) 10%, transparent);
        box-shadow:
            inset 0 1px 0 rgb(255 255 255 / 0.1),
            0 0 0 1px var(--icon-plate-edge),
            var(--shadow-tile);
    }

    @media (prefers-color-scheme: dark) {
        :global(:root:not([data-light])) .contained {
            --icon-plate: color-mix(in srgb, var(--primary) 12%, var(--background));
            --icon-plate-edge: color-mix(in srgb, var(--primary) 10%, transparent);
            box-shadow:
                inset 0 1px 0 rgb(255 255 255 / 0.1),
                0 0 0 1px var(--icon-plate-edge),
                var(--shadow-tile);
        }
    }

    .tinted.app {
        border-radius: 22%;
    }

    .tinted {
        transition:
            transform calc(0.25s * var(--motion, 1)) ease,
            background-color calc(0.25s * var(--motion, 1)) ease;
        display: block;
        width: var(--size);
        height: var(--size);
        mask-size: 100% 100%;
        mask-repeat: no-repeat;
        animation: appear calc(0.25s * var(--motion, 1)) ease;
    }

    .letter {
        background: var(--tint, oklch(0.62 0.13 var(--hue)));
        color: #fff;
        font-size: calc(var(--size) * 0.44);
        font-weight: 500;
        line-height: 1;
        letter-spacing: 0;
    }

    .local {
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: calc(var(--size) * 0.02);
        animation: appear calc(0.25s * var(--motion, 1)) var(--ease-out);
    }

    .local svg {
        width: 46%;
        height: 46%;
    }

    /* the browser's own pages wear Helium's blue (and its paired ink so Black stays legible) */
    .internal {
        background: var(--tint, var(--helium-blue, #3450d1));
        color: var(--white);
    }

    /* in color/custom mode the mark sits on a light plate, like an app icon */
    .internal.plate {
        background: #fff;
        color: #111;
    }

    .tinted.custom-tint {
        width: 62%;
        height: 62%;
        mask-position: center;
        mask-size: contain;
    }

    .port {
        font-size: calc(var(--size) * 0.2);
        font-weight: 600;
        line-height: 1;
        font-variant-numeric: tabular-nums;
        letter-spacing: 0.02em;
    }

    .letter.tint {
        color: var(--background);
        font-weight: 600;
    }

    .loading {
        /* cached icons arrive within a frame or two; don't flash a placeholder for them */
        background: var(--helium-elevated-10);
        animation: pulse 1.2s ease-in-out 0.3s infinite;
    }

    @media (prefers-reduced-motion: reduce) {
        .loading {
            animation: none;
        }
    }

    /* like Prism's CopyIcon swap; `scale` so the fit transform stays intact */
    @keyframes appear {
        from {
            opacity: 0;
            scale: 0.8;
        }
    }

    @keyframes pulse {
        50% {
            opacity: 0.5;
        }
    }
</style>

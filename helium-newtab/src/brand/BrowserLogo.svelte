<script lang="ts">
    import { HeliumLogo } from "@imput/helium-prism";
    import ChromeLogo from "../ChromeLogo.svelte";
    import { COLOR_SVG_ASPECT, COLOR_SVG_STRINGS, MONO_ICONS } from "./brandIcons";
    import { encodeSvgDataUrl, getBrowserMeta, type BrowserId, type LogoStyle } from "./brands";

    let {
        id,
        style = "mono",
        height = 40,
        text = false,
        customSrc = null,
        tint = false,
        tintColor = null,
    }: {
        id: BrowserId | "custom";
        style?: LogoStyle;
        height?: number;
        text?: boolean;
        customSrc?: string | null;
        tint?: boolean;
        tintColor?: string | null;
    } = $props();

    const cssHeight = $derived(`${height}px`);
    const meta = $derived(id === "custom" ? null : getBrowserMeta(id));
    const useMono = $derived(tint || style === "mono" || !meta?.hasColor);
    const monoIcon = $derived(id === "custom" ? null : MONO_ICONS[id]);
    const colorRaw = $derived(id !== "custom" && !useMono && id !== "chrome" ? COLOR_SVG_STRINGS[id] : undefined);
    const colorSrc = $derived(colorRaw ? encodeSvgDataUrl(colorRaw) : null);
    const colorAspect = $derived((id !== "custom" && COLOR_SVG_ASPECT[id]) || 1);
</script>

{#if id === "custom" && customSrc}
    <span class="browser-logo" style:height={cssHeight} aria-hidden="true">
        <img
            class="custom"
            src={customSrc}
            alt=""
            decoding="async"
            draggable="false"
            style:height={cssHeight}
            style:max-width="{Math.round(height * 4)}px"
        />
    </span>
{:else if id === "helium" && useMono}
    <span class="browser-logo" style:height={cssHeight} style:color={tintColor || undefined} aria-hidden="true">
        <HeliumLogo height={cssHeight} {text} />
    </span>
{:else if id === "chrome" && !useMono}
    <ChromeLogo height={cssHeight} {text} />
{:else if meta}
    <span
        class="browser-logo"
        class:wordmark={text}
        style:height={cssHeight}
        style:color={useMono && tintColor ? tintColor : undefined}
        aria-hidden="true"
    >
        {#if colorSrc}
            <img class="mark" src={colorSrc} style:aspect-ratio={colorAspect} alt="" decoding="async" draggable="false" />
        {:else if monoIcon}
            <svg class="mark" viewBox={monoIcon.viewBox} fill="currentColor">
                <path d={monoIcon.d} />
            </svg>
        {/if}
        {#if text}
            <span class="label" style:font-size="{Math.round(height * 0.62)}px">{meta.shortName}</span>
        {/if}
    </span>
{/if}

<style>
    .browser-logo {
        display: inline-flex;
        align-items: center;
        flex: 0 0 auto;
        max-width: 100%;
        color: inherit;
    }

    .browser-logo.wordmark {
        gap: 0.28em;
    }

    .mark {
        display: block;
        width: auto;
        height: 100%;
        max-width: 100%;
        object-fit: contain;
    }

    .custom {
        display: block;
        width: auto;
        max-width: 100%;
        object-fit: contain;
    }

    .label {
        font-weight: 500;
        letter-spacing: -0.025em;
        line-height: 1;
        white-space: nowrap;
        color: currentColor;
    }
</style>

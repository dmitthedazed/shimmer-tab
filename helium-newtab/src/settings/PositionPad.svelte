<script lang="ts">
    // Where the page sits, picked on a small picture of the window: across and height at once.
    import { t } from "../i18n";
    import type { Settings } from "../storage.svelte";
    import { arrows } from "./radios";

    let { settings = $bindable(), onchange }: { settings: Settings; onchange: () => void } = $props();

    const across = ["left", "center", "right"] as const;
    const heights = ["top", "center", "bottom"] as const;
    const spots = heights.flatMap((valign) => across.map((align) => ({ valign, align })));
    const name = (valign: (typeof heights)[number], align: (typeof across)[number]) =>
        valign === align ? t("center") : `${t(valign)}, ${t(align)}`;
    const col = $derived(Math.max(0, across.indexOf(settings.align)));
    const row = $derived(Math.max(0, heights.indexOf(settings.valign)));
</script>

<div class="pad" dir="ltr" role="radiogroup" tabindex="-1" aria-label={t("position")} onkeydown={arrows(3, true)}>
    <span
        class="thumb"
        style:transform="translate3d({col * 36}px, {row * 22}px, 0)"
        aria-hidden="true"
    ></span>
    {#each spots as { valign, align } (valign + align)}
        {@const on = settings.valign === valign && settings.align === align}
        <button
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={name(valign, align)}
            title={name(valign, align)}
            tabindex={on ? 0 : -1}
            onclick={() => {
                settings.valign = valign;
                settings.align = align;
                onchange();
            }}
        ><i></i></button>
    {/each}
</div>

<style>
    .pad {
        position: relative;
        display: grid;
        grid-template-columns: repeat(3, 36px);
        padding: 3px;
        border-radius: 11px;
        background: var(--helium-elevated-7);
        outline: none;
    }

    /* single morphing pill that glides to the selected spot in sync with the page FLIP */
    .thumb {
        position: absolute;
        top: 10px;
        left: 10px;
        width: 22px;
        height: 8px;
        border-radius: 4px;
        background: var(--helium-elevated);
        box-shadow: var(--shadow-control);
        pointer-events: none;
        transition: transform calc(0.28s * var(--motion, 1)) var(--ease-out);
    }

    button {
        position: relative;
        justify-content: center;
        height: 22px;
        min-height: 0;
        padding: 0;
        border-radius: 7px;
        background: none !important;
    }

    button:active {
        transform: none;
    }

    button:focus-visible {
        outline-offset: -1px;
    }

    i {
        width: 5px;
        height: 5px;
        border-radius: 3px;
        background: var(--helium-elevated-40);
        transition:
            transform calc(0.16s * var(--motion, 1)) var(--ease-out),
            opacity calc(0.16s * var(--motion, 1)) var(--ease-out),
            background-color calc(0.16s * var(--motion, 1)) var(--ease-out);
    }

    button:hover i {
        background: var(--secondary);
        transform: scale(1.25);
    }

    [aria-checked="true"] i {
        opacity: 0;
    }

    @media (prefers-reduced-motion: reduce) {
        .thumb,
        i {
            transition: none;
        }
    }
</style>

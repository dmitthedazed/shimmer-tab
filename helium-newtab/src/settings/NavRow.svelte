<script lang="ts">
    // A row that opens a page of the settings. With `checked` it also turns the thing itself on
    // and off, so that never takes a trip to the page.
    import type { Snippet } from "svelte";
    import Switch from "./Switch.svelte";

    type Props = {
        /** the page it opens; the focus comes back here from it */
        page: string;
        name: string;
        desc?: string;
        icon: Snippet;
        onopen: () => void;
        checked?: boolean;
        onchange?: (on: boolean) => void;
    };
    let { page, name, desc, icon, onopen, checked = $bindable(), onchange }: Props = $props();
</script>

<div class="nav">
    <button type="button" class="open" data-page={page} onclick={onopen}>
        <span class="icon" aria-hidden="true">{@render icon()}</span>
        <span class="text">
            <span class="name">{name}</span>
            {#if desc}<span class="desc">{desc}</span>{/if}
        </span>
        <svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6l-6 6" /></svg>
    </button>
    {#if checked !== undefined}
        <span class="switch"><Switch bind:checked label={name} {onchange} /></span>
    {/if}
</div>

<style>
    .nav {
        display: flex;
        align-items: stretch;
        overflow: hidden;
    }

    .open {
        flex: 1;
        gap: 12px;
        min-width: 0;
        min-height: 46px;
        padding-block: 6px;
        padding-inline: 14px 12px !important;
        border-radius: 0;
        background: none !important;
        font-size: 15px;
        text-align: start;
    }

    .open:hover {
        background: var(--helium-elevated-7) !important;
    }

    .open:active {
        background: var(--helium-elevated-10) !important;
        transform: none;
    }

    .open:focus-visible {
        outline-offset: -2px;
        border-radius: inherit;
    }

    .icon {
        display: grid;
        flex: none;
        place-items: center;
        width: 20px;
        height: 20px;
        color: var(--secondary);
        transition: color calc(0.18s * var(--motion, 1)) var(--ease-out);
    }

    .open:hover .icon {
        color: var(--primary);
    }

    .icon :global(svg) {
        width: 20px;
        height: 20px;
        stroke-width: 1.8px;
    }

    .text {
        display: flex;
        flex: 1;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
    }

    .desc {
        font-size: 13px;
        color: var(--secondary);
    }

    .chevron {
        flex: none;
        width: 16px;
        height: 16px;
        color: var(--tertiary);
        transition:
            translate calc(0.18s * var(--motion, 1)) var(--ease-out),
            color calc(0.18s * var(--motion, 1)) var(--ease-out);
    }

    .open:hover .chevron {
        color: var(--primary);
        translate: 2px 0;
    }

    :global(:dir(rtl)) .chevron {
        scale: -1 1;
    }

    :global(:dir(rtl)) .open:hover .chevron {
        translate: -2px 0;
    }

    .switch {
        display: flex;
        align-items: center;
        padding-inline: 13px 14px;
        /* a hairline between the two targets, short of the row's edges */
        background: linear-gradient(var(--helium-elevated-15), var(--helium-elevated-15)) 0 50% / 1px 20px no-repeat;
    }

    :global(:dir(rtl)) .switch {
        background-position: 100% 50%;
    }

    .switch:hover :global(.track:not(.on)) {
        background-color: var(--helium-elevated-40);
    }

    @media (prefers-reduced-motion: reduce) {
        .icon,
        .chevron {
            transition: none;
        }
    }
</style>

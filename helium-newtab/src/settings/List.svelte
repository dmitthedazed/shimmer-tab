<script lang="ts">
    import type { Snippet } from "svelte";
    import { pop } from "../motion";

    /** pops in and out with the option that reveals it */
    let { animate = false, children }: { animate?: boolean; children: Snippet } = $props();
</script>

<div class="list" transition:pop|global={animate ? { from: 0.96, duration: 150 } : { duration: 0 }}>
    {@render children()}
</div>

<style>
    /* grouped Prism cards: 2px apart, big radius only on the outer corners */
    .list {
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    /* options that open up under another one sit in a .more group (motion.ts grow) and
       still read as cards of this list */
    .list :global(.more) {
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    .list > :global(:not(.more)),
    .list :global(.more > :not(.more)) {
        border-radius: 5px;
        background-color: var(--helium-elevated-7);
    }

    .list > :global(:first-child:not(.more)),
    .list > :global(.more:first-child > :first-child:not(.more)) {
        border-top-left-radius: 14px;
        border-top-right-radius: 14px;
    }

    .list > :global(:last-child:not(.more)),
    .list > :global(.more:last-child > :last-child:not(.more)),
    .list > :global(.more:last-child > .more:last-child > :last-child) {
        border-bottom-left-radius: 14px;
        border-bottom-right-radius: 14px;
    }

    /* options of something that is off right now: there, but not in play */
    .list :global(.more.off) {
        opacity: 0.45;
    }

    .list :global(.more) {
        transition: opacity calc(0.2s * var(--motion, 1));
    }

    .list :global(.toggle-button) {
        min-height: 48px;
        padding: 9px 14px;
    }

    .list :global(.toggle-button:active) {
        transform: none;
        background-color: var(--helium-elevated-15);
    }

    .list :global(h4) {
        font-size: 15px;
    }

    .list :global(p) {
        font-size: 13px;
    }

    .list :global(.row) {
        --row-height: 48px;
        --row-padding: 6px 10px 6px 14px;
    }

    /* controls a step below Prism's page size, so a row stays one line high */
    .list :global(.control .button) {
        --size: 34px;
        padding: 6px 14px;
        font-size: 14px;
    }

    .list :global(.control .dropdown) {
        --dropdown-height: 34px;
        --dropdown-padding-inline: 12px;
        --dropdown-icon-size: 16px;
    }

    .list :global(.control select) {
        font-size: 14px;
    }

    .list :global(.control .input-field) {
        --input-padding: 8px 12px;
        min-height: 34px;
    }

    .list :global(.danger) {
        color: #fff;
        background-color: #e5484d !important;
        transition:
            background-color calc(0.16s * var(--motion, 1)) var(--ease-out),
            transform calc(0.16s * var(--motion, 1)) var(--ease-out);
    }

    .list :global(.danger:hover) {
        background-color: var(--danger-hover) !important;
    }

    .list :global(.danger:active) {
        background-color: var(--danger-press) !important;
    }
</style>

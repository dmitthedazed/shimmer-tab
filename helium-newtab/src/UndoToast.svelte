<script lang="ts">
    import { IconX } from "@imput/helium-prism";
    import { t } from "./i18n";
    import { panelPop } from "./motion";
    import { dropUndo, holdUndo, runUndo, undo } from "./undo.svelte";
</script>

<!-- bottom left, clear of the corner buttons and above the settings panel -->
{#if undo.restore}
    {#key undo.id}
        <div
            class="undo-toast floating-notice glass-surface"
            role="status"
            aria-live="polite"
            aria-atomic="true"
            transition:panelPop
            onpointerenter={() => holdUndo(true)}
            onpointerleave={() => holdUndo(false)}
            onfocusin={() => holdUndo(true)}
            onfocusout={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && holdUndo(false)}
        >
            <span class="text">{undo.text}</span>
            <button type="button" class="notice-link" onclick={runUndo}>{t("undo")}</button>
            <button type="button" class="notice-close" aria-label={t("dismiss")} onclick={dropUndo}><IconX /></button>
            {#key undo.run}
                <span
                    class={["timer", undo.held && "paused"]}
                    style:--life="{undo.duration}ms"
                    aria-hidden="true"
                ></span>
            {/key}
        </div>
    {/key}
{/if}

<style>
    .undo-toast {
        inset-inline-start: 16px;
        bottom: 16px;
        z-index: 6;
        /* leaves the two corner buttons free */
        max-width: min(420px, calc(100vw - 132px));
        overflow: hidden;
        border-end-start-radius: 6px;
        transform-origin: bottom left;
        line-height: 1.35;
    }

    :global(:dir(rtl)) .undo-toast {
        transform-origin: bottom right;
    }

    .text {
        min-width: 0;
    }

    .timer {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        height: 2px;
        background: var(--helium-elevated);
        opacity: 0.65;
        transform-origin: left center;
        pointer-events: none;
        animation: countdown var(--life) linear forwards;
    }

    :global(:dir(rtl)) .timer {
        transform-origin: right center;
    }

    .timer.paused {
        animation-play-state: paused;
    }

    @keyframes countdown {
        from {
            transform: scaleX(1);
        }
        to {
            transform: scaleX(0);
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .timer {
            display: none;
        }
    }
</style>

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
            class="undo-toast"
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
            <button type="button" class="link" onclick={runUndo}>{t("undo")}</button>
            <button type="button" class="close" aria-label={t("dismiss")} onclick={dropUndo}><IconX /></button>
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
        position: fixed;
        left: 16px;
        bottom: 16px;
        z-index: 6;
        display: flex;
        align-items: center;
        gap: var(--gap-2);
        /* leaves the two corner buttons free */
        max-width: min(420px, calc(100vw - 132px));
        padding: 8px 8px 8px 16px;
        overflow: hidden;
        border-radius: 16px;
        border-bottom-left-radius: 6px;
        background: var(--surface-glass-bg);
        backdrop-filter: var(--glass-filter);
        outline: 1.5px solid var(--surface-edge);
        outline-offset: -1.5px;
        box-shadow: var(--surface-shadow-glass);
        transform-origin: bottom left;
        font-size: 14px;
        line-height: 1.35;
        color: var(--secondary);
    }

    .text {
        min-width: 0;
    }

    .link {
        all: unset;
        flex: none;
        padding: 4px 6px;
        margin: -4px -2px;
        border-radius: 6px;
        cursor: pointer;
        color: var(--primary);
        font-weight: 500;
        text-decoration: underline;
        text-decoration-color: var(--tertiary);
        text-underline-offset: 3px;
        white-space: nowrap;
        transition:
            text-decoration-color calc(0.16s * var(--motion, 1)) var(--ease-out),
            background-color calc(0.16s * var(--motion, 1)) var(--ease-out);
    }

    .link:hover {
        text-decoration-color: currentColor;
        background: var(--helium-elevated-7);
    }

    .link:focus-visible {
        outline: 2px solid var(--primary);
    }

    .close {
        all: unset;
        flex: none;
        display: grid;
        place-items: center;
        width: 28px;
        height: 28px;
        border-radius: 50%;
        cursor: pointer;
        color: var(--tertiary);
        transition:
            background-color calc(0.16s * var(--motion, 1)) var(--ease-out),
            color calc(0.16s * var(--motion, 1)) var(--ease-out),
            transform calc(0.16s * var(--motion, 1)) var(--ease-out);
    }

    .close:active {
        transform: scale(0.92);
    }

    .close:hover,
    .close:focus-visible {
        color: var(--primary);
        background: var(--helium-elevated-10);
    }

    .close :global(svg) {
        width: 14px;
        height: 14px;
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
        .link,
        .close {
            transition: none;
        }
    }
</style>

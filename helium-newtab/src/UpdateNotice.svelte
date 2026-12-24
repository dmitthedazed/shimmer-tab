<script lang="ts">
    import { IconX } from "@imput/helium-prism";
    import { t } from "./i18n";
    import { panelPop } from "./motion";
    import type { Notice } from "./updates";

    // an update, or Speed switched on because the device struggled (perf.ts)
    type Props = {
        notice: Notice | { kind: "speed" };
        ondismiss: () => void;
        onundo?: () => void;
    };
    let { notice, ondismiss, onundo }: Props = $props();
</script>

<div class="notice" role="status" aria-live="polite" aria-atomic="true" transition:panelPop>
    {#if notice.kind === "speed"}
        <span class="text wrap">{t("speed_auto")}</span>
        <button type="button" class="link" onclick={onundo}>{t("undo")}</button>
    {:else}
        {#if notice.kind === "updated" && notice.thanks}
            <span class="text wrap">
                <strong>{t("thanks_title")}</strong>
                {t("thanks_text")}
            </span>
        {:else}
            <span class="text">
                {notice.kind === "updated" ? t("updated_to", { version: notice.version }) : t("update_out", { version: notice.version })}
            </span>
        {/if}
        <a class="link" href={notice.url} target="_blank" rel="noopener" onclick={ondismiss}>
            {notice.kind === "updated" ? t("whats_new") : t("view_release")}
        </a>
    {/if}
    <button type="button" class="close" aria-label={t("dismiss")} onclick={ondismiss}><IconX /></button>
</div>

<style>
    .text {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .text.wrap {
        max-width: 300px;
        white-space: normal;
        line-height: 1.35;
    }

    strong {
        display: block;
        margin-bottom: 1px;
        font-weight: 500;
        color: var(--primary);
    }

    /* grows out of the settings button like Prism's tooltip, the corner at the button sharp;
       same surface and anchor as the settings panel */
    .notice {
        position: fixed;
        right: 16px;
        bottom: 68px;
        z-index: 3;
        display: flex;
        align-items: center;
        gap: var(--gap-2);
        max-width: calc(100vw - 32px);
        padding: 8px 8px 8px 16px;
        border-radius: 16px;
        border-bottom-right-radius: 6px;
        background: var(--surface-glass-bg);
        backdrop-filter: var(--glass-filter);
        outline: 1.5px solid var(--surface-edge);
        outline-offset: -1.5px;
        box-shadow: var(--surface-shadow-glass);
        transform-origin: bottom right;
        font-size: 14px;
        color: var(--secondary);
    }

    .link {
        all: unset;
        flex: none;
        padding: 4px 6px;
        margin: -4px -2px;
        cursor: pointer;
        border-radius: 6px;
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

    .link:focus-visible {
        outline: 2px solid var(--primary);
        outline-offset: 2px;
    }

    .link:hover {
        text-decoration-color: currentColor;
        background: var(--helium-elevated-7);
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

    @media (prefers-reduced-motion: reduce) {
        .link,
        .close {
            transition: none;
        }
    }
</style>

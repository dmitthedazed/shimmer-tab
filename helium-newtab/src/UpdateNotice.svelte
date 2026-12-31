<script lang="ts">
    import { IconX } from "@imput/helium-prism";
    import { t } from "./i18n";
    import { panelPop } from "./motion";
    import type { Notice } from "./updates";

    // an update, Speed switched on because the device struggled (perf.ts), or settings too big to
    // sync (storage.svelte.ts)
    type Props = {
        notice: Notice | { kind: "speed" | "full" };
        ondismiss: () => void;
        onundo?: () => void;
    };
    let { notice, ondismiss, onundo }: Props = $props();
</script>

<div class="notice floating-notice glass-surface" role="status" aria-live="polite" aria-atomic="true" transition:panelPop>
    {#if notice.kind === "speed"}
        <span class="text wrap">{t("speed_auto")}</span>
        <button type="button" class="notice-link" onclick={onundo}>{t("undo")}</button>
    {:else if notice.kind === "full"}
        <span class="text wrap">{t("sync_full")}</span>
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
        <a class="notice-link" href={notice.url} target="_blank" rel="noopener" onclick={ondismiss}>
            {notice.kind === "updated" ? t("whats_new") : t("view_release")}
        </a>
    {/if}
    <button type="button" class="notice-close" aria-label={t("dismiss")} onclick={ondismiss}><IconX /></button>
</div>

<style>
    /* grows out of the settings button like Prism's tooltip, the corner at the button sharp */
    .notice {
        inset-inline-end: 16px;
        bottom: 68px;
        z-index: 3;
        max-width: calc(100vw - 32px);
        border-end-end-radius: 6px;
        transform-origin: bottom right;
    }

    :global(:dir(rtl)) .notice {
        transform-origin: bottom left;
    }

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
</style>

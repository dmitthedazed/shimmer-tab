<script lang="ts">
    // Stands in for the tiles of a bookmark folder that has none to show, and says why.
    import { Button } from "@imput/helium-prism";
    import { bookmarksState, contents } from "./bookmarks.svelte";
    import { t } from "./i18n";
    import { grant } from "./permissions.svelte";
    import type { Shortcut } from "./storage.svelte";

    type Props = { folder: Shortcut; /** pick the folder again */ onchoose: () => void };
    let { folder, onchoose }: Props = $props();

    const state = $derived(bookmarksState(folder));
</script>

{#if state === "denied"}
    <div class="note">
        <p>{t("bookmarks_denied")}</p>
        <Button onclick={() => grant("bookmarks")}>{t("bookmarks_allow")}</Button>
    </div>
{:else if state === "missing"}
    <div class="note">
        <p>{t("bookmarks_missing")}</p>
        <Button onclick={onchoose}>{t("bookmarks_choose")}</Button>
    </div>
{:else if state === "unsupported"}
    <div class="note"><p>{t("bookmarks_unsupported")}</p></div>
{:else if state === "ready" && !contents(folder).length}
    <div class="note"><p>{t("bookmarks_empty")}</p></div>
{/if}

<style>
    .note {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--gap-2);
        padding: var(--gap-2);
        color: var(--secondary);
        font-size: 14px;
        text-align: center;
    }

    p {
        margin: 0;
    }
</style>

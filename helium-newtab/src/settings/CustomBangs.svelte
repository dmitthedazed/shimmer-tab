<script lang="ts">
    // The user's own bangs; they come before the catalog's (bangs.svelte.ts).
    import { Button, Input } from "@imput/helium-prism";
    import { t } from "../i18n";
    import { pop } from "../motion";
    import { offerUndo } from "../undo.svelte";
    import { cleanTrigger, isSearchUrl, MAX_BANGS, type Settings } from "../storage.svelte";
    import Row from "../Row.svelte";
    import Section from "./Section.svelte";
    import List from "./List.svelte";

    let { settings = $bindable() }: { settings: Settings } = $props();

    let trigger = $state("");
    let service = $state("");
    let url = $state("");
    let error = $state("");

    function add(e: SubmitEvent) {
        e.preventDefault();
        const clean = cleanTrigger(trigger);
        const known = settings.customBangs.some((b) => b.trigger === clean);
        error = !clean
            ? t("bang_bad_trigger")
            : !isSearchUrl(url.trim())
              ? t("bang_bad_url")
              : !known && settings.customBangs.length >= MAX_BANGS
                ? t("bang_too_many", { count: MAX_BANGS })
                : "";
        if (error || !clean) return;
        const next = { trigger: clean, service: service.trim().slice(0, 40) || clean, url: url.trim() };
        settings.customBangs = [...settings.customBangs.filter((b) => b.trigger !== clean), next];
        trigger = service = url = "";
    }

    function remove(name: string) {
        const before = $state.snapshot(settings.customBangs);
        settings.customBangs = settings.customBangs.filter((b) => b.trigger !== name);
        offerUndo(t("bang_removed", { trigger: `!${name}` }), () => (settings.customBangs = before));
    }
</script>

<Section title={t("custom_bangs")}>
    <List>
        <form onsubmit={add}>
            <div class="pair">
                <Input small width="92px" bind:value={trigger} aria-label={t("bang_trigger")} placeholder="!aw" spellcheck="false" autocapitalize="off" />
                <Input small width="100%" bind:value={service} aria-label={t("name")} placeholder={t("name")} />
            </div>
            <div class="pair">
                <Input small width="100%" bind:value={url} aria-label={t("address")} placeholder="https://wiki.archlinux.org/?search=%s" spellcheck="false" autocapitalize="off" />
                <Button type="submit" disabled={!trigger.trim() || !url.trim()}>{t("add")}</Button>
            </div>
        </form>
        {#each settings.customBangs as bang (bang.trigger)}
            <Row name="!{bang.trigger}" desc={bang.service}>
                <Button transparent onclick={() => remove(bang.trigger)}>{t("remove")}</Button>
            </Row>
        {/each}
    </List>
    <p class="s-note" role={error ? "alert" : undefined}>{error || t("custom_bangs_desc")}</p>
</Section>

<style>
    form {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 12px;
    }

    .pair {
        display: flex;
        align-items: center;
        gap: 8px;
    }

    .pair > :global(.input-field) {
        min-width: 0;
        flex-shrink: 1;
    }

    .pair > :global(button) {
        flex-shrink: 0;
    }
</style>

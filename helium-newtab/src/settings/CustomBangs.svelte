<script lang="ts">
    // The user's own bangs; they come before the catalog's (bangs.svelte.ts).
    import { tick } from "svelte";
    import { Button, Input } from "@imput/helium-prism";
    import { t } from "../i18n";
    import { grow, still } from "../motion";
    import { offerUndo } from "../undo.svelte";
    import { cleanTrigger, isSearchUrl, MAX_BANGS, type Settings } from "../storage.svelte";
    import Row from "../Row.svelte";

    let { settings = $bindable() }: { settings: Settings } = $props();

    let adding = $state(false);
    let first: HTMLInputElement | undefined = $state();
    $effect(() => first?.focus({ preventScroll: true }));
    let trigger = $state("");
    let service = $state("");
    let url = $state("");
    let error = $state("");
    let errorEl: HTMLParagraphElement | undefined = $state();

    function clearError() {
        if (error) error = "";
    }

    async function add(e: SubmitEvent) {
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
        if (error || !clean) {
            await tick();
            errorEl?.scrollIntoView({ block: "nearest", behavior: still() ? "auto" : "smooth" });
            return;
        }
        const next = { trigger: clean, service: service.trim().slice(0, 40) || clean, url: url.trim() };
        settings.customBangs = [...settings.customBangs.filter((b) => b.trigger !== clean), next];
        trigger = service = url = "";
        adding = false;
    }

    function remove(name: string) {
        const before = $state.snapshot(settings.customBangs);
        settings.customBangs = settings.customBangs.filter((b) => b.trigger !== name);
        offerUndo(t("bang_removed", { trigger: `!${name}` }), () => (settings.customBangs = before));
    }
</script>

<div class="more" transition:grow>
    <Row name={t("custom_bangs")}>
        <Button aria-expanded={adding} onclick={() => ((adding = !adding), (error = ""))}>{adding ? t("cancel") : t("add")}</Button>
    </Row>
    {#if adding}
        <div class="more" transition:grow>
            <form onsubmit={add}>
                <div class="pair">
                    <Input small width="92px" bind:value={trigger} oninput={clearError} aria-label={t("bang_trigger")} placeholder="!aw" spellcheck="false" autocapitalize="off" bind:input={first} />
                    <Input small width="100%" bind:value={service} aria-label={t("name")} placeholder={t("name")} />
                </div>
                <div class="pair">
                    <Input small width="100%" bind:value={url} oninput={clearError} inputmode="url" aria-label={t("address")} placeholder="https://wiki.archlinux.org/?search=%s" spellcheck="false" autocapitalize="off" />
                    <Button type="submit" primary disabled={!trigger.trim() || !url.trim()}>{t("save")}</Button>
                </div>
                <p bind:this={errorEl} class:error={!!error} role={error ? "alert" : undefined}>{error || t("custom_bangs_desc")}</p>
            </form>
        </div>
    {/if}
    {#each settings.customBangs as bang (bang.trigger)}
        <Row name="!{bang.trigger}" desc={bang.service}>
            <Button transparent class="bang-remove" onclick={() => remove(bang.trigger)}>{t("remove")}</Button>
        </Row>
    {/each}
</div>

<style>
    form {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 12px;
    }

    p {
        padding: 0 4px;
    }

    p.error {
        color: var(--danger);
    }

    :global(.bang-remove:hover) {
        background: var(--danger-soft) !important;
        color: var(--danger) !important;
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

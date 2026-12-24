<script lang="ts">
    import { t } from "./i18n";
    import { Button, Text } from "@imput/helium-prism";
    import { panelPop, pop } from "./motion";
    import { trapFocus } from "./focusTrap";
    import { countLinks, parseShortcuts, type Shortcut } from "./storage.svelte";

    type Props = {
        items: Shortcut[];
        onchange?: () => void;
        onclose: () => void;
    };

    let { items = $bindable(), onchange, onclose }: Props = $props();

    let text = $state("");
    let fileInput: HTMLInputElement | undefined = $state();
    let area: HTMLTextAreaElement | undefined = $state();
    const found = $derived(text.trim() ? parseShortcuts(text) : []);
    const count = $derived(countLinks(found));

    $effect(() => area?.focus());

    async function pickFile(file: File | undefined) {
        if (file) text = await file.text();
        if (fileInput) fileInput.value = "";
    }

    function submit(e: SubmitEvent) {
        e.preventDefault();
        if (!found.length) return;
        items.push(...found);
        onchange?.();
        onclose();
    }
</script>

<svelte:window onkeydown={(e) => e.key === "Escape" && onclose()} />

<div class="scrim" role="presentation" onclick={onclose} transition:pop={{ from: 1, duration: 180 }}></div>
<div {@attach trapFocus} class="dialog" role="dialog" aria-modal="true" aria-label={t("add_shortcuts")} transition:panelPop>
    <form class="dialog-form" onsubmit={submit}>
    <Text variant="subheading">{t("add_shortcuts")}</Text>
    <label class="input-field">
        <textarea
            bind:this={area}
            bind:value={text}
            aria-label={t("shortcuts")}
            placeholder={"github.com\nNews bbc.com"}
            spellcheck="false"
            autocapitalize="off"
            rows="6"
        ></textarea>
    </label>
    <p class="hint" class:ready={found.length}>
        {#if found.length}
            {t("found_shortcuts", { count })}
        {:else}
            {t("add_shortcuts_hint")}
        {/if}
    </p>
    <input
        bind:this={fileInput}
        class="file"
        type="file"
        accept="application/json,text/plain,.json,.txt"
        onchange={(e) => pickFile(e.currentTarget.files?.[0])}
    />
    <div class="actions">
        <Button transparent onclick={() => fileInput?.click()}>{t("open_file")}</Button>
        <span class="spacer"></span>
        <Button onclick={onclose}>{t("cancel")}</Button>
        <Button primary type="submit" disabled={!found.length}>{t("add")}</Button>
    </div>
    </form>
</div>

<style>
    .dialog-form {
        display: contents;
    }
    .scrim {
        position: fixed;
        inset: 0;
        z-index: 10;
        background: var(--surface-scrim);
    }

    /* same surface as the settings panel */
    .dialog {
        position: fixed;
        top: 50%;
        left: 50%;
        z-index: 11;
        display: flex;
        flex-direction: column;
        gap: var(--gap-2);
        width: min(calc(100vw - 32px), 420px);
        padding: var(--gap-4);
        border-radius: var(--card-border-radius);
        background: var(--surface-dialog-bg);
        backdrop-filter: var(--glass-filter);
        outline: 1.5px solid var(--surface-edge);
        outline-offset: -1.5px;
        box-shadow: var(--surface-shadow-glass);
        translate: -50% -50%;
    }

    .input-field {
        padding: 13px 16px;
        align-items: stretch;
    }

    textarea {
        appearance: none;
        width: 100%;
        min-width: 0;
        resize: none;
        overscroll-behavior: contain;
        color: inherit;
        background: none;
        border: none;
        outline: none;
        font: inherit;
        font-size: 14px;
        font-weight: 500;
        line-height: 1.5;
    }

    textarea::placeholder {
        color: var(--tertiary);
        font-weight: 500;
    }

    .hint {
        margin: 0;
        padding: 0 var(--gap-1);
        color: var(--tertiary);
        font-size: 13px;
        transition: color calc(0.18s * var(--motion, 1)) var(--ease-out);
    }

    .hint.ready {
        color: var(--secondary);
    }

    .file {
        display: none;
    }

    .actions {
        display: flex;
        gap: var(--gap-1);
        margin-top: var(--gap-2);
    }

    .spacer {
        flex: 1;
    }
</style>

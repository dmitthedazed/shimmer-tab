<script lang="ts">
    import { onDestroy } from "svelte";
    import { Button, Link, Toggle } from "@imput/helium-prism";
    import { t } from "../i18n";
    import { pop } from "../motion";
    import { WEB } from "../permissions.svelte";
    import { fromZip } from "../updates";
    import { version } from "../../package.json";
    import { offerUndo } from "../undo.svelte";
    import { exportSettings, importSettings, resetSettings } from "../backup.svelte";
    import type { Settings } from "../storage.svelte";
    import Row from "../Row.svelte";
    import List from "./List.svelte";

    let { settings = $bindable(), emphasize }: { settings: Settings; emphasize: () => void } = $props();

    let importInput: HTMLInputElement | undefined = $state();
    let note = $state("");
    let noteError = $state(false);
    let confirmReset = $state(false);
    let resetTimer: ReturnType<typeof setTimeout> | undefined;
    onDestroy(() => clearTimeout(resetTimer));

    // a backup replaces everything: the old settings stay one Undo away
    const keep = () => {
        const before = $state.snapshot(settings);
        return () => {
            Object.assign(settings, before);
            note = "";
            noteError = false;
            emphasize();
        };
    };

    async function pickBackup(file: File | undefined) {
        if (!file) return;
        const restore = keep();
        const result = await importSettings(file, settings);
        noteError = !result.ok;
        note = result.ok ? "" : result.text;
        if (result.ok) offerUndo(result.text, restore);
        emphasize();
        if (importInput) importInput.value = "";
    }

    function reset() {
        clearTimeout(resetTimer);
        if (!confirmReset) {
            confirmReset = true;
            resetTimer = setTimeout(() => (confirmReset = false), 4000);
            return;
        }
        confirmReset = false;
        const restore = keep();
        note = "";
        noteError = false;
        offerUndo(resetSettings(settings), restore);
        emphasize();
    }
</script>

<List>
    <Row name={t("backup")} desc={t("backup_replaces")}>
        <div class="pair">
            <Button
                onclick={async () => {
                    noteError = false;
                    note = await exportSettings(settings);
                    emphasize();
                }}>{t("save")}</Button
            >
            <Button onclick={() => importInput?.click()}>{t("open")}</Button>
        </div>
    </Row>
    <Row name={t("defaults")} desc={t("reset_scope")}>
        <Button onclick={reset} class={[confirmReset && "danger"]}>
            {confirmReset ? t("sure") : t("reset")}
        </Button>
    </Row>
</List>
<input
    bind:this={importInput}
    class="s-file"
    type="file"
    accept="application/json,.json"
    onchange={(e) => pickBackup(e.currentTarget.files?.[0])}
/>
{#if note}
    {#key note}
        <p class={["s-note", noteError && "error"]} role={noteError ? "alert" : "status"} transition:pop={{ from: 0.96, duration: 150 }}>{note}</p>
    {/key}
{/if}

<List>
    {#if !WEB && fromZip()}
        <Toggle bind:checked={settings.updateCheck} onchange={emphasize} name={t("check_for_updates")} desc={t("updates_source")} />
    {/if}
    <!-- one row: name, version and author, the project page on the right -->
    <Row name="Shimmer Tab" desc="{t('version', { version })} · {t('made_by')} Dmytrii Savin">
        <Link href="https://github.com/dmitthedazed/shimmer-tab">GitHub</Link>
    </Row>
</List>

<style>
    .pair {
        display: flex;
        gap: var(--gap-1);
    }

    .error {
        color: var(--danger);
    }
</style>

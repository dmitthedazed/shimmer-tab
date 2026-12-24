<script lang="ts">
    // The file picker behind every way to add a wallpaper, with a note when a file won't do.
    import { t } from "../i18n";
    import { pop } from "../motion";
    import { addWallpaper, adjust, wallpaper } from "../wallpaper.svelte";
    import type { Settings } from "../storage.svelte";

    let { settings = $bindable(), emphasize }: { settings: Settings; emphasize: () => void } = $props();

    let input: HTMLInputElement | undefined = $state();
    let note = $state("");

    export const open = () => input?.click();

    async function add(files: FileList | null) {
        note = "";
        for (const file of files ?? []) {
            note = (await addWallpaper(file)) ?? "";
            if (note) break;
            settings.background = "image";
            emphasize();
        }
        // a phone's picture in a wide window shows only a strip: let them choose which
        if (files?.length === 1 && !note && (await visibleShare()) < 0.5) adjust.open = true;
        if (input) input.value = "";
    }

    /** how much of the picture fits in when it covers the window */
    async function visibleShare() {
        const img = new Image();
        img.src = wallpaper.url ?? "";
        await img.decode().catch(() => {});
        const k = img.naturalWidth / img.naturalHeight / (innerWidth / innerHeight);
        return k ? Math.min(k, 1 / k) : 1;
    }
</script>

<input
    bind:this={input}
    class="s-file"
    type="file"
    accept="image/*,video/*"
    aria-label={t("add")}
    multiple
    onchange={(e) => add(e.currentTarget.files)}
/>
{#if note}
    <p class="s-note add-error" role="alert" transition:pop={{ from: 0.96, duration: 150 }}>{note}</p>
{/if}

<style>
    .add-error {
        color: var(--danger);
    }
</style>

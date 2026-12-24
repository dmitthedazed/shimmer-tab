<script lang="ts">
    import { t } from "../i18n";
    import { isDark } from "../scheme.svelte";
    import { THEMES } from "../themes";
    import type { Settings } from "../storage.svelte";
    import Section from "./Section.svelte";

    let { settings = $bindable(), emphasize }: { settings: Settings; emphasize: () => void } = $props();

    // Prism's own colors (lock.css), for the Default tile
    const plain = $derived<Record<string, string>>(
        isDark()
            ? { "--bg-gradient-start": "#151932", "--bg-gradient-end": "#2d3c7f", "--helium-elevated": "#b3beec", "--primary": "#e3e6f2" }
            : { "--bg-gradient-start": "#f4f7ff", "--bg-gradient-end": "#acbbff", "--helium-elevated": "#3450d1", "--primary": "#0d1c64" },
    );
    const themes = $derived([
        { id: "", name: t("theme_default"), colors: plain },
        ...Object.entries(THEMES).map(([id, { name, colors }]) => ({ id, name, colors })),
    ]);

    // the name under the tiles: the hovered one's, or the chosen one's
    let hovered: string | null = $state(null);
    const shown = $derived(themes.find((x) => x.id === (hovered ?? settings.theme)) ?? themes[0]);

    function pick(id: string) {
        settings.theme = id;
        // one source of colors at a time
        if (id) settings.browserTheme = false;
        emphasize();
    }
</script>

<Section title={t("theme")}>
    <div class="themes" role="radiogroup" aria-label={t("theme")}>
        {#each themes as { id, name, colors } (id)}
            <button
                type="button"
                role="radio"
                aria-checked={settings.theme === id}
                aria-label={name}
                class={["theme", settings.theme === id && "active"]}
                style:--from={colors["--bg-gradient-start"]}
                style:--to={colors["--bg-gradient-end"]}
                style:--accent={colors["--helium-elevated"]}
                style:--ink={colors["--primary"]}
                onclick={() => pick(id)}
                onpointerenter={() => (hovered = id)}
                onpointerleave={() => (hovered = null)}
            >
                <i></i><i></i>
            </button>
        {/each}
    </div>
    <p class="name" aria-hidden="true">{shown.name}</p>
</Section>

<style>
    .themes {
        display: grid;
        grid-template-columns: repeat(7, minmax(0, 1fr));
        gap: 6px;
    }

    .theme {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        height: 32px;
        min-height: 0;
        padding: 0 !important;
        border: none;
        border-radius: 9px;
        background: linear-gradient(var(--from), var(--to)) !important;
        box-shadow: inset 0 0 0 1px rgb(128 128 128 / 0.25);
        cursor: pointer;
    }

    .theme.active {
        box-shadow:
            0 0 0 2px var(--background),
            0 0 0 4px var(--helium-elevated);
    }

    .theme:focus-visible {
        outline: 2px solid var(--primary);
        outline-offset: 4px;
    }

    i {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--accent);
    }

    i:last-child {
        background: var(--ink);
    }

    .name {
        margin: 8px 6px 0;
        font-size: 12px;
        line-height: 16px;
        color: var(--secondary);
    }
</style>

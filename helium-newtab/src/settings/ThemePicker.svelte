<script lang="ts">
    import { IconWorld } from "@imput/helium-prism";
    import { t } from "../i18n";
    import { grow } from "../motion";
    import { grant, WEB } from "../permissions.svelte";
    import { isDark } from "../scheme.svelte";
    import { THEMES } from "../themes";
    import type { Settings } from "../storage.svelte";
    import Row from "../Row.svelte";
    import Swatches from "../Swatches.svelte";
    import List from "./List.svelte";
    import Section from "./Section.svelte";
    import type { ThemeSource } from "./pages";
    import { arrows } from "./radios";

    type Props = { settings: Settings; emphasize: () => void; themeSource: ThemeSource };
    let { settings = $bindable(), emphasize, themeSource }: Props = $props();

    const BROWSER = "browser";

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

    // one source of colors at a time; a palette wins if an old setup has both (App.svelte)
    // "Colors from picture" goes before both, so then none is marked
    const chosen = $derived(
        settings.pictureColors && settings.background === "image"
            ? null
            : settings.theme || (settings.browserTheme && !WEB ? BROWSER : ""),
    );

    // the name by the heading: the hovered tile's, or the chosen one's
    let hovered: string | null = $state(null);
    const shown = $derived(hovered ?? chosen);
    const shownName = $derived(
        shown === null ? t("picture_colors") : shown === BROWSER ? t("browser_colors") : (themes.find((x) => x.id === shown) ?? themes[0]).name,
    );

    function pick(id: string) {
        settings.pictureColors = false;
        settings.browserTheme = id === BROWSER;
        settings.theme = id === BROWSER ? "" : id;
        // straight from the click (Chrome only prompts then); a refusal leaves the color below
        if (id === BROWSER) void grant("policy");
        emphasize();
    }

    // a few of Chromium's own theme seeds, for browsers without the policy
    const seeds = ["#3450d1", "#1a73e8", "#0b8043", "#c5221f", "#e8710a", "#9334e6", "#808080"].map((c) => ({
        value: c,
        label: c,
        color: c,
    }));
</script>

{#snippet tile(id: string, name: string, colors?: Record<string, string>)}
    <button
        type="button"
        role="radio"
        aria-checked={chosen === id}
        aria-label={name}
        tabindex={(chosen ?? "") === id ? 0 : -1}
        class={["theme", chosen === id && "active", !colors && "browser"]}
        style:--from={colors?.["--bg-gradient-start"]}
        style:--to={colors?.["--bg-gradient-end"]}
        style:--accent={colors?.["--helium-elevated"]}
        style:--ink={colors?.["--primary"]}
        onclick={() => pick(id)}
        onpointerenter={() => (hovered = id)}
        onpointerleave={() => (hovered = null)}
        onfocus={(e) => e.currentTarget.matches(":focus-visible") && (hovered = id)}
        onblur={() => (hovered = null)}
    >
        {#if colors}<i></i><i></i>{:else}<IconWorld />{/if}
    </button>
{/snippet}

<Section title={t("theme")} value={shownName}>
    <div class="themes" role="radiogroup" tabindex="-1" aria-label={t("theme")} onkeydown={arrows(8)}>
        {#each themes as { id, name, colors } (id)}
            {@render tile(id, name, colors)}
        {/each}
        {#if !WEB}{@render tile(BROWSER, t("browser_colors"))}{/if}
    </div>
    {#if chosen === BROWSER && themeSource && themeSource !== "policy"}
        <div transition:grow>
            <List>
                <Row name={t("theme_color")}>
                    <Swatches bind:value={settings.themeColor} presets={seeds} label={t("theme_color")} onchange={emphasize} />
                </Row>
            </List>
            <p class="s-note why">{t(themeSource === "no-access" ? "theme_needs_file_access" : "theme_no_browser_color")}</p>
        </div>
    {/if}
</Section>

<style>
    .themes {
        outline: none;
        display: grid;
        grid-template-columns: repeat(8, minmax(0, 1fr));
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
        box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.14);
        cursor: pointer;
        transition:
            transform calc(0.16s * var(--motion, 1)) var(--ease-out),
            box-shadow calc(0.16s * var(--motion, 1)) var(--ease-out);
    }

    :global(:root[data-light]) .theme {
        box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.1);
    }

    .theme:hover:not(.active) {
        transform: scale(1.06);
    }

    .theme:active {
        transform: scale(0.92);
    }

    .theme.browser {
        background: var(--helium-elevated-10) !important;
        color: var(--secondary);
    }

    .theme.browser:hover {
        color: var(--primary);
    }

    .theme.active,
    .theme.active:hover {
        box-shadow: 0 0 0 1.5px var(--background), 0 0 0 3px var(--helium-elevated);
    }

    .theme:focus-visible {
        outline: 2px solid var(--primary);
        outline-offset: 3px;
    }

    @media (prefers-reduced-motion: reduce) {
        .theme {
            transition: none;
        }
    }

    .why {
        margin-top: 6px;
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
</style>

<script lang="ts">
    // The first page: how the tab looks, then what is on it, each with a page of its own.
    import { IconSearch } from "@imput/helium-prism";
    import { t } from "../i18n";
    import { grow } from "../motion";
    import type { Settings } from "../storage.svelte";
    import type { WeatherProblem } from "../weather";
    import BackgroundPicker from "./BackgroundPicker.svelte";
    import List from "./List.svelte";
    import NavRow from "./NavRow.svelte";
    import ThemePicker from "./ThemePicker.svelte";
    import type { Page, ThemeSource } from "./pages";

    type Props = {
        settings: Settings;
        themeSource: ThemeSource;
        weatherIssue?: WeatherProblem;
        emphasize: () => void;
        go: (page: Page) => void;
    };
    let { settings = $bindable(), themeSource, weatherIssue = null, emphasize, go }: Props = $props();
</script>

{#snippet svg(paths: string[])}
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
        {#each paths as d (d)}<path {d} />{/each}
    </svg>
{/snippet}
{#snippet logoIcon()}{@render svg(["M12 17.75l-6.172 3.245l1.179 -6.873l-5 -4.867l6.9 -1l3.086 -6.253l3.086 6.253l6.9 1l-5 4.867l1.179 6.873z"])}{/snippet}
{#snippet searchIcon()}<IconSearch />{/snippet}
{#snippet shortcutsIcon()}{@render svg(["M4 5a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z", "M14 5a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z", "M4 15a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z", "M14 15a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z"])}{/snippet}
{#snippet clockIcon()}{@render svg(["M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0", "M12 7v5l3 3"])}{/snippet}
{#snippet weatherIcon()}{@render svg(["M6.657 18c-2.572 0 -4.657 -2.007 -4.657 -4.483c0 -2.475 2.085 -4.482 4.657 -4.482c.393 -1.762 1.794 -3.2 3.675 -3.773c1.88 -.572 3.956 -.193 5.444 1c1.488 1.19 2.162 3.007 1.77 4.769h.99c1.913 0 3.464 1.56 3.464 3.486c0 1.927 -1.551 3.487 -3.465 3.487h-11.878"])}{/snippet}
{#snippet layoutIcon()}{@render svg(["M12 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0", "M4 6l8 0", "M16 6l4 0", "M6 12a2 2 0 1 0 4 0a2 2 0 1 0 -4 0", "M4 12l2 0", "M10 12l10 0", "M15 18a2 2 0 1 0 4 0a2 2 0 1 0 -4 0", "M4 18l11 0", "M19 18l1 0"])}{/snippet}
{#snippet dataIcon()}{@render svg(["M6 4h10l4 4v10a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2", "M10 14a2 2 0 1 0 4 0a2 2 0 1 0 -4 0", "M14 4l0 4l-6 0l0 -4"])}{/snippet}

<BackgroundPicker bind:settings {emphasize} {weatherIssue} onpictures={() => go("pictures")} />
<ThemePicker bind:settings {emphasize} {themeSource} />

<List>
    <NavRow page="logo" name={t("logo")} icon={logoIcon} onopen={() => go("logo")} bind:checked={settings.logoShown} onchange={emphasize} />
    <NavRow
        page="search"
        name={t("search")}
        desc={settings.searchShown ? undefined : t("search_hidden_hint")}
        icon={searchIcon}
        onopen={() => go("search")}
        bind:checked={settings.searchShown}
        onchange={emphasize}
    />
    <NavRow page="shortcuts" name={t("shortcuts")} icon={shortcutsIcon} onopen={() => go("shortcuts")} bind:checked={settings.shortcuts} onchange={emphasize} />
    <NavRow page="clock" name={t("date_and_time")} icon={clockIcon} onopen={() => go("clock")} bind:checked={settings.clock} onchange={emphasize} />
    <NavRow
        page="weather"
        name={t("weather")}
        icon={weatherIcon}
        onopen={() => go("weather")}
        bind:checked={settings.weather}
        onchange={(on) => {
            emphasize();
            // nothing to show without a city: ask for it right away
            if (on && !settings.city.trim()) go("weather");
        }}
    />
</List>

<List>
    <NavRow page="layout" name={t("layout_and_effects")} icon={layoutIcon} onopen={() => go("layout")} />
    <NavRow page="data" name={t("backup_and_about")} icon={dataIcon} onopen={() => go("data")} />
</List>

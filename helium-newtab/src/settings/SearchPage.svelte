<script lang="ts">
    import { usesBookmarks } from "../bookmarks.svelte";
    import { Dropdown, Input, Toggle } from "@imput/helium-prism";
    import { t } from "../i18n";
    import { grow } from "../motion";
    import { ENGINES, suggestEndpoint } from "../engines";
    import { grant, grantOrigin, revoke, WEB } from "../permissions.svelte";
    import type { Settings } from "../storage.svelte";
    import Row from "../Row.svelte";
    import List from "./List.svelte";
    import PermToggle from "./PermToggle.svelte";
    import CustomBangs from "./CustomBangs.svelte";

    let { settings = $bindable(), emphasize }: { settings: Settings; emphasize: () => void } = $props();

    const engineOptions = [
        { value: "browser", label: t("browser_default") },
        ...Object.entries(ENGINES).map(([value, e]) => ({ value, label: e.name })),
        { value: "custom", label: t("custom") },
    ];

    /** asks to read the engine's suggestions; settles to true where there is nothing to ask for */
    const askSuggest = () => {
        const endpoint = suggestEndpoint(settings.engine);
        return endpoint ? grantOrigin(endpoint) : Promise.resolve(true);
    };
</script>

<List>
    <Row name={t("search_engine")}>
        <Dropdown
            width="186px"
            name="search-engine"
            aria-label={t("search_engine")}
            value={settings.engine}
            options={engineOptions}
            onchange={(e) => {
                settings.engine = e.currentTarget.value;
                if (settings.suggestions) askSuggest().then((ok) => ok || (settings.suggestions = false));
                emphasize();
            }}
        />
    </Row>
    {#if settings.engine === "custom"}
        <div class="more" transition:grow>
            <Row name={t("custom_engine")} desc={t("custom_engine_url")}>
                <Input
                    small
                    width="200px"
                    name="custom-engine"
                    bind:value={settings.customEngine}
                    aria-label={t("custom_engine")}
                    placeholder="https://example.com/?q=%s"
                    inputmode="url"
                    autocapitalize="off"
                    spellcheck="false"
                />
            </Row>
        </div>
    {/if}
    {#if !WEB}
        <PermToggle
            bind:checked={settings.suggestions}
            request={askSuggest}
            onchange={emphasize}
            name={t("suggestions")}
            desc={suggestEndpoint(settings.engine) ? t("suggestions_privacy") : t("suggestions_engines")}
        />
        <PermToggle
            bind:checked={settings.places}
            request={() => grant("places")}
            release={() => revoke(usesBookmarks(settings.links) ? "tabsHistory" : "places")}
            onchange={emphasize}
            name={t("places")}
            desc={t("places_desc")}
        />
        <Toggle bind:checked={settings.focusSearch} onchange={emphasize} name={t("focus_search")} />
    {/if}
</List>

<List>
    <Toggle bind:checked={settings.answers} onchange={emphasize} name={t("answers")} desc={t("answers_example")} />
    <Toggle bind:checked={settings.bangs} onchange={emphasize} name={t("bangs")} desc={t("bangs_example")} />
    {#if settings.bangs}
        <CustomBangs bind:settings />
    {/if}
</List>

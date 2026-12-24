<script lang="ts">
    import { Button, Toggle } from "@imput/helium-prism";
    import { t } from "../i18n";
    import { grant, perms, revoke, WEB } from "../permissions.svelte";
    import type { Settings } from "../storage.svelte";
    import Row from "../Row.svelte";
    import Segmented from "../Segmented.svelte";
    import Swatches from "../Swatches.svelte";
    import Section from "./Section.svelte";
    import List from "./List.svelte";
    import PermToggle from "./PermToggle.svelte";

    type Props = { settings: Settings; emphasize: () => void; onclose: () => void; onaddshortcuts: () => void };
    let { settings = $bindable(), emphasize, onclose, onaddshortcuts }: Props = $props();

    // mirrors the optional permission, which can also change from the browser's side
    let sitesAccess = $state(perms.sites);
    $effect(() => {
        sitesAccess = perms.sites;
    });

    const names = [
        { value: "off", label: t("off") },
        { value: "short", label: t("names_short") },
        { value: "full", label: t("names_full") },
    ];
</script>

<List>
    <div class={["more", !settings.shortcuts && "off"]} inert={!settings.shortcuts}>
        <Row name={t("add_link_list")}>
            <Button
                onclick={() => {
                    onclose();
                    onaddshortcuts();
                }}>{t("add")}</Button
            >
        </Row>
        <Row name={t("names")}>
            <Segmented
                small
                label={t("names")}
                options={names}
                value={!settings.shortcutTitles ? "off" : settings.fullNames ? "full" : "short"}
                onchange={(v) => {
                    settings.shortcutTitles = v !== "off";
                    if (v !== "off") settings.fullNames = v === "full";
                    emphasize();
                }}
            />
        </Row>
        <Row name={t("icon_color")}>
            <Swatches
                original
                bind:value={
                    () => (settings.iconTint ? settings.tintColor : ""),
                    (v) => {
                        settings.iconTint = !!v;
                        if (v) settings.tintColor = v;
                    }
                }
                onchange={emphasize}
            />
        </Row>
        <Toggle
            checked={settings.iconStyle === "contained"}
            onchange={(on) => {
                settings.iconStyle = on ? "contained" : "plain";
                emphasize();
            }}
            name={t("icon_containers")}
        />
        {#if !WEB}
            <PermToggle
                bind:checked={sitesAccess}
                request={() => grant("sites")}
                release={() => revoke("sites")}
                onchange={emphasize}
                name={t("icons_for_every_site")}
                desc={t("site_icons_access")}
            />
        {/if}
        <Toggle bind:checked={settings.folderTabs} onchange={emphasize} name={t("folder_tabs")} />
        <Toggle bind:checked={settings.shortcutKeys} onchange={emphasize} name={t("open_with_keys")} />
        <Toggle bind:checked={settings.lockShortcuts} onchange={emphasize} name={t("lock")} />
    </div>
</List>

<!-- rows of their own on the page: they stay without the shortcuts too -->
{#if !WEB}
    <Section title={t("history")}>
        <List>
            <PermToggle
                bind:checked={settings.topSites}
                request={() => grant("topSites")}
                onchange={emphasize}
                name={t("most_visited")}
            />
            <PermToggle
                bind:checked={settings.recentTabs}
                request={() => grant("recentTabs")}
                release={() => revoke("recentTabs")}
                onchange={emphasize}
                name={t("recently_closed")}
            />
        </List>
    </Section>
{/if}

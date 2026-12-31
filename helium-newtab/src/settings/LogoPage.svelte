<script lang="ts">
    import { Dropdown } from "@imput/helium-prism";
    import { t } from "../i18n";
    import type { Settings } from "../storage.svelte";
    import Row from "../Row.svelte";
    import BrandSettings from "../brand/BrandSettings.svelte";
    import { getBrowserMeta, resolveBrowserId } from "../brand/brands";
    import { brandState } from "../brand/customBrand.svelte";
    import List from "./List.svelte";

    let { settings = $bindable(), emphasize }: { settings: Settings; emphasize: () => void } = $props();

    const activeBrandId = $derived(
        resolveBrowserId(settings.browserLogo, brandState.detected, !!brandState.customLogo),
    );
    const texts = $derived([
        { value: "greeting", label: t("greeting") },
        { value: "wordmark", label: activeBrandId === "custom" ? t("custom") : getBrowserMeta(activeBrandId).shortName },
        { value: "clock", label: t("clock") },
        { value: "bigClock", label: t("big_clock") },
        { value: "mark", label: t("none") },
    ]);
</script>

<List>
    <!-- the text is only seen with the logo; the rest also makes the tab's icon -->
    <div class={["more", !settings.logoShown && "off"]} inert={!settings.logoShown}>
        <Row name={t("logo_text")}>
            <Dropdown
                width="186px"
                name="logo-text"
                aria-label={t("logo_text")}
                options={texts}
                value={settings.logo}
                onchange={(e) => {
                    settings.logo = e.currentTarget.value as Settings["logo"];
                    emphasize();
                }}
            />
        </Row>
    </div>
    <BrandSettings bind:settings {emphasize} />
</List>

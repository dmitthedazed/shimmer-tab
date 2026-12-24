<script lang="ts">
    import { Toggle } from "@imput/helium-prism";
    import { t } from "../i18n";
    import type { Settings } from "../storage.svelte";
    import Row from "../Row.svelte";
    import Segmented from "../Segmented.svelte";
    import List from "./List.svelte";

    let { settings = $bindable(), emphasize }: { settings: Settings; emphasize: () => void } = $props();

    // a clock in place of the logo's text follows these too
    const used = $derived(
        settings.clock || (settings.logoShown && (settings.logo === "clock" || settings.logo === "bigClock")),
    );
</script>

<List>
    <div class={["more", !used && "off"]} inert={!used}>
        <Row name={t("format")}>
            <Segmented
                small
                options={[
                    { value: "24", label: t("24h") },
                    { value: "12", label: t("12h") },
                ]}
                value={settings.hour12 ? "12" : "24"}
                label={t("clock_format")}
                onchange={(v) => {
                    settings.hour12 = v === "12";
                    emphasize();
                }}
            />
        </Row>
        <Toggle bind:checked={settings.seconds} onchange={emphasize} name={t("seconds")} />
    </div>
</List>

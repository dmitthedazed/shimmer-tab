<script lang="ts">
    import { t } from "../i18n";
    import type { Settings } from "../storage.svelte";
    import type { WeatherProblem } from "../weather";
    import Row from "../Row.svelte";
    import Segmented from "../Segmented.svelte";
    import CityRow from "./CityRow.svelte";
    import List from "./List.svelte";

    type Props = { settings: Settings; emphasize: () => void; weatherIssue?: WeatherProblem };
    let { settings = $bindable(), emphasize, weatherIssue = null }: Props = $props();

    const used = $derived(settings.weather || settings.background === "weather");
</script>

<List>
    <div class={["more", !used && "off"]} inert={!used}>
        <CityRow bind:settings {weatherIssue} focus />
        <Row name={t("units")}>
            <Segmented
                small
                options={[
                    { value: "c", label: t("c") },
                    { value: "f", label: t("f") },
                ]}
                value={settings.fahrenheit ? "f" : "c"}
                label={t("temperature_unit")}
                onchange={(v) => {
                    settings.fahrenheit = v === "f";
                    emphasize();
                }}
            />
        </Row>
    </div>
</List>
<p class="s-note">{t("weather_source")}</p>

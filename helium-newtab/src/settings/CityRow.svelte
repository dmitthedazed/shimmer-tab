<script lang="ts">
    // The forecast's city: for the weather by the clock and for the weather wallpaper.
    import { Input } from "@imput/helium-prism";
    import { onMount } from "svelte";
    import { t } from "../i18n";
    import type { Settings } from "../storage.svelte";
    import type { WeatherProblem } from "../weather";
    import Row from "../Row.svelte";

    type Props = { settings: Settings; weatherIssue?: WeatherProblem; focus?: boolean };
    let { settings = $bindable(), weatherIssue = null, focus = false }: Props = $props();

    let input: HTMLInputElement | undefined = $state();
    onMount(() => {
        if (focus && !settings.city.trim()) input?.focus({ preventScroll: true });
    });

    const problem = $derived(
        !settings.city.trim() || !weatherIssue
            ? undefined
            : t(weatherIssue === "city" ? "weather_city_not_found" : "weather_offline"),
    );
</script>

<Row name={t("city")} desc={problem} error={!!problem}>
    <Input
        small
        width="166px"
        bind:value={settings.city}
        bind:input
        name="city"
        aria-label={t("city")}
        placeholder={t("berlin")}
        spellcheck="false"
    />
</Row>

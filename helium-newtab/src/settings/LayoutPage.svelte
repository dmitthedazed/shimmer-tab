<script lang="ts">
    import { Button, Dropdown, Toggle } from "@imput/helium-prism";
    import { t } from "../i18n";
    import { grow, SPEEDS } from "../motion";
    import { isNewYearSeason } from "../season";
    import type { Settings } from "../storage.svelte";
    import Row from "../Row.svelte";
    import Segmented from "../Segmented.svelte";
    import List from "./List.svelte";
    import PositionPad from "./PositionPad.svelte";
    import Switch from "./Switch.svelte";

    type Props = {
        settings: Settings;
        emphasize: () => void;
        /** plays the whole entrance again, wallpaper and page (App.svelte) */
        replayIntro?: () => void;
    };
    let { settings = $bindable(), emphasize, replayIntro }: Props = $props();

    // 0.5×, 0.75×, 1×, … in the page's language
    const number = new Intl.NumberFormat(document.documentElement.lang.replace("_", "-"));
    const speeds = SPEEDS.map((s) => ({ value: String(s), label: `${number.format(s)}×` }));
</script>

<List>
    <Row name={t("position")}>
        <PositionPad bind:settings onchange={emphasize} />
    </Row>
    <Toggle bind:checked={settings.idleFade} name={t("hide_when_idle")} />
    <!-- only when it does something -->
    {#if isNewYearSeason(new Date()) && settings.effects !== "performance" && !["stars", "weather"].includes(settings.background)}
        <Toggle bind:checked={settings.snow} name={t("new_year_snow")} />
    {/if}
</List>

<List>
    <Row name={t("effects")}>
        <Segmented
            small
            label={t("effects")}
            options={[
                { value: "performance", label: t("fx_performance") },
                { value: "balanced", label: t("fx_balanced") },
                { value: "beauty", label: t("fx_beauty") },
            ]}
            bind:value={settings.effects}
            onchange={() => {
                // set by hand: never switched to Speed on our own again (App.svelte, perf.ts)
                settings.effectsChosen = true;
                settings.effectsAuto = false;
            }}
        />
    </Row>
    <!-- Speed has no motion at all -->
    {#if settings.effects !== "performance"}
        <div class="more" transition:grow>
            <Row name={t("animation_speed")}>
                <Dropdown
                    width="104px"
                    name="animation-speed"
                    dir="ltr"
                    aria-label={t("animation_speed")}
                    options={speeds}
                    value={String(settings.animSpeed)}
                    onchange={(e) => (settings.animSpeed = Number(e.currentTarget.value))}
                />
            </Row>
            <Row name={t("intro_animation")}>
                <div class="intro">
                    {#if replayIntro}<Button onclick={replayIntro}>{t("play_intro")}</Button>{/if}
                    <Switch bind:checked={settings.intro} label={t("intro_animation")} />
                </div>
            </Row>
        </div>
    {/if}
</List>

<style>
    .intro {
        display: flex;
        align-items: center;
        gap: 12px;
        padding-inline-end: 4px;
    }
</style>

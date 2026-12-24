<script lang="ts">
    import { IconCheck } from "@imput/helium-prism";
    import { t } from "../i18n";
    import { grow, pop } from "../motion";
    import { loadWallpaper, wallpaper } from "../wallpaper.svelte";
    import type { Settings } from "../storage.svelte";
    import type { WeatherProblem } from "../weather";
    import Stars from "../Stars.svelte";
    import AddPicture from "./AddPicture.svelte";
    import CityRow from "./CityRow.svelte";
    import List from "./List.svelte";
    import NavRow from "./NavRow.svelte";
    import Section from "./Section.svelte";
    import { arrows } from "./radios";

    type Props = {
        settings: Settings;
        emphasize: () => void;
        weatherIssue?: WeatherProblem;
        /** opens the pictures' page */
        onpictures: () => void;
    };
    let { settings = $bindable(), emphasize, weatherIssue = null, onpictures }: Props = $props();

    const backgrounds: { value: Settings["background"]; label: string }[] = [
        { value: "shimmer", label: t("shimmer") },
        { value: "stars", label: t("stars") },
        { value: "weather", label: t("weather") },
        { value: "image", label: t("image") },
        { value: "random", label: t("random") },
        { value: "none", label: t("none") },
    ];

    // custom pictures: choosing the tile without one opens the file picker first
    loadWallpaper();
    let pictures: AddPicture | undefined = $state();

    // previews render the real background at window size and scale it down
    let winW = $state(window.innerWidth);
    let winH = $state(window.innerHeight);
    let tileW = $state(0);
    const previewScale = $derived(tileW / winW || 0.1);
</script>

<svelte:window bind:innerWidth={winW} bind:innerHeight={winH} />

<Section title={t("background")}>
    <div class="backgrounds" role="radiogroup" tabindex="-1" aria-label={t("background")} onkeydown={arrows(winW > 394 ? 6 : 3)}>
        {#each backgrounds as option, i (option.value)}
            <button
                type="button"
                role="radio"
                aria-checked={settings.background === option.value}
                tabindex={settings.background === option.value ? 0 : -1}
                class={["bg-option", settings.background === option.value && "active"]}
                onclick={() => {
                    if (option.value === "image" && !wallpaper.url) return pictures?.open();
                    settings.background = option.value;
                    emphasize();
                }}
            >
                <span class="bg-preview" style:aspect-ratio="{winW} / {winH}">
                    {#if i === 0}
                        <span class="measure" bind:clientWidth={tileW}></span>
                    {/if}
                    <span
                        class="viewport"
                        style:width="{winW}px"
                        style:height="{winH}px"
                        style:transform="scale({previewScale})"
                    >
                        {#if option.value === "shimmer" || option.value === "random"}
                            <span class="still shimmer"></span>
                        {/if}
                        {#if option.value === "weather"}
                            <span class="still weather"></span>
                        {/if}
                        {#if option.value === "image"}
                            <span
                                class={["still picture", !wallpaper.url && "empty"]}
                                style:background-image={wallpaper.url ? `url(${wallpaper.url})` : null}
                            >
                                {#if !wallpaper.url}
                                    <svg class="empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 8h.01" /><path d="M3 6a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v12a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3v-12z" /><path d="M3 16l5 -5c.928 -.893 2.072 -.893 3 0l5 5" /><path d="M14 14l1 -1c.928 -.893 2.072 -.893 3 0l3 3" /></svg>
                                {/if}
                            </span>
                        {/if}
                        {#if option.value === "stars" || option.value === "random"}
                            <span class={["layer", option.value === "random" && "split"]}>
                                <Stars preview starSize={0.8 / previewScale} />
                            </span>
                        {/if}
                    </span>
                    {#if settings.background === option.value}
                        <span class="check" aria-hidden="true" transition:pop={{ from: 0.5 }}><IconCheck /></span>
                    {/if}
                    {#if option.value === "random"}
                        <svg class="dice" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2z" /><path d="M8.5 8.5m-.5 0a.5 .5 0 1 0 1 0a.5 .5 0 1 0 -1 0" fill="currentColor" /><path d="M15.5 8.5m-.5 0a.5 .5 0 1 0 1 0a.5 .5 0 1 0 -1 0" fill="currentColor" /><path d="M15.5 15.5m-.5 0a.5 .5 0 1 0 1 0a.5 .5 0 1 0 -1 0" fill="currentColor" /><path d="M8.5 15.5m-.5 0a.5 .5 0 1 0 1 0a.5 .5 0 1 0 -1 0" fill="currentColor" /></svg>
                    {/if}
                </span>
                <span class="bg-label">{option.label}</span>
            </button>
        {/each}
    </div>
    <AddPicture bind:this={pictures} bind:settings {emphasize} />
    {#if settings.background === "image" && wallpaper.url}
        <div transition:grow>
            <List>
                <NavRow page="pictures" name={t("pictures")} onopen={onpictures}>
                    {#snippet icon()}
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M15 8h.01" /><path d="M3 6a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v12a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3v-12z" /><path d="M3 16l5 -5c.928 -.893 2.072 -.893 3 0l5 5" /><path d="M14 14l1 -1c.928 -.893 2.072 -.893 3 0l3 3" /></svg>
                    {/snippet}
                </NavRow>
            </List>
        </div>
    {:else if settings.background === "weather"}
        <div transition:grow>
            <List><CityRow bind:settings {weatherIssue} /></List>
        </div>
    {/if}
</Section>

<style>
    /* background picker */
    .backgrounds {
        outline: none;
        display: grid;
        grid-template-columns: repeat(6, 1fr);
        gap: var(--gap-1);
    }

    .bg-option {
        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: 6px;
        width: 100%;
        min-width: 0;
        /* Prism pads buttons that contain an svg */
        padding: 0 !important;
        border: none;
        background: none !important;
        color: var(--tertiary);
        font: inherit;
        font-size: 12px;
        cursor: pointer;
    }

    .bg-preview {
        position: relative;
        display: block;
        width: 100%;
        max-height: 56px;
        overflow: hidden;
        border-radius: 10px;
        background: var(--background);
        box-shadow: inset 0 0 0 1px var(--helium-elevated-15);
        transition:
            box-shadow calc(0.16s * var(--motion, 1)) var(--ease-out),
            transform calc(0.16s * var(--motion, 1)) var(--ease-out);
    }

    .bg-option:hover .bg-preview {
        box-shadow: inset 0 0 0 1px var(--helium-elevated-40);
    }

    .bg-option:active .bg-preview {
        transform: scale(0.95);
    }

    .bg-option.active {
        color: var(--primary);
    }

    .bg-option.active .bg-preview {
        box-shadow:
            0 0 0 1.5px var(--background),
            0 0 0 3px var(--helium-elevated);
    }

    .bg-option:focus-visible {
        outline: none;
    }

    .bg-option:focus-visible .bg-preview {
        box-shadow:
            0 0 0 1.5px var(--background),
            0 0 0 3px var(--primary);
    }

    .bg-label {
        max-width: 100%;
        overflow: hidden;
        text-align: center;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    /* a phone-narrow panel (100vw - 32px, see Settings.svelte): two rows of three */
    @media (max-width: 394px) {
        .backgrounds {
            grid-template-columns: repeat(3, 1fr);
            row-gap: var(--gap-2);
        }
    }

    .measure {
        position: absolute;
        inset: 0;
    }

    .viewport {
        position: absolute;
        top: 0;
        left: 0;
        transform-origin: 0 0;
        pointer-events: none;
    }

    .layer {
        position: absolute;
        inset: 0;
    }

    /* the tiles are stills, so the panel doesn't run a live WebGL view per wallpaper */
    .still {
        position: absolute;
        inset: 0;
    }

    .shimmer {
        background:
            repeating-linear-gradient(90deg, rgb(255 255 255 / 0.08) 0 7%, transparent 7% 14%),
            linear-gradient(var(--bg-gradient-start), var(--bg-gradient-end));
    }

    :global(:root[data-light]) .shimmer {
        background:
            repeating-linear-gradient(90deg, rgb(255 255 255 / 0.28) 0 7%, transparent 7% 14%),
            linear-gradient(var(--bg-gradient-start), var(--bg-gradient-end));
    }

    .picture {
        display: grid;
        place-items: center;
        background-color: var(--helium-elevated-10);
        background-position: center;
        background-size: cover;
        color: var(--tertiary);
    }

    .empty-icon {
        width: 34%;
        height: 34%;
        max-width: 240px;
        max-height: 240px;
    }

    .weather {
        background:
            radial-gradient(ellipse 38% 26% at 24% 34%, rgb(210 225 255 / 0.32), transparent),
            radial-gradient(ellipse 46% 24% at 70% 52%, rgb(210 225 255 / 0.24), transparent),
            radial-gradient(ellipse 34% 20% at 40% 78%, rgb(210 225 255 / 0.18), transparent),
            linear-gradient(hsl(226 44% 30%), hsl(220 48% 46%));
    }

    .layer.split {
        clip-path: polygon(60% 0, 100% 0, 100% 100%, 40% 100%);
    }

    .dice {
        position: absolute;
        top: 50%;
        left: 50%;
        width: 18px;
        height: 18px;
        transform: translate(-50%, -50%);
        color: #fff;
        filter: drop-shadow(0 1px 3px rgb(0 0 0 / 0.4));
    }

    .check {
        position: absolute;
        right: 4px;
        bottom: 4px;
        z-index: 1;
        display: grid;
        place-items: center;
        width: 16px;
        height: 16px;
        border-radius: 50%;
        background: var(--helium-elevated);
        color: var(--background);
        box-shadow: 0 1px 3px rgb(0 0 0 / 0.25);
    }

    .check :global(svg) {
        width: 11px;
        height: 11px;
        stroke-width: 3;
    }

    @media (prefers-reduced-motion: reduce) {
        .bg-preview {
            transition: none;
        }
    }
</style>

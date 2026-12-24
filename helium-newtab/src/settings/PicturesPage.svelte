<script lang="ts">
    import { Button, Dropdown, IconX, Toggle } from "@imput/helium-prism";
    import { cubicOut } from "svelte/easing";
    import { t } from "../i18n";
    import { flip, grow, pop } from "../motion";
    import { adjust, wallpaper, selectWallpaper, removeWallpaper } from "../wallpaper.svelte";
    import type { Settings } from "../storage.svelte";
    import { offerUndo } from "../undo.svelte";
    import Row from "../Row.svelte";
    import Segmented from "../Segmented.svelte";
    import AddPicture from "./AddPicture.svelte";
    import List from "./List.svelte";

    let { settings = $bindable(), emphasize }: { settings: Settings; emphasize: () => void } = $props();

    let adder: AddPicture | undefined = $state();

    let winW = $state(window.innerWidth);
    let winH = $state(window.innerHeight);

    const blurs = [
        { value: "0", label: t("off") },
        { value: "8", label: t("soft") },
        { value: "20", label: t("medium") },
        { value: "40", label: t("strong") },
    ];
    const everys = [
        { value: "tab", label: t("every_tab") },
        { value: "hour", label: t("every_hour") },
        { value: "day", label: t("every_day") },
        { value: "never", label: t("never") },
    ];
    const orders = [
        { value: "random", label: t("random") },
        { value: "order", label: t("in_order") },
    ];

    async function dropPicture(id: string) {
        const wasImage = settings.background === "image";
        const restore = await removeWallpaper(id);
        if (!wallpaper.items.length && wasImage) settings.background = "shimmer";
        emphasize();
        offerUndo(t("picture_removed"), async () => {
            await restore();
            if (wasImage) settings.background = "image";
        });
    }
</script>

<svelte:window bind:innerWidth={winW} bind:innerHeight={winH} />

<div class="pictures">
    {#each wallpaper.items as item, i (item.id)}
        <div
            class={["thumb", item.id === wallpaper.id && "on"]}
            style:aspect-ratio="{winW} / {winH}"
            animate:flip={{ duration: 200, easing: cubicOut }}
            transition:pop={{ from: 0.9 }}
        >
            <button
                type="button"
                class="pick"
                aria-label="{t('picture')} {i + 1}"
                aria-pressed={item.id === wallpaper.id}
                style:background-image="url({item.url})"
                onclick={() => selectWallpaper(item.id)}
            ></button>
            {#if item.video}
                <svg class="clip" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l11-6.5a1 1 0 0 0 0-1.72l-11-6.5A1 1 0 0 0 8 5.5z" /></svg>
            {/if}
            <button type="button" class="drop" aria-label="{t('remove')} {t('picture').toLowerCase()} {i + 1}" title={t("remove")} onclick={() => dropPicture(item.id)}>
                <IconX />
            </button>
        </div>
    {/each}
    <button type="button" class="add" style:aspect-ratio="{winW} / {winH}" aria-label={t("add")} title={t("add")} onclick={() => adder?.open()}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
    </button>
</div>
<AddPicture bind:this={adder} bind:settings {emphasize} />
<p class="s-note">{t("pictures_stay_here")}</p>

{#if wallpaper.items.length}
    <List animate>
        {#if wallpaper.items.length > 1}
            <div class="more" transition:grow>
                <Row name={t("change_picture")}>
                    <Dropdown
                        width="136px"
                        aria-label={t("change_picture")}
                        options={everys}
                        value={settings.wallpaperEvery}
                        onchange={(e) => (settings.wallpaperEvery = e.currentTarget.value as Settings["wallpaperEvery"])}
                    />
                </Row>
                {#if settings.wallpaperEvery !== "never"}
                    <div class="more" transition:grow>
                        <Row name={t("order")}>
                            <Segmented small label={t("order")} options={orders} bind:value={settings.wallpaperOrder} />
                        </Row>
                    </div>
                {/if}
            </div>
        {/if}
        <Row name={t("adjust_picture")}>
            <Button onclick={() => (adjust.open = true)}>{t("adjust")}</Button>
        </Row>
        <Row name={t("blur")}>
            <Segmented
                small
                label={t("blur")}
                options={blurs}
                value={String(settings.imageBlur)}
                onchange={(v) => {
                    settings.imageBlur = Number(v);
                    emphasize();
                }}
            />
        </Row>
        <Toggle bind:checked={settings.wallpaperDim} onchange={emphasize} name={t("dim_picture")} />
        <Toggle bind:checked={settings.pictureColors} onchange={emphasize} name={t("picture_colors")} />
    </List>
{/if}

<style>
    /* the pictures, as small as the background picker's previews and lit up the same way */
    .pictures {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(76px, 1fr));
        gap: var(--gap-2);
    }

    .add {
        justify-content: center;
        width: 100%;
        min-height: 0;
        max-height: 56px;
        padding: 0 !important;
        border-radius: 10px;
        color: var(--secondary);
    }

    .add:hover {
        color: var(--primary);
    }

    .thumb {
        position: relative;
        isolation: isolate;
        width: 100%;
        max-height: 56px;
        border-radius: 10px;
        box-shadow: inset 0 0 0 1px var(--helium-elevated-15);
        transition: box-shadow calc(0.16s * var(--motion, 1)) var(--ease-out);
    }

    .thumb:hover {
        box-shadow: inset 0 0 0 1px var(--helium-elevated-40);
    }

    .thumb.on {
        box-shadow:
            0 0 0 1.5px var(--background),
            0 0 0 3px var(--helium-elevated);
    }

    .thumb:has(.pick:focus-visible) {
        box-shadow:
            0 0 0 1.5px var(--background),
            0 0 0 3px var(--primary);
    }

    .thumb .pick {
        all: unset;
        position: absolute;
        inset: 0;
        z-index: -1;
        border-radius: inherit;
        cursor: pointer;
        background-color: var(--helium-elevated-10);
        background-size: cover;
        background-position: center;
        transition: scale calc(0.16s * var(--motion, 1)) var(--ease-out);
    }

    .thumb .pick:active {
        scale: 0.96;
    }

    .clip {
        position: absolute;
        bottom: 4px;
        left: 4px;
        width: 14px;
        height: 14px;
        fill: #fff;
        filter: drop-shadow(0 0 2px rgb(0 0 0 / 0.7));
        pointer-events: none;
    }

    /* small circle like the shortcuts' edit button, shown on hover */
    .thumb .drop {
        all: unset;
        position: absolute;
        top: -6px;
        right: -6px;
        display: flex;
        align-items: center;
        justify-content: center;
        box-sizing: border-box;
        width: 20px;
        height: 20px;
        min-width: 20px;
        max-width: 20px;
        min-height: 20px;
        max-height: 20px;
        /* Prism pads any button with an icon on its left; beats its :has(svg) rule */
        padding: 0 !important;
        border-radius: 50%;
        cursor: pointer;
        color: var(--secondary);
        background: var(--background);
        box-shadow: 0 0 0 1px var(--surface-edge), var(--shadow-control);
        opacity: 0;
        scale: 0.82;
        transition:
            opacity calc(0.14s * var(--motion, 1)) var(--ease-out),
            scale calc(0.14s * var(--motion, 1)) var(--ease-out),
            color calc(0.16s * var(--motion, 1)) var(--ease-out);
    }

    .thumb .drop :global(svg) {
        width: 12px;
        height: 12px;
        flex: none;
    }

    .thumb:hover .drop,
    .thumb .drop:focus-visible {
        opacity: 1;
        scale: 1;
    }

    .thumb:hover .drop {
        transition-delay: calc(60ms * var(--motion, 1));
    }

    .thumb .drop:focus-visible {
        transition-delay: 0ms;
    }

    /* no hover on touch screens: always there */
    @media (hover: none) {
        .thumb .drop {
            opacity: 1;
            scale: 1;
        }
    }

    .thumb .drop:hover {
        color: var(--danger);
    }

    @media (prefers-reduced-motion: reduce) {
        .thumb,
        .thumb .pick,
        .thumb .drop {
            transition: none;
        }
    }
</style>

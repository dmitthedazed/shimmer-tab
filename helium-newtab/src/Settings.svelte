<script lang="ts" module>
    import { pageFromHash, type Page } from "./settings/pages";

    // where the panel was, for as long as this tab lives (it closes for "Size and position");
    // a new tab starts on the first page
    let last: Page = pageFromHash(location.hash) ?? "home";
</script>

<script lang="ts">
    import { t } from "./i18n";
    import { tick, untrack } from "svelte";
    import type { Settings } from "./storage.svelte";
    import type { WeatherProblem } from "./weather";
    import "./settings/settings.css";

    import { easeOut, ms, panelPop, pop, scrollFade, still } from "./motion";
    import type { ThemeSource } from "./settings/pages";
    import Switch from "./settings/Switch.svelte";
    import HomePage from "./settings/HomePage.svelte";
    import PicturesPage from "./settings/PicturesPage.svelte";
    import LogoPage from "./settings/LogoPage.svelte";
    import SearchPage from "./settings/SearchPage.svelte";
    import ShortcutsPage from "./settings/ShortcutsPage.svelte";
    import ClockPage from "./settings/ClockPage.svelte";
    import WeatherPage from "./settings/WeatherPage.svelte";
    import LayoutPage from "./settings/LayoutPage.svelte";
    import DataPage from "./settings/DataPage.svelte";

    type Props = {
        settings: Settings;
        themeSource: ThemeSource;
        weatherIssue?: WeatherProblem;
        emphasize: () => void;
        glass?: boolean;
        onclose: () => void;
        onaddshortcuts: () => void;
        replayIntro?: () => void;
    };

    let {
        settings = $bindable(),
        themeSource,
        weatherIssue = null,
        emphasize,
        glass = false,
        onclose,
        onaddshortcuts,
        replayIntro,
    }: Props = $props();

    const titles: Record<Page, string> = {
        home: t("settings"),
        pictures: t("pictures"),
        logo: t("logo"),
        search: t("search"),
        shortcuts: t("shortcuts"),
        clock: t("date_and_time"),
        weather: t("weather"),
        layout: t("layout_and_effects"),
        data: t("backup_and_about"),
    };
    // pages of things that can be off carry the same switch as their row on the first page
    const switches = {
        logo: "logoShown",
        search: "searchShown",
        shortcuts: "shortcuts",
        clock: "clock",
        weather: "weather",
    } as const;

    let page: Page = $state(last);
    const toggles = $derived(page in switches ? switches[page as keyof typeof switches] : null);

    let panel: HTMLElement | undefined = $state();
    let body: HTMLElement | undefined = $state();
    let homeScroll = 0;
    // how far the scroll jumps with the switch: the page on its way out stays where it was seen
    let jump = 0;

    async function go(to: Page) {
        const from = page;
        const scroll = body?.scrollTop ?? 0;
        if (from === "home") homeScroll = scroll;
        const top = to === "home" ? homeScroll : 0;
        jump = top - scroll;
        page = last = to;
        await tick();
        body?.scrollTo({ top, behavior: "instant" });
        // the focus goes with it: to the way back, or back to the row it came from. A field that
        // took it on its own (the city) keeps it
        if (to !== "home" && document.activeElement?.matches(".panel .pane input")) return;
        panel?.querySelector<HTMLElement>(to === "home" ? `[data-page="${from}"]` : ".back")?.focus({ preventScroll: true });
    }

    // page switch morph: the body animates to the new content height while the new page
    // comes in from the side it lies on
    let contentH = $state(0);
    let morph = $state(false);
    $effect(() => {
        // only animate after the first layout, not on open
        if (contentH && !untrack(() => morph)) {
            const raf = requestAnimationFrame(() => (morph = true));
            return () => cancelAnimationFrame(raf);
        }
    });

    // the first page lies to the left of all the others
    const side = (of: Page) => (of === "home" ? -1 : 1);

    function swapIn(_node: Element, of: Page) {
        if (!morph || still()) return { duration: 0 };
        return {
            duration: ms(220),
            easing: easeOut,
            css: (e: number) => `opacity: ${e}; transform: translate3d(${(side(of) * 18 * (1 - e)).toFixed(2)}px, 0, 0);`,
        };
    }

    function swapOut(_node: Element, of: Page) {
        if (!morph || still()) return { duration: 0 };
        return {
            duration: ms(130),
            easing: easeOut,
            // out of the flow so the new page takes its place right away
            css: (e: number) =>
                `position: absolute; inset: ${jump}px var(--gap-4) auto; opacity: ${e}; transform: translate3d(${(side(of) * 14 * (1 - e)).toFixed(2)}px, 0, 0);`,
        };
    }

    function titleIn(_node: Element, of: Page) {
        if (!morph || still()) return { duration: 0 };
        return {
            duration: ms(200),
            easing: easeOut,
            css: (e: number) => `opacity: ${e}; transform: translate3d(${(side(of) * 10 * (1 - e)).toFixed(2)}px, 0, 0);`,
        };
    }

    function titleOut(_node: Element, of: Page) {
        if (!morph || still()) return { duration: 0 };
        return {
            duration: ms(110),
            easing: easeOut,
            css: (e: number) => `opacity: ${e}; transform: translate3d(${(side(of) * -8 * (1 - e)).toFixed(2)}px, 0, 0);`,
        };
    }

    function closeWithFocus() {
        const gear = document.querySelector<HTMLElement>(".corner [aria-expanded]");
        onclose();
        queueMicrotask(() => gear?.focus({ preventScroll: true }));
    }

    function onPointerDown(e: PointerEvent) {
        const target = e.target as Element | null;
        if (panel && target && !panel.contains(target) && !target.closest(".corner, .undo-toast")) onclose();
    }
</script>

<svelte:window
    onkeydown={(e) => {
        if (e.key === "Escape" && !e.defaultPrevented) {
            e.preventDefault();
            closeWithFocus();
        }
    }}
    onpointerdown={onPointerDown}
/>

<aside
    bind:this={panel}
    class={["panel", glass && "glass"]}
    aria-label={t("settings")}
    transition:panelPop|global
>
    <header>
        {#if page !== "home"}
            <button type="button" class="back" aria-label={t("back")} title={t("back")} onclick={() => go("home")} transition:pop={{ from: 0.72, duration: 180 }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6l6 6" /></svg>
            </button>
        {/if}
        <div class="title-slot">
            {#key page}
                <h4 in:titleIn={page} out:titleOut={page}>{titles[page]}</h4>
            {/key}
        </div>
        {#if toggles}
            <div class="header-switch" transition:pop={{ from: 0.85, duration: 180 }}>
                {#key toggles}
                    <Switch bind:checked={settings[toggles]} label={titles[page]} onchange={emphasize} />
                {/key}
            </div>
        {/if}
    </header>

    <div bind:this={body} {@attach scrollFade} class="body" style:height={contentH ? `${contentH}px` : undefined} class:morph>
        <div class="content" bind:clientHeight={contentH}>
        {#key page}
        <div class="pane" in:swapIn={page} out:swapOut={page}>
        {#if page === "home"}
            <HomePage bind:settings {themeSource} {weatherIssue} {emphasize} {go} />
        {:else if page === "pictures"}
            <PicturesPage bind:settings {emphasize} />
        {:else if page === "logo"}
            <LogoPage bind:settings {emphasize} />
        {:else if page === "search"}
            <SearchPage bind:settings {emphasize} />
        {:else if page === "shortcuts"}
            <ShortcutsPage bind:settings {emphasize} {onclose} {onaddshortcuts} />
        {:else if page === "clock"}
            <ClockPage bind:settings {emphasize} />
        {:else if page === "weather"}
            <WeatherPage bind:settings {emphasize} {weatherIssue} />
        {:else if page === "layout"}
            <LayoutPage bind:settings {emphasize} {replayIntro} />
        {:else}
            <DataPage bind:settings {emphasize} />
        {/if}
        </div>
        {/key}
        </div>
    </div>
</aside>

<style>
    .panel {
        position: fixed;
        right: 16px;
        bottom: 68px;
        z-index: 4;
        display: flex;
        flex-direction: column;
        width: min(calc(100vw - 32px), 400px);
        max-height: calc(100vh - 88px);
        overflow: hidden;
        border-radius: var(--card-border-radius);
        /* like Prism's tooltip: the corner pointing at the button is the sharp one */
        border-bottom-right-radius: 6px;
        background: var(--background);
        outline: 1.5px solid var(--surface-edge);
        outline-offset: -1.5px;
        box-shadow: var(--surface-shadow-glass);
        transform-origin: bottom right;
    }

    /* the glass goes on the panel itself; per-child backdrop filters escape rounded clips */
    .panel.glass {
        background: var(--surface-glass-bg);
        backdrop-filter: var(--glass-filter);
    }

    header {
        display: flex;
        flex: none;
        align-items: center;
        gap: var(--gap-2);
        height: 60px;
        /* the switch lines up with the ones in the rows */
        padding: 0 34px 0 var(--gap-4);
    }

    .title-slot {
        display: grid;
        flex: 1;
        min-width: 0;
        align-items: center;
    }

    h4 {
        grid-area: 1 / 1;
        min-width: 0;
        overflow: hidden;
        font-size: 18px;
        font-weight: 600;
        letter-spacing: -0.015em;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .header-switch {
        display: flex;
        flex: none;
        align-items: center;
    }

    .back {
        justify-content: center;
        width: 34px;
        height: 34px;
        min-height: 0;
        margin-left: -6px;
        padding: 0 !important;
        border-radius: 50%;
    }

    /* the panel is 100vw - 32px wide up to 400px: below 365px the small segmented controls
       get tighter so four options still fit a row */
    @media (max-width: 364px) {
        .content :global(.segmented.small button) {
            padding-inline: 6px;
            font-size: 12.5px;
        }
    }

    .body {
        flex: 0 1 auto;
        min-height: 0;
        overflow-x: hidden;
        overflow-y: auto;
        overscroll-behavior: contain;
    }

    .body.morph {
        transition: height calc(0.22s * var(--motion, 1)) var(--ease-out);
    }

    @media (prefers-reduced-motion: reduce) {
        .body.morph {
            transition: none;
        }
    }

    .content {
        position: relative;
        padding: 0 var(--gap-4) var(--gap-4);
    }

    .pane {
        display: flex;
        flex-direction: column;
        gap: 16px;
    }
</style>

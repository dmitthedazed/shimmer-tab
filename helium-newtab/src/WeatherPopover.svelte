<script lang="ts">
    // Anchored weather forecast popover: opens on hover (with intent delay), focus,
    // or click/tap without chasing the cursor, clamped cleanly inside the viewport.
    import { tick } from "svelte";
    import { locale, t } from "./i18n";
    import { ms, panelPop, pop, speed } from "./motion";
    import WeatherIcon from "./WeatherIcon.svelte";
    import { describe, type Weather } from "./weather";

    type Props = {
        weather: Weather;
        hour12: boolean;
        compact?: boolean;
    };
    let { weather: w, hour12, compact = false }: Props = $props();

    const info = $derived(describe(w.code));
    const id = $props.id();

    let trigger: HTMLButtonElement | undefined = $state();
    let card: HTMLDivElement | undefined = $state();
    let open = $state(false);
    let pinned = false;
    let pos = $state({ left: 0, top: 0, originX: "50%" });

    let enterTimer: ReturnType<typeof setTimeout> | undefined;
    let leaveTimer: ReturnType<typeof setTimeout> | undefined;
    let suppressFocusOpen = false;

    const timeFmt = $derived(new Intl.DateTimeFormat(locale, { hour: "numeric", minute: hour12 ? undefined : "2-digit", hour12 }));
    const dayFmt = new Intl.DateTimeFormat(locale, { weekday: "short" });
    const nextDays = $derived(w.days?.slice(1) ?? []);
    const weekRange = $derived.by(() => {
        if (!nextDays.length) return { min: 0, span: 1 };
        const min = Math.min(...nextDays.map((d) => d.low));
        const max = Math.max(...nextDays.map((d) => d.high));
        return { min, span: Math.max(1, max - min) };
    });

    function clearTimers() {
        clearTimeout(enterTimer);
        clearTimeout(leaveTimer);
    }

    function place() {
        if (!trigger || !card) return;
        const tRect = trigger.getBoundingClientRect();
        // offsetWidth/Height ignore panelPop's initial scale(0.96) transform
        const cw = card.offsetWidth;
        const ch = card.offsetHeight;
        const pad = 16;
        const anchorX = tRect.left + tRect.width / 2;
        const left = Math.max(pad, Math.min(innerWidth - cw - pad, anchorX - cw / 2));
        const belowTop = tRect.bottom + 10;
        const top = belowTop + ch <= innerHeight - pad ? belowTop : Math.max(pad, tRect.top - ch - 10);
        const originX = `${Math.max(16, Math.min(cw - 16, anchorX - left)).toFixed(1)}px`;
        pos = { left, top, originX };
    }

    async function show() {
        clearTimers();
        if (!open) open = true;
        await tick();
        if (!card) return;
        if (!card.matches(":popover-open")) card.showPopover();
        place();
    }

    function closePopover() {
        if (!open && card?.matches(":popover-open")) card.hidePopover();
    }

    function hide() {
        clearTimers();
        pinned = false;
        if (!open) return;
        open = false;
        if (speed()) closePopover();
    }

    function onEnter() {
        clearTimeout(leaveTimer);
        if (open) return;
        enterTimer = setTimeout(show, 120);
    }

    function onLeave() {
        clearTimeout(enterTimer);
        if (pinned) return;
        leaveTimer = setTimeout(hide, 120);
    }

    function onToggle() {
        if (pinned && open) return hide();
        pinned = true;
        void show();
    }

    function onKeyDown(e: KeyboardEvent) {
        if (e.key === "Escape" && open) {
            e.preventDefault();
            e.stopPropagation();
            hide();
            // Chromium marks trigger :focus-visible after Escape, so guard against instant re-open.
            suppressFocusOpen = true;
            trigger?.focus();
            queueMicrotask(() => (suppressFocusOpen = false));
        }
    }

    function onPointerDownOutside(e: PointerEvent) {
        if (!open) return;
        const target = e.target as Node | null;
        if (target && (trigger?.contains(target) || card?.contains(target))) return;
        hide();
    }
</script>

<!-- "13 km/h" and "-5°" keep their order in Arabic and Hebrew -->
{#snippet ltr(text: string)}<span dir="ltr">{text}</span>{/snippet}

<svelte:window onkeydown={onKeyDown} onpointerdown={onPointerDownOutside} onresize={() => open && place()} />

<button
    bind:this={trigger}
    type="button"
    class={["weather", compact && "compact", open && "open"]}
    aria-label="{w.temp}°, {info.label}"
    aria-expanded={open}
    aria-controls={id}
    onclick={onToggle}
    onpointerenter={onEnter}
    onpointerleave={onLeave}
    onfocus={(e) => !suppressFocusOpen && e.currentTarget.matches(":focus-visible") && show()}
    onblur={() => !pinned && onLeave()}
>
    {#key `${w.code}${w.day}`}
        <span class="wi" in:pop={{ duration: ms(200) }}>
            <WeatherIcon kind={info.kind} day={w.day} />
        </span>
    {/key}
    {#key `${w.temp}${w.unit}`}
        <span in:pop={{ from: 0.9, duration: ms(200) }}>{@render ltr(`${w.temp}°`)}</span>
    {/key}
</button>

<div
    bind:this={card}
    {id}
    popover="manual"
    class={["weather-popover", open && "is-open"]}
    style:left="{pos.left}px"
    style:top="{pos.top}px"
    style:transform-origin="{pos.originX} top"
    role="region"
    aria-label="{[w.place, w.country].filter(Boolean).join(', ') || t('weather')}"
    onpointerenter={() => clearTimeout(leaveTimer)}
    onpointerleave={onLeave}
>
    {#if open}
        <div
            class="weather-details glass-surface"
            transition:panelPop={{ from: 0.96, y: -6, duration: 190, outDuration: 120 }}
            onoutroend={closePopover}
        >
            <div class="wd-head">
                <span class="wd-glyph" aria-hidden="true">
                    <WeatherIcon kind={info.kind} day={w.day} />
                </span>
                <div class="wd-summary">
                    <div class="wd-temp">{@render ltr(`${w.temp}°${w.unit}`)}</div>
                    <div class="wd-label">{info.label}</div>
                </div>
            </div>
            {#if w.place || w.country}
                <div class="wd-place">{[w.place, w.country].filter(Boolean).join(", ")}</div>
            {/if}
            <dl>
                {#if w.feels !== undefined}<dt>{t("feels_like")}</dt><dd>{@render ltr(`${w.feels}°`)}</dd>{/if}
                {#if w.high !== undefined && w.low !== undefined}<dt>{t("high_low")}</dt><dd>{@render ltr(`${w.high}°`)} / {@render ltr(`${w.low}°`)}</dd>{/if}
                {#if w.rain !== undefined}<dt>{t("precipitation")}</dt><dd>{w.rain}%</dd>{/if}
                {#if w.humidity !== undefined}<dt>{t("humidity")}</dt><dd>{w.humidity}%</dd>{/if}
                {#if w.wind !== undefined}<dt>{t("wind")}</dt><dd>{@render ltr(`${w.wind} ${w.unit === "F" ? "mph" : "km/h"}`)}</dd>{/if}
            </dl>
            {#if w.hours?.length}
                <div class="wd-hours">
                    {#each w.hours as h (h.at)}
                        <span class="wd-hour">
                            <small>{timeFmt.format(new Date(h.at))}</small>
                            <WeatherIcon kind={describe(h.code).kind} day={h.day} />
                            <span class="wd-hour-temp">{@render ltr(`${h.temp}°`)}</span>
                        </span>
                    {/each}
                </div>
            {/if}
            {#if nextDays.length}
                <div class="wd-days">
                    {#each nextDays as d (d.date)}
                        {@const start = ((d.low - weekRange.min) / weekRange.span) * 100}
                        {@const size = Math.max(10, ((d.high - d.low) / weekRange.span) * 100)}
                        <span class="wd-day">{dayFmt.format(new Date(`${d.date}T12:00`))}</span>
                        <span class="wd-day-icon"><WeatherIcon kind={describe(d.code).kind} day /></span>
                        <span class="wd-low">{@render ltr(`${d.low}°`)}</span>
                        <span class="wd-track" aria-hidden="true">
                            <i style:left="{start}%" style:width="{size}%"></i>
                        </span>
                        <span class="wd-high">{@render ltr(`${d.high}°`)}</span>
                    {/each}
                </div>
            {/if}
        </div>
    {/if}
</div>

<style>
    .weather {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        min-height: 0;
        margin: -3px -6px;
        padding: 3px 6px !important;
        border: none;
        border-radius: 8px;
        background: none !important;
        backdrop-filter: none !important;
        color: inherit;
        font: inherit;
        font-variant-numeric: tabular-nums;
        pointer-events: auto;
        cursor: pointer;
        transition:
            background-color calc(0.16s * var(--motion, 1)) var(--ease-out),
            color calc(0.16s * var(--motion, 1)) var(--ease-out),
            transform calc(0.16s * var(--motion, 1)) var(--ease-out);
    }

    .weather:hover,
    .weather.open {
        background: var(--helium-elevated-10) !important;
        color: var(--primary);
    }

    .weather:active {
        transform: scale(0.96);
    }

    .weather.compact {
        margin: -2px -5px;
        padding: 2px 5px !important;
        border-radius: 7px;
    }

    .weather:focus-visible {
        outline: 2px solid var(--primary);
        outline-offset: 2px;
    }

    .wi {
        display: inline-flex;
        align-items: center;
    }

    /* popover container stays transparent so the inner surface drives the animation cleanly */
    .weather-popover {
        position: fixed;
        inset: auto;
        margin: 0;
        padding: 0;
        border: none;
        background: none;
        overflow: visible;
        pointer-events: none;
    }

    .weather-popover.is-open {
        pointer-events: auto;
    }

    .weather-details {
        display: flex;
        flex-direction: column;
        gap: 10px;
        min-width: 248px;
        max-width: min(300px, calc(100vw - 32px));
        padding: 14px 16px;
        border-radius: 18px;
        color: var(--primary);
        font-variant-numeric: tabular-nums;
        text-shadow: none;
        white-space: normal;
        transform-origin: inherit;
    }

    .wd-head {
        display: flex;
        align-items: center;
        gap: 12px;
    }

    .wd-glyph {
        display: grid;
        place-items: center;
        flex: none;
        width: 34px;
        height: 34px;
        color: var(--helium-elevated);
    }

    .wd-glyph :global(svg) {
        width: 32px;
        height: 32px;
    }

    .wd-summary {
        min-width: 0;
    }

    .wd-temp {
        font-size: 24px;
        font-weight: 600;
        letter-spacing: -0.02em;
        line-height: 1.05;
    }

    .wd-label {
        margin-top: 2px;
        color: var(--secondary);
        font-size: 13px;
    }

    .wd-place {
        margin-top: -4px;
        overflow: hidden;
        color: var(--tertiary);
        font-size: 12.5px;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .weather-details dl {
        display: grid;
        grid-template-columns: 1fr auto;
        gap: 5px 16px;
        margin: 0;
        padding-top: 10px;
        border-top: 1px solid var(--helium-elevated-10);
        font-size: 13px;
    }

    .weather-details dt {
        color: var(--secondary);
    }

    .weather-details dd {
        margin: 0;
        text-align: end;
        color: var(--primary);
        font-weight: 500;
    }

    .wd-hours,
    .wd-days {
        padding-top: 10px;
        border-top: 1px solid var(--helium-elevated-10);
        font-size: 13px;
    }

    .wd-hours {
        display: grid;
        grid-template-columns: repeat(5, minmax(0, 1fr));
        gap: 6px;
    }

    .wd-hour {
        display: grid;
        justify-items: center;
        gap: 5px;
    }

    .wd-hour small {
        color: var(--tertiary);
        font-size: 11.5px;
    }

    .wd-hour-temp {
        font-weight: 500;
    }

    .wd-days {
        display: grid;
        grid-template-columns: minmax(42px, 1fr) 20px 3ch 44px 3ch;
        align-items: center;
        gap: 7px 8px;
    }

    .wd-day {
        color: var(--secondary);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .wd-day::first-letter {
        text-transform: uppercase;
    }

    .wd-day-icon {
        display: grid;
        place-items: center;
    }

    .wd-low {
        color: var(--tertiary);
        text-align: end;
    }

    .wd-high {
        color: var(--primary);
        font-weight: 500;
        text-align: end;
    }

    .wd-track {
        position: relative;
        height: 4px;
        border-radius: 999px;
        background: var(--helium-elevated-15);
        overflow: hidden;
    }

    .wd-track i {
        position: absolute;
        top: 0;
        bottom: 0;
        border-radius: 999px;
        background: var(--helium-elevated);
    }

    .wd-hours :global(svg),
    .wd-days :global(svg) {
        width: 17px;
        height: 17px;
        color: var(--helium-elevated);
    }
</style>

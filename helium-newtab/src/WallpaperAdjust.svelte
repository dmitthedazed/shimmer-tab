<script lang="ts">
    // Moves and resizes the picture on the page itself: drag, wheel, arrows or the slider.
    // The page stays in view over it, so one sees how the text will sit.
    import { Button } from "@imput/helium-prism";
    import { onMount } from "svelte";
    import { t } from "./i18n";
    import { panelPop } from "./motion";
    import { trapFocus } from "./focusTrap";
    import { MAX_ZOOM, place, type Frame } from "./framing";
    import { adjust, savePlace, wallpaper } from "./wallpaper.svelte";

    const before = $state.snapshot(wallpaper.frame);
    let layer: HTMLElement;
    let dragging = $state(false);

    const clamp = (v: number, max = 1) => Math.min(max, Math.max(0, v));
    const frame = $derived(wallpaper.frame);

    onMount(() => {
        layer.focus();
        if (wallpaper.frame) return;
        const img = new Image();
        img.onload = () => (wallpaper.frame ??= { x: 0.5, y: 0.5, zoom: 1, r: img.naturalWidth / img.naturalHeight });
        img.onerror = cancel;
        img.src = wallpaper.url ?? "";
    });

    const change = (to: Partial<Frame>) => {
        if (wallpaper.frame) wallpaper.frame = { ...wallpaper.frame, ...to };
    };

    function zoomTo(zoom: number) {
        // a little pull to "fills the window"
        change({ zoom: Math.abs(zoom - 1) < 0.03 ? 1 : clamp(zoom, MAX_ZOOM) });
    }

    function move(dx: number, dy: number) {
        if (!frame) return;
        const { w, h } = place(frame, innerWidth, innerHeight);
        const [roomX, roomY] = [innerWidth - w, innerHeight - h];
        change({
            x: Math.abs(roomX) < 1 ? frame.x : clamp(frame.x + dx / roomX),
            y: Math.abs(roomY) < 1 ? frame.y : clamp(frame.y + dy / roomY),
        });
    }

    function done() {
        adjust.open = false;
        savePlace($state.snapshot(wallpaper.frame));
    }

    function cancel() {
        adjust.open = false;
        wallpaper.frame = before;
    }

    function onkeydown(e: KeyboardEvent) {
        // the page under it types into the search and opens shortcuts by number
        e.stopPropagation();
        if (e.key === "Escape") return cancel();
        const target = e.target as HTMLElement;
        if (target.closest("button, input")) return;
        const step = e.shiftKey ? 60 : 15;
        const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
        if (by) move(by[0], by[1]);
        else if (e.key === "+" || e.key === "=") zoomTo((frame?.zoom ?? 1) + 0.1);
        else if (e.key === "-") zoomTo((frame?.zoom ?? 1) - 0.1);
        else if (e.key === "Enter") done();
        else return;
        e.preventDefault();
    }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
    bind:this={layer}
    {@attach trapFocus}
    class={["adjust", dragging && "dragging"]}
    role="dialog"
    aria-modal="true"
    aria-label={t("adjust_picture")}
    tabindex="0"
    {onkeydown}
    onwheel={(e) => zoomTo((frame?.zoom ?? 1) - e.deltaY * 0.0012)}
    onpointerdown={(e) => {
        if (e.button || (e.target as HTMLElement).closest(".bar")) return;
        dragging = true;
        layer.setPointerCapture(e.pointerId);
    }}
    onpointermove={(e) => dragging && move(e.movementX, e.movementY)}
    onpointerup={() => (dragging = false)}
    onpointercancel={() => (dragging = false)}
>
    <div class="thirds" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <div class="bar" transition:panelPop>
        <div class="head">
            <span class="name">{t("adjust_picture")}</span>
            <span class="hint">{t("adjust_hint")}</span>
            <span class="zoom-readout" aria-hidden="true">{Math.round((frame?.zoom ?? 1) * 100)}%</span>
        </div>
        <input
            type="range"
            min="0"
            max={MAX_ZOOM}
            step="0.01"
            value={frame?.zoom ?? 1}
            aria-label={t("size")}
            aria-valuetext="{Math.round((frame?.zoom ?? 1) * 100)}%"
            style:--fill="{((frame?.zoom ?? 1) / MAX_ZOOM) * 100}%"
            oninput={(e) => zoomTo(e.currentTarget.valueAsNumber)}
        />
        <div class="actions">
            <Button selected={frame?.zoom === 0} onclick={() => change({ zoom: 0, x: 0.5, y: 0.5 })}>{t("whole_picture")}</Button>
            <Button selected={frame?.zoom === 1} onclick={() => change({ zoom: 1 })}>{t("fill_window")}</Button>
            <span class="gap"></span>
            <Button onclick={cancel}>{t("cancel")}</Button>
            <Button primary onclick={done}>{t("done")}</Button>
        </div>
    </div>
</div>

<style>
    .adjust {
        position: fixed;
        inset: 0;
        z-index: 6;
        cursor: grab;
        outline: none;
        touch-action: none;
    }

    .adjust.dragging {
        cursor: grabbing;
    }

    /* subtle rule-of-thirds guides that appear only while actively dragging */
    .thirds {
        position: absolute;
        inset: 0;
        pointer-events: none;
        opacity: 0;
        transition: opacity calc(0.2s * var(--motion, 1)) var(--ease-out);
    }

    .adjust.dragging .thirds {
        opacity: 1;
    }

    .thirds i {
        position: absolute;
        background: rgb(255 255 255 / 0.24);
        box-shadow: 0 0 1px rgb(0 0 0 / 0.35);
    }

    .thirds i:nth-child(1) { top: 33.333%; left: 0; right: 0; height: 1px; }
    .thirds i:nth-child(2) { top: 66.666%; left: 0; right: 0; height: 1px; }
    .thirds i:nth-child(3) { left: 33.333%; top: 0; bottom: 0; width: 1px; }
    .thirds i:nth-child(4) { left: 66.666%; top: 0; bottom: 0; width: 1px; }

    .bar {
        position: absolute;
        bottom: 24px;
        left: 50%;
        translate: -50%;
        display: flex;
        flex-direction: column;
        gap: 10px;
        width: min(480px, calc(100vw - 32px));
        padding: 16px;
        border-radius: var(--card-border-radius);
        background: var(--surface-glass-bg);
        backdrop-filter: var(--glass-filter);
        outline: 1.5px solid var(--surface-edge);
        outline-offset: -1.5px;
        box-shadow: var(--surface-shadow-glass);
        cursor: default;
        transform-origin: bottom center;
    }

    .head {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: 2px 10px;
    }

    .name {
        font-size: 14px;
        font-weight: 500;
        color: var(--primary);
    }

    .hint {
        flex: 1;
        min-width: 0;
        font-size: 13px;
        color: var(--secondary);
    }

    .zoom-readout {
        font-size: 13px;
        font-weight: 500;
        font-variant-numeric: tabular-nums;
        color: var(--tertiary);
    }

    .actions {
        display: flex;
        flex-wrap: wrap;
        gap: var(--gap-1);
    }

    .actions :global(button) {
        min-height: 36px;
        padding: 0 14px;
        font-size: 14px;
    }

    .gap {
        flex: 1;
    }

    /* a Prism-like range */
    input {
        appearance: none;
        width: 100%;
        height: 24px;
        margin: 0;
        background: transparent;
        cursor: pointer;
        outline: none;
    }

    input::-webkit-slider-runnable-track {
        height: 6px;
        border-radius: 3px;
        background: linear-gradient(to right, var(--helium-elevated) var(--fill), var(--helium-elevated-15) var(--fill));
    }

    input::-webkit-slider-thumb {
        appearance: none;
        width: 18px;
        height: 18px;
        margin-top: -6px;
        border-radius: 50%;
        background: var(--helium-elevated);
        border: 3px solid var(--background);
        box-shadow: 0 0 0 1px var(--helium-elevated-40), var(--shadow-control);
        transition: transform calc(0.16s * var(--motion, 1)) var(--ease-out), box-shadow calc(0.16s * var(--motion, 1)) var(--ease-out);
    }

    input:hover::-webkit-slider-thumb {
        transform: scale(1.12);
    }

    input:active::-webkit-slider-thumb {
        transform: scale(0.95);
    }

    input:focus-visible::-webkit-slider-thumb {
        box-shadow: 0 0 0 1px var(--helium-elevated-40), 0 0 0 4px var(--helium-elevated-40);
    }

    @media (prefers-reduced-motion: reduce) {
        .thirds,
        input::-webkit-slider-thumb {
            transition: none;
        }
    }
</style>

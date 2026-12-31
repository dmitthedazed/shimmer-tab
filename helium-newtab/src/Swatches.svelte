<script lang="ts" module>
    import { t } from "./i18n";
    // Color choice: a few presets and a custom one (icon tint by default).
    const iconPresets = [
        { value: "accent", label: t("accent"), color: "var(--helium-elevated)" },
        { value: "text", label: t("text"), color: "var(--primary)" },
        { value: "#e5484d", label: t("red"), color: "#e5484d" },
        { value: "#f5a524", label: t("amber"), color: "#f5a524" },
        { value: "#30a46c", label: t("green"), color: "#30a46c" },
        { value: "#8e4ec6", label: t("purple"), color: "#8e4ec6" },
    ];
</script>

<script lang="ts">
    import { arrows } from "./settings/radios";

    type Preset = { value: string; label: string; color: string };
    let {
        value = $bindable(),
        onchange,
        presets = iconPresets,
        label = t("icon_color"),
        original = false,
    }: {
        /** "" is no color at all */
        value: string;
        onchange?: () => void;
        presets?: Preset[];
        label?: string;
        /** a first choice that leaves the colors alone */
        original?: boolean;
    } = $props();

    const choices = $derived(original ? [{ value: "", label: t("icon_original"), color: "" }, ...presets] : presets);

    const custom = $derived(!!value && !presets.some((p) => p.value === value));

    // The browser opens its picker from the input's left edge and doesn't always keep it
    // on screen (Wayland, fullscreen), so near the right edge the input reaches leftward.
    let towardLeft = $state(false);
    function aim(e: Event) {
        const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
        towardLeft = box.left > innerWidth / 2;
    }

    function pick(v: string) {
        value = v;
        onchange?.();
    }
</script>

<div class="swatches" role="radiogroup" tabindex="-1" aria-label={label} onkeydown={arrows(1)}>
    {#each choices as preset, i (preset.value)}
        <button
            type="button"
            role="radio"
            aria-checked={value === preset.value}
            aria-label={preset.label}
            title={preset.label}
            tabindex={value === preset.value || (i === 0 && !custom && !choices.some((c) => c.value === value)) ? 0 : -1}
            class={["swatch", value === preset.value && "active", !preset.color && "original"]}
            style:--swatch={preset.color || undefined}
            onclick={() => pick(preset.value)}
        ></button>
    {/each}
    <label
        class={["swatch", "custom", custom && "active"]}
        style:--swatch={custom ? value : undefined}
        title={t("custom")}
        onpointerenter={aim}
        onfocusin={aim}
    >
        <input
            type="color"
            name="custom-color"
            aria-label={t("custom_color")}
            tabindex={custom ? 0 : -1}
            class:toward-left={towardLeft}
            value={custom ? value : "#3450d1"}
            oninput={(e) => pick(e.currentTarget.value)}
        />
    </label>
</div>

<style>
    .swatches {
        outline: none;
        display: flex;
        gap: 6px;
    }

    .swatch {
        position: relative;
        width: 22px;
        height: 22px;
        min-height: 0;
        padding: 0 !important;
        border: none;
        border-radius: 50%;
        background: var(--swatch) !important;
        box-shadow: inset 0 0 0 1px rgb(128 128 128 / 0.25);
        cursor: pointer;
        transition:
            transform calc(0.16s * var(--motion, 1)) var(--ease-out),
            box-shadow calc(0.16s * var(--motion, 1)) var(--ease-out);
    }

    .swatch:hover:not(.active) {
        transform: scale(1.08);
    }

    .swatch:active {
        transform: scale(0.9);
    }

    .swatch.active {
        box-shadow:
            0 0 0 1.5px var(--background),
            0 0 0 3px var(--helium-elevated);
    }

    /* a slashed circle */
    .original {
        background: linear-gradient(
                -45deg,
                transparent calc(50% - 1px),
                var(--secondary) calc(50% - 1px) calc(50% + 1px),
                transparent calc(50% + 1px)
            )
            var(--helium-elevated-10) !important;
    }

    .custom {
        background: var(
            --swatch,
            conic-gradient(#e5484d, #f5a524, #30a46c, #0090ff, #8e4ec6, #e5484d)
        ) !important;
    }

    .custom input {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        opacity: 0;
        cursor: pointer;
    }

    /* the label still takes the clicks and passes them on */
    .custom input.toward-left {
        left: auto;
        width: 240px;
        pointer-events: none;
    }

    .swatch:focus-visible,
    .custom:focus-within {
        outline: 2px solid var(--primary);
        outline-offset: 3px;
    }

    @media (prefers-reduced-motion: reduce) {
        .swatch {
            transition: none;
        }
    }
</style>

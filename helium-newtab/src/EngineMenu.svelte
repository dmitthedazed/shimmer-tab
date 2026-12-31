<script lang="ts">
    // Search engine choice from the icon in the search bar.
    import { IconCheck } from "@imput/helium-prism";
    import { onMount } from "svelte";
    import { t } from "./i18n";
    import { menuPop, pop } from "./motion";
    import { ENGINES, engineOrigin, suggestEndpoint } from "./engines";
    import { grantOrigin } from "./permissions.svelte";
    import { hostOf } from "./open";
import { arrows } from "./settings/radios";
    import EngineIcon from "./EngineIcon.svelte";

import type { Settings } from "./storage.svelte";

    let { settings = $bindable(), upward = false, onclose }: { settings: Settings; upward?: boolean; onclose: () => void } = $props();

    let menu: HTMLElement | undefined = $state();

    const customSite = $derived(engineOrigin("custom", settings.customEngine));
    const options = $derived([
        { value: "browser", label: t("browser_default") },
        ...Object.entries(ENGINES).map(([value, e]) => ({ value, label: e.name })),
        ...(customSite ? [{ value: "custom", label: hostOf(customSite) }] : []),
    ]);

    function pick(value: string) {
        settings.engine = value;
        // as in Settings → Search: another engine's suggestions need access of their own
        const endpoint = settings.suggestions && suggestEndpoint(value);
        if (endpoint) grantOrigin(endpoint).then((ok) => ok || (settings.suggestions = false));
        onclose();
    }

    const buttons = () => [...(menu?.querySelectorAll("button") ?? [])];

    onMount(() => {
        (menu?.querySelector<HTMLElement>("[aria-checked=true]") ?? buttons()[0])?.focus();
        const away = (e: PointerEvent) => {
            const at = e.target as HTMLElement;
            if (!menu?.contains(at) && !at.closest(".engine-button")) onclose();
        };
        addEventListener("pointerdown", away, true);
        return () => removeEventListener("pointerdown", away, true);
    });

    const move = arrows(1, false, true);
    function onkeydown(e: KeyboardEvent & { currentTarget: HTMLElement }) {
        if (e.key === "Escape" || e.key === "Tab") {
            e.preventDefault();
            e.stopPropagation();
            return onclose();
        }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") move(e);
    }
</script>

<div bind:this={menu} class={["engines glass-surface", upward && "upward"]} role="menu" tabindex="-1" aria-label={t("search_engine")} {onkeydown} transition:menuPop={{ y: upward ? 5 : -5 }}>
    {#each options as { value, label } (value)}
        <button type="button" class="glass-menu-item" role="menuitemradio" aria-checked={settings.engine === value} onclick={() => pick(value)}>
            <span class="icon">
                <EngineIcon engine={value} custom={settings.customEngine} name={label} />
            </span>
            <span class="label">{label}</span>
            {#if settings.engine === value}<span class="check" in:pop={{ from: 0.5, duration: 160 }}><IconCheck /></span>{/if}
        </button>
    {/each}
</div>

<style>
    /* the results list's twin (.bang-list in App.svelte), as wide as it needs to be; icons and
       names stand right under the search bar's own icon and text */
    .engines {
        position: absolute;
        top: calc(100% + 8px);
        inset-inline-start: 0;
        z-index: 5;
        display: flex;
        flex-direction: column;
        width: 224px;
        padding: 6px;
        border-radius: 16px;
        transform-origin: 25px top;
    }

    .engines.upward {
        transform-origin: 25px bottom !important;
    }

    :global(:dir(rtl)) .engines {
        transform-origin: calc(100% - 25px) top;
    }

    :global(:dir(rtl)) .engines.upward {
        transform-origin: calc(100% - 25px) bottom !important;
    }

    button {
        justify-content: flex-start;
        gap: 9px;
    }

    button[aria-checked="true"] {
        color: var(--primary);
    }

    button:hover,
    button:focus-visible {
        background: var(--helium-elevated-10) !important;
        color: var(--primary);
        outline: none;
    }

    .icon,
    .check {
        display: grid;
        flex-shrink: 0;
        place-items: center;
        width: 18px;
        height: 18px;
    }

    .label {
        flex: 1;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }

    .check {
        color: var(--helium-elevated);
    }

    .icon :global(svg),
    .check :global(svg) {
        width: 18px;
        height: 18px;
        stroke-width: 1.8;
    }
</style>

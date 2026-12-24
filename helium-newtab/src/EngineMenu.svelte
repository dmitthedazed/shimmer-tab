<script lang="ts">
    // Search engine choice from the icon in the search bar.
    import { IconCheck } from "@imput/helium-prism";
    import { onMount } from "svelte";
    import { t } from "./i18n";
    import { menuPop, pop } from "./motion";
    import { ENGINES, engineOrigin, suggestEndpoint } from "./engines";
    import { grantOrigin } from "./permissions.svelte";
    import type { Settings } from "./storage.svelte";
    import EngineIcon from "./EngineIcon.svelte";

    let { settings = $bindable(), upward = false, onclose }: { settings: Settings; upward?: boolean; onclose: () => void } = $props();

    let menu: HTMLElement | undefined = $state();

    const customSite = $derived(engineOrigin("custom", settings.customEngine));
    const options = $derived([
        { value: "browser", label: t("browser_default") },
        ...Object.entries(ENGINES).map(([value, e]) => ({ value, label: e.name })),
        ...(customSite ? [{ value: "custom", label: new URL(customSite).hostname.replace(/^www\./, "") }] : []),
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

    function onkeydown(e: KeyboardEvent) {
        if (e.key === "Escape" || e.key === "Tab") {
            e.preventDefault();
            e.stopPropagation();
            return onclose();
        }
        const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
        if (!step) return;
        e.preventDefault();
        const list = buttons();
        list[(list.indexOf(document.activeElement as HTMLButtonElement) + step + list.length) % list.length]?.focus();
    }
</script>

<div bind:this={menu} class={["engines", upward && "upward"]} role="menu" tabindex="-1" aria-label={t("search_engine")} {onkeydown} transition:menuPop={{ y: upward ? 5 : -5 }}>
    {#each options as { value, label } (value)}
        <button type="button" role="menuitemradio" aria-checked={settings.engine === value} onclick={() => pick(value)}>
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
        left: 0;
        z-index: 5;
        display: flex;
        flex-direction: column;
        width: 224px;
        padding: 6px;
        border-radius: 16px;
        background: var(--surface-glass-bg);
        backdrop-filter: var(--glass-filter);
        outline: 1.5px solid var(--surface-edge);
        outline-offset: -1.5px;
        box-shadow: var(--surface-shadow-glass);
        transform-origin: 25px top;
    }

    .engines.upward {
        transform-origin: 25px bottom !important;
    }

    /* !important: Prism fills every button, here only the row under the cursor is */
    button {
        display: flex;
        align-items: center;
        justify-content: flex-start;
        gap: 9px;
        width: 100%;
        min-height: 36px;
        padding: 8px 10px !important;
        border: none;
        border-radius: 10px;
        background: none !important;
        backdrop-filter: none !important;
        color: var(--secondary);
        font: inherit;
        font-size: 14px;
        text-align: left;
        cursor: pointer;
        transition:
            background-color calc(0.14s * var(--motion, 1)) var(--ease-out),
            color calc(0.14s * var(--motion, 1)) var(--ease-out);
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

    button:active {
        transform: none;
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

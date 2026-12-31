<script lang="ts">
    // Folders as pages (Settings → Shortcuts → Folders as tabs), like the tabs of a speed dial:
    // the loose shortcuts are the first page, every top-level folder is another. Folders inside
    // a folder still open as a window.
    import { untrack, type ComponentProps } from "svelte";
    import { t } from "./i18n";
    import { pop } from "./motion";
    import BookmarksNote from "./BookmarksNote.svelte";
    import { contents, folderName as name } from "./bookmarks.svelte";
    import { arrows } from "./settings/radios";
    import Shortcuts from "./Shortcuts.svelte";
    import { isFolder, type Shortcut } from "./storage.svelte";

    type Props = Omit<ComponentProps<typeof Shortcuts>, "depth" | "onmoveout" | "onopen" | "hideFolders" | "hidden" | "onfolder" | "ondragitem">;
    let { items = $bindable(), readonly = false, onchange, ...rest }: Props = $props();

    // the folder itself, not its place in the list: it stays open when the tabs are reordered,
    // and comes back when its removal is undone
    let current: Shortcut | null = $state.raw(null);
    const at = $derived(current ? items.indexOf(current) : -1);
    const folders = $derived(items.filter(isFolder));

    let main: Shortcuts | undefined = $state();
    let page: Shortcuts | undefined = $state();
    let strip: HTMLElement | undefined = $state();
    let tablist: HTMLElement | undefined = $state();
    let tabListW = $state(0);
    let indicator: { x: number; y: number; w: number; h: number } | null = $state(null);
    let tabAnimate = $state(false);

    $effect(() => {
        void tabListW;
        void folders.length;
        // track every tab title so renaming any tab smoothly updates position and width
        void folders.map(name).join("\0");
        void at;
        const active = tablist?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
        const next = active
            ? { x: active.offsetLeft, y: active.offsetTop, w: active.offsetWidth, h: active.offsetHeight }
            : null;
        indicator = next;
        if (next && !untrack(() => tabAnimate)) {
            const raf = requestAnimationFrame(() => (tabAnimate = true));
            return () => cancelAnimationFrame(raf);
        }
    });

    /** the n-th link (from 0) on the page that is showing, for the number keys */
    export function linkAt(n: number): Shortcut | undefined {
        return at < 0 ? items.filter((x) => !isFolder(x))[n] : contents(items[at])[n];
    }

    // the tallest page seen so far holds the room, so the search bar above stays where it is
    let height = $state(0);
    let tallest = $state(0);
    $effect(() => {
        if (height > tallest) tallest = height;
    });

    let dragged: number | null = $state(null); // a tile of the page that is showing
    let draggedTab: Shortcut | null = $state.raw(null);
    let over: Shortcut | "main" | null = $state.raw(null);

    const takes = (target: Shortcut | "main") =>
        draggedTab ? target !== "main" && target !== draggedTab : dragged !== null && target !== (at < 0 ? "main" : current) && (target === "main" || !target.bookmarks);

    function dropOn(target: Shortcut | "main") {
        if (!takes(target)) return;
        if (draggedTab) {
            const to = items.indexOf(target as Shortcut);
            items.splice(items.indexOf(draggedTab), 1);
            items.splice(to, 0, draggedTab);
        } else {
            const [moved] = (at < 0 ? items : items[at].items!).splice(dragged!, 1);
            (target === "main" ? items : target.items!).push(moved);
            // the dragged tile is gone, and its dragend with it
            main?.endDrag();
            page?.endDrag();
        }
        dragged = draggedTab = over = null;
        onchange?.();
    }

    const onkeydown = arrows(1, true, true);

    const dropzone = (target: Shortcut | "main") => ({
        ondragover: (e: DragEvent) => {
            if (!takes(target)) return;
            e.preventDefault();
            over = target;
        },
        ondragleave: () => over === target && (over = null),
        ondrop: (e: DragEvent) => {
            e.preventDefault();
            dropOn(target);
        },
    });
</script>

<div class="pages" style:min-height="{tallest}px">
    <div class="page" bind:clientHeight={height}>
        {#if folders.length || !readonly}
            <div class="strip" bind:this={strip}>
                <div class="tabs" role="tablist" tabindex="-1" aria-label={t("folders")} bind:this={tablist} bind:clientWidth={tabListW} {onkeydown}>
                    {#if indicator}
                        <span
                            class={["tab-indicator", tabAnimate && "animate"]}
                            style:transform="translate3d({indicator.x}px, {indicator.y}px, 0)"
                            style:width="{indicator.w}px"
                            style:height="{indicator.h}px"
                            aria-hidden="true"
                        ></span>
                    {/if}
                    <button
                        type="button"
                        role="tab"
                        aria-selected={at < 0}
                        tabindex={at < 0 ? 0 : -1}
                        class={["tab", over === "main" && "over"]}
                        onclick={() => (current = null)}
                        {...dropzone("main")}>{t("folder_main")}</button
                    >
                    {#each folders as folder (folder)}
                        <button
                            type="button"
                            role="tab"
                            aria-selected={folder === current}
                            tabindex={folder === current ? 0 : -1}
                            class={["tab", over === folder && "over"]}
                            draggable={!readonly}
                            onclick={() => (current = folder)}
                            ondragstart={(e) => {
                                draggedTab = folder;
                                e.dataTransfer?.setData("text/plain", name(folder));
                            }}
                            ondragend={() => (draggedTab = over = null)}
                            {...dropzone(folder)}>{name(folder)}</button
                        >
                    {/each}
                </div>
                {#if !readonly}
                    {#if at >= 0}
                        <button type="button" class="tool" title={t("edit_folder")} aria-label={t("edit_name", { name: name(items[at]) })} onclick={() => main?.edit(at)} transition:pop={{ from: 0.78, duration: 160 }}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" /><path d="M12 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" /><path d="M19 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" /></svg>
                        </button>
                    {/if}
                    <button type="button" class="tool" title={t("new_folder")} aria-label={t("new_folder")} onclick={() => main?.addFolder()}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                    </button>
                {/if}
            </div>
        {/if}

        <!-- always mounted: its dialogs edit the folders too -->
        <Shortcuts
            {...rest}
            bind:this={main}
            bind:items
            {readonly}
            {onchange}
            hideFolders
            hidden={at >= 0}
            onfolder={(i) => (current = items[i])}
            ondragitem={(i) => (dragged = i)}
        />
        {#if at >= 0}
            {#key current}
                {@const active = items[at]}
                <div class="tab-page" in:pop={{ from: 0.985, y: 4, duration: 180 }}>
                    {#if active?.bookmarks}
                        <BookmarksNote folder={active} onchoose={() => main?.edit(at)} />
                    {/if}
                    <Shortcuts
                        {...rest}
                        bind:this={page}
                        bind:items={() => (active ? contents(active) : []), (v) => at >= 0 && !items[at].bookmarks && (items[at].items = v)}
                        readonly={readonly || !!active?.bookmarks}
                        {onchange}
                        label={name(active)}
                        depth={1}
                        onmoveout={(moved) => {
                            items.push(moved);
                            onchange?.();
                        }}
                        ondragitem={(i) => (dragged = i)}
                    />
                </div>
            {/key}
        {/if}
    </div>
</div>

<svelte:window onresize={() => (tallest = 0)} />

<style>
    .pages {
        width: min(100%, 800px);
    }

    .page {
        display: flex;
        flex-direction: column;
        align-items: var(--align, center);
        gap: 14px;
    }

    .tab-page {
        display: flex;
        flex-direction: column;
        align-items: var(--align, center);
        gap: var(--gap-2);
        width: 100%;
    }

    .strip,
    .tabs {
        position: relative;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: var(--align, center);
        gap: 4px;
        min-width: 0;
        max-width: 100%;
    }

    .tab-indicator {
        position: absolute;
        top: 0;
        left: 0;
        border-radius: 10px;
        background: var(--helium-elevated-10);
        box-shadow: inset 0 0 0 1px var(--helium-elevated-10);
        pointer-events: none;
    }

    .tab-indicator.animate {
        transition:
            transform calc(0.24s * var(--motion, 1)) var(--ease-out),
            width calc(0.24s * var(--motion, 1)) var(--ease-out),
            height calc(0.24s * var(--motion, 1)) var(--ease-out);
    }

    .tab,
    .tool {
        position: relative;
        min-height: 32px;
        border: none;
        border-radius: 10px;
        background: none !important;
        color: var(--secondary);
        font: inherit;
        font-size: 14px;
        cursor: pointer;
        transition:
            background-color calc(0.16s * var(--motion, 1)) var(--ease-out),
            color calc(0.16s * var(--motion, 1)) var(--ease-out),
            transform calc(0.16s * var(--motion, 1)) var(--ease-out);
    }

    .tab {
        display: block;
        max-width: 180px;
        padding: 0 12px !important;
        overflow: clip;
        overflow-clip-margin: 24px;
        white-space: nowrap;
        text-overflow: ellipsis;
    }

    .tool {
        display: grid;
        place-items: center;
        width: 32px;
        padding: 0 !important;
        color: var(--tertiary);
    }

    .tool:active {
        transform: scale(0.92);
    }

    .tool svg {
        width: 16px;
        height: 16px;
    }

    .tab:hover:not([aria-selected="true"]),
    .tool:hover {
        color: var(--primary);
        background: var(--helium-elevated-7) !important;
    }

    .tab[aria-selected="true"] {
        color: var(--primary);
    }

    .tab.over {
        color: var(--primary);
        background: var(--helium-elevated-20) !important;
        box-shadow: inset 0 0 0 1.5px var(--helium-elevated);
    }

    .tab:focus-visible,
    .tool:focus-visible {
        outline: 2px solid var(--helium-elevated);
        outline-offset: -2px;
    }

    :global(:root[data-picture]) .tab {
        text-shadow: var(--text-halo);
    }

    /* on a bright picture the plates darken with the halo, like the ones under the icons */
    :global(:root[data-picture]) .tab-indicator,
    :global(:root[data-picture]) .tool {
        background: color-mix(in srgb, var(--veil) calc(var(--halo) * 100%), var(--helium-elevated-10)) !important;
    }

    @media (prefers-reduced-motion: reduce) {
        .tab-indicator.animate,
        .tab,
        .tool {
            transition: none;
        }
    }
</style>

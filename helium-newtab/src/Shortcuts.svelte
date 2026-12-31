<script lang="ts">
    import { hostOf, openInternal } from "./open";
    import { t } from "./i18n";
    import { Text } from "@imput/helium-prism";
    import { cubicOut } from "svelte/easing";
    import { flip, panelPop, pop, slide } from "./motion";
    import { trapFocus } from "./focusTrap";

    // names fold away under the icon instead of popping out
    function collapse(node: Element) {
        const s = slide(node, { duration: 220, easing: cubicOut });
        const css = s.css;
        if (!css) return s; // Speed / reduced motion: no fold
        return { ...s, css: (t: number, u: number) => `${css(t, u)}; opacity: ${t};` };
    }
    import SiteIcon from "./SiteIcon.svelte";
    import { forgetIcon } from "./icons";
    import BookmarksNote from "./BookmarksNote.svelte";
    import { contents, folderName } from "./bookmarks.svelte";
    import { offerUndo } from "./undo.svelte";
    import { isFolder, type Shortcut } from "./storage.svelte";
    import Self from "./Shortcuts.svelte";

    let dialogView: Promise<typeof import("./ShortcutDialog.svelte")> | undefined;
    const loadDialog = () => (dialogView ??= import("./ShortcutDialog.svelte"));

    type Props = {
        items: Shortcut[];
        /** read-only list (most visited) */
        readonly?: boolean;
        label: string;
        /** icons on a uniform plate instead of bare logos */
        contained?: boolean;
        /** show names under the icons */
        titles?: boolean;
        /** let names take a second line instead of cutting them to one */
        fullNames?: boolean;
        /** show 1–9 badges while Alt is held (the number keys) */
        numbers?: boolean;
        /** CSS color for single-color icons */
        tint?: string | null;
        onchange?: () => void;
        /** return true to handle a tile click yourself (the link's href stays for middle-click) */
        onopen?: (index: number, e: MouseEvent) => boolean;
        /** how deep inside folders this list is */
        depth?: number;
        /** inside a folder: take an item back out to the list above */
        onmoveout?: (item: Shortcut) => void;
        /** leave folders out: they are tabs above this list (FolderTabs.svelte) */
        hideFolders?: boolean;
        /** no tiles, only the dialogs */
        hidden?: boolean;
        /** a new folder was added at this index; without it, its window opens */
        onfolder?: (index: number) => void;
        /** a tile is being dragged (null: no longer) */
        ondragitem?: (index: number | null) => void;
    };

    let {
        items = $bindable(),
        readonly = false,
        label,
        contained = false,
        titles = true,
        fullNames = false,
        numbers = false,
        tint = null,
        onchange,
        onopen,
        depth = 0,
        onmoveout,
        hideFolders = false,
        hidden = false,
        onfolder,
        ondragitem,
    }: Props = $props();

    let editing: number | null = $state(null); // index, or -1 for a new one
    /** the new one starts as a folder */
    let asFolder = $state(false);
    /** the folder whose contents are showing */
    let inside: number | null = $state(null);
    let dragFrom: number | null = $state(null);
    let dragOver: number | null = $state(null);
    let altHeld = $state(false);
    let nav: HTMLElement | undefined = $state();
    let panel: HTMLElement | undefined = $state();

    $effect(() => panel?.focus());

    // stable keys for animate:flip in O(n), even if the same URL is pinned twice
    const keyed = $derived.by(() => {
        const seen = new Map<string, number>();
        const out: { item: Shortcut; i: number; key: string }[] = [];
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            const base = item.url || `folder:${item.title}`;
            const n = seen.get(base) ?? 0;
            seen.set(base, n + 1);
            if (!hideFolders || !isFolder(item)) out.push({ item, i, key: `${base}#${n}` });
        }
        return out;
    });

    /** tiles can be dropped into it: what a bookmark folder holds is up to the browser */
    const takesTiles = (s: Shortcut) => isFolder(s) && !s.bookmarks;

    const host = (u: string) => hostOf(u, u);

    function open(i: number, folder = false) {
        editing = i;
        asFolder = folder;
    }

    /** the dialog for the item at `i`, from outside */
    export const edit = (i: number) => open(i);

    export const addFolder = () => open(-1, true);

    export function endDrag() {
        dragFrom = dragOver = null;
    }

    function close() {
        editing = null;
    }

    function save(entry: Shortcut) {
        const i = editing;
        close();
        if (i === null) return;
        if (i >= 0) {
            if (isFolder(entry)) {
                items[i].title = entry.title;
                if (entry.bookmarks) items[i].bookmarks = entry.bookmarks;
            }
            else {
                if (items[i].url !== entry.url) forgetIcon(items[i].url);
                items[i] = entry;
            }
        } else {
            items.push(entry);
            if (isFolder(entry)) {
                if (onfolder) onfolder(items.length - 1);
                else inside = items.length - 1;
            }
        }
        onchange?.();
    }

    function moveOut(i: number) {
        const [moved] = items.splice(i, 1);
        onmoveout?.($state.snapshot(moved));
        close();
        onchange?.();
    }

    function remove(i: number) {
        if (inside === i) inside = null;
        // kept so the toast can put it back where it was
        const list = items;
        const [gone] = list.splice(i, 1);
        close();
        onchange?.();
        const name = isFolder(gone) ? folderName(gone) : gone.title || host(gone.url);
        offerUndo(t(isFolder(gone) ? "folder_removed" : "shortcut_removed", { name }), () => {
            list.splice(Math.min(i, list.length), 0, gone);
            onchange?.();
        });
    }

    function drop(to: number) {
        if (dragFrom === null || dragFrom === to) return;
        // dropped on a folder: goes inside it
        const target = items[to];
        if (takesTiles(target) && !isFolder(items[dragFrom])) {
            const [moved] = items.splice(dragFrom, 1);
            target.items!.push(moved);
            onchange?.();
            return;
        }
        const [moved] = items.splice(dragFrom, 1);
        items.splice(to, 0, moved);
        onchange?.();
    }
</script>

<svelte:window
    onkeydown={(e) => {
        if (e.key === "Escape" && (editing !== null || inside !== null)) {
            // every list in an open folder hears the key, the outer ones first: only the
            // deepest open thing closes (a dialog before the folder it sits on)
            const level = depth * 2 + (editing !== null ? 1 : 0);
            const esc = e as KeyboardEvent & { level?: number };
            esc.level = Math.max(esc.level ?? -1, level);
            e.preventDefault();
            setTimeout(() => esc.level === level && (editing !== null ? close() : (inside = null)));
        }
        if (e.key === "Alt" && !hidden && numbers) altHeld = true;
    }}
    onkeyup={(e) => {
        if (e.key === "Alt" && altHeld) altHeld = false;
    }}
    onblur={() => altHeld && (altHeld = false)}
/>

{#if !hidden}
<nav bind:this={nav} class="shortcuts-nav" aria-label={label}>
    <div class={["shortcuts", !titles && "compact", titles && fullNames && "full"]} role="list">
    {#each keyed as { item, i, key }, n (key)}
        <div
            class={["tile-wrap", dragFrom === i && "dragging", dragOver === i && dragFrom !== i && "over", dragOver === i && dragFrom !== i && takesTiles(item) && "over-folder"]}
            animate:flip={{ duration: 200 }}
            transition:pop={{ from: 0.9, duration: 180 }}
            role="listitem"
            draggable={!readonly}
            ondragstart={(e) => {
                dragFrom = i;
                ondragitem?.(i);
                e.dataTransfer?.setData("text/uri-list", item.url);
                if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
            }}
            ondragover={(e) => {
                if (dragFrom === null) return;
                e.preventDefault();
                dragOver = i;
            }}
            ondragleave={() => dragOver === i && (dragOver = null)}
            ondrop={(e) => {
                e.preventDefault();
                drop(i);
            }}
            ondragend={(e) => {
                // let go outside the folder window: the tile leaves the folder
                const panel = onmoveout ? nav?.closest(".folder")?.getBoundingClientRect() : null;
                const out = panel && (e.clientX < panel.left || e.clientX > panel.right || e.clientY < panel.top || e.clientY > panel.bottom);
                if (onmoveout && out && dragFrom !== null && !isFolder(items[dragFrom])) moveOut(dragFrom);
                dragFrom = dragOver = null;
                ondragitem?.(null);
            }}
        >
            {#if isFolder(item)}
                <button type="button" class="button transparent tile" onclick={() => (inside = i)} title={folderName(item)} aria-label={folderName(item)}>
                    <span class="folder-icon" aria-hidden="true">
                        {#each contents(item).slice(0, 4) as sub}
                            {#if !isFolder(sub)}
                                <SiteIcon url={sub.url} title={sub.title} size={18} {tint} custom={sub.icon} />
                            {:else}
                                <span class="mini-folder"></span>
                            {/if}
                        {:else}
                            <svg class="empty-folder" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h4l3 3h7a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2" /></svg>
                        {/each}
                    </span>
                    {#if titles}
                        <span class="title" transition:collapse>{folderName(item)}</span>
                    {/if}
                </button>
            {:else}
            <a class="button transparent tile" href={item.url} draggable="false" onclick={(e) => (onopen?.(i, e) || openInternal(item.url, e.ctrlKey || e.metaKey)) && e.preventDefault()}
                onauxclick={(e) => e.button === 1 && openInternal(item.url, true) && e.preventDefault()} title={titles && item.title ? `${item.title}\n${item.url}` : item.title || host(item.url)} aria-label={item.title || host(item.url)}>
                <SiteIcon url={item.url} title={item.title} {contained} {tint} custom={item.icon} />
                {#if titles}
                    <span class="title" transition:collapse>{item.title || host(item.url)}</span>
                {/if}
            </a>
            {/if}
            {#if !readonly}
                <button type="button" class="circle edit" aria-label={t("edit_name", { name: isFolder(item) ? folderName(item) : item.title || host(item.url) })} onpointerenter={loadDialog} onfocus={loadDialog} onclick={() => open(i)}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" /><path d="M12 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" /><path d="M19 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" /></svg>
                </button>
            {/if}
            {#if numbers && altHeld && n < 9 && !isFolder(item)}
                <span class="hint" aria-hidden="true" transition:pop={{ from: 0.7, duration: 140 }}>{n + 1}</span>
            {/if}
        </div>
    {/each}

    {#if !readonly}
        <div class="tile-wrap" role="listitem" transition:pop>
            <button type="button" class="transparent tile add" onpointerenter={loadDialog} onfocus={loadDialog} onclick={() => open(-1)}>
                <span class="add-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                </span>
                {#if titles}
                    <span class="title" transition:collapse>{t("add")}</span>
                {/if}
            </button>
        </div>
    {/if}
    </div>
</nav>
{/if}

{#if editing !== null}
    {#await loadDialog() then { default: ShortcutDialog }}
        <ShortcutDialog
            item={editing >= 0 ? items[editing] : null}
            folder={asFolder}
            folders={depth < 2}
            {contained}
            {tint}
            onsave={save}
            onclose={close}
            onremove={() => remove(editing!)}
            onmoveout={onmoveout && (() => moveOut(editing!))}
        />
    {/await}
{/if}

{#if inside !== null && items[inside] && isFolder(items[inside])}
    {@const active = items[inside]}
    {@const activeName = folderName(active)}
    <div class="scrim" role="presentation" onclick={() => (inside = null)} transition:pop={{ from: 1, duration: 180 }}></div>
    <div bind:this={panel} {@attach trapFocus} class="folder" role="dialog" aria-modal="true" aria-label={activeName} tabindex="-1" transition:panelPop>
        <Text variant="subheading">{activeName}</Text>
        {#if active.bookmarks}
            <BookmarksNote
                folder={active}
                onchoose={() => {
                    const i = inside!;
                    inside = null;
                    open(i);
                }}
            />
        {/if}
        <Self
            bind:items={() => (inside !== null && items[inside] ? contents(items[inside]) : []), (v) => inside !== null && !items[inside].bookmarks && (items[inside].items = v)}
            readonly={readonly || !!active.bookmarks}
            {contained}
            {titles}
            {fullNames}
            {tint}
            {onchange}
            label={activeName}
            depth={depth + 1}
            onmoveout={(moved) => {
                items.push(moved);
                onchange?.();
            }}
        />
    </div>
{/if}

<style>
    .shortcuts-nav {
        display: flex;
        justify-content: var(--align, center);
        width: min(100%, 800px);
    }

    /* flex, not grid: tiles change width smoothly and the row reflows with them */
    .shortcuts {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 6px;
        /* room for 8 tiles in a row */
        width: 100%;
    }

    .tile-wrap {
        position: relative;
        transition: opacity calc(0.18s * var(--motion, 1)) var(--ease-out);
    }

    .tile-wrap.dragging {
        opacity: 0.35;
    }

    /* a transparent Prism card button: hover and press come from Prism */
    .tile {
        flex-direction: column;
        justify-content: flex-start;
        gap: 0;
        width: 92px;
        transition:
            background-color calc(0.18s * var(--motion, 1)) var(--ease-out),
            transform calc(0.18s * var(--motion, 1)) var(--ease-out),
            color calc(0.18s * var(--motion, 1)) var(--ease-out),
            width calc(0.24s * var(--motion, 1)) var(--ease-out),
            padding calc(0.24s * var(--motion, 1)) var(--ease-out);
        min-height: 0;
        padding: 12px 6px 10px !important;
        border: none;
        border-radius: 18px;
        color: var(--secondary);
        font: inherit;
        text-decoration: none;
        cursor: pointer;
    }

    .tile :global(.site-icon),
    .tile .add-icon,
    .tile .folder-icon {
        transition:
            scale calc(0.2s * var(--motion, 1)) var(--ease-out),
            background-color calc(0.18s * var(--motion, 1)) var(--ease-out),
            box-shadow calc(0.18s * var(--motion, 1)) var(--ease-out);
    }

    .tile:hover:not(:active) :global(.site-icon),
    .tile:hover:not(:active) .add-icon,
    .tile:hover:not(:active) .folder-icon {
        scale: 1.035;
    }

    .compact .tile {
        width: 72px;
        padding: 12px !important;
    }

    .tile:hover {
        color: var(--primary);
    }

    .tile-wrap.over:not(.over-folder) .tile {
        background-color: var(--helium-elevated-10);
        box-shadow: inset 0 0 0 1.5px var(--helium-elevated-25);
    }

    .tile:focus-visible {
        outline-offset: -2px;
    }

    .title {
        margin-top: 8px;
        max-width: 100%;
        /* clip with a margin: hidden would cut the halo into a box around the name */
        overflow: clip;
        overflow-clip-margin: 24px;
        font-size: 13px;
        white-space: nowrap;
        text-overflow: ellipsis;
        transition: color calc(0.2s * var(--motion, 1));
    }

    /* full names: up to two lines, then cut; a long word breaks only when it can't fit */
    .full .title {
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        white-space: normal;
        overflow-wrap: break-word;
        line-height: 16px;
        text-align: center;
    }

    .add {
        color: var(--tertiary);
    }

    :global(:root[data-picture]) .title {
        text-shadow: var(--text-halo);
    }

    :global(:root[data-picture]) .tile :global(.site-icon:not(.contained) img) {
        filter: drop-shadow(0 0 9px var(--halo-soft));
    }

    /* the plate under "+" darkens with the halo, so the icon holds on a bright picture */
    :global(:root[data-picture]) .add-icon,
    :global(:root[data-picture]) .folder-icon {
        background: color-mix(in srgb, var(--veil) calc(var(--halo) * 100%), var(--helium-elevated-7));
    }

    :global(:root[data-picture]) .add:hover .add-icon,
    :global(:root[data-picture]) .tile:hover .folder-icon {
        background: color-mix(in srgb, var(--veil) calc(var(--halo) * 100%), var(--helium-elevated-10));
    }

    .add-icon {
        display: grid;
        place-items: center;
        width: 48px;
        height: 48px;
        border-radius: 14px;
        background: var(--helium-elevated-7);
    }

    .add:hover .add-icon {
        background: var(--helium-elevated-10);
    }

    .add-icon svg {
        width: 20px;
        height: 20px;
        stroke-width: 1.8;
    }

    /* small Prism circle button, appears after a brief hover intent delay */
    .edit {
        --size: 26px;
        position: absolute;
        top: 2px;
        inset-inline-end: 2px;
        color: var(--secondary);
        background-color: var(--background) !important;
        box-shadow: 0 0 0 1px var(--surface-edge), var(--shadow-control);
        opacity: 0;
        scale: 0.82;
        transition:
            opacity calc(0.14s * var(--motion, 1)) var(--ease-out),
            scale calc(0.14s * var(--motion, 1)) var(--ease-out),
            color calc(0.16s * var(--motion, 1)) var(--ease-out);
    }

    .edit svg {
        width: 16px;
        height: 16px;
    }

    /* machined keycap badge for shortcut numbers, shown only while Alt is held */
    .hint {
        position: absolute;
        top: 3px;
        inset-inline-start: 3px;
        z-index: 1;
        display: grid;
        place-items: center;
        width: 18px;
        height: 18px;
        border-radius: 6px;
        font-size: 11px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        line-height: 1;
        color: var(--background);
        background-color: var(--primary);
        box-shadow: var(--shadow-control);
        pointer-events: none;
    }

    .tile-wrap:hover .edit,
    .tile-wrap:has(:focus-visible) .edit,
    .edit:focus-visible {
        opacity: 1;
        scale: 1;
    }

    .tile-wrap:hover .edit {
        transition-delay: calc(60ms * var(--motion, 1));
    }

    .edit:focus-visible {
        transition-delay: 0ms;
    }

    @media (hover: none) {
        .edit {
            opacity: 0.85;
            scale: 1;
        }
    }

    .edit:hover {
        color: var(--primary);
    }

    /* no transform/backdrop-filter on .folder itself: fixed dialogs inside must stay
       relative to the viewport. Glass lives on ::before behind the children instead. */
    .folder {
        position: fixed;
        inset: 0;
        z-index: 11;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--gap-2);
        width: min(calc(100vw - 32px), 560px);
        height: fit-content;
        max-height: calc(100dvh - 64px);
        overflow-y: auto;
        overscroll-behavior: contain;
        margin: auto;
        padding: var(--gap-4);
        border-radius: var(--card-border-radius);
        outline: 1.5px solid var(--surface-edge);
        outline-offset: -1.5px;
        box-shadow: var(--surface-shadow-glass);
    }

    .folder::before {
        content: "";
        position: absolute;
        inset: 0;
        z-index: -1;
        border-radius: inherit;
        background: var(--surface-dialog-bg);
        backdrop-filter: var(--glass-filter);
        pointer-events: none;
    }

    .folder-icon {
        display: grid;
        grid-template-columns: repeat(2, 18px);
        grid-auto-rows: 18px;
        place-content: center;
        gap: 4px;
        width: 48px;
        height: 48px;
        border-radius: 14px;
        background: var(--helium-elevated-7);
    }

    .folder-icon:has(.empty-folder) {
        grid-template-columns: auto;
        grid-auto-rows: auto;
    }

    .empty-folder {
        width: 22px;
        height: 22px;
        color: var(--tertiary);
    }

    .tile:hover .folder-icon {
        background: var(--helium-elevated-10);
    }

    /* a tile held over a folder goes into it */
    .tile-wrap.over-folder .folder-icon {
        background: var(--helium-elevated-15);
        box-shadow: inset 0 0 0 1.5px var(--helium-elevated);
        scale: 1.08;
    }

    .mini-folder {
        width: 18px;
        height: 18px;
        border-radius: 5px;
        background: var(--helium-elevated-10);
    }

    .folder > :global(h4) {
        margin: 0 0 4px;
        font-size: 18px;
        font-weight: 600;
    }

    @media (prefers-reduced-motion: reduce) {
        .tile-wrap,
        .tile,
        .tile :global(.site-icon),
        .tile .add-icon,
        .tile .folder-icon,
        .edit,
        .title {
            transition: none;
        }
    }

</style>

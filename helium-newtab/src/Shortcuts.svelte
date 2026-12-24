<script lang="ts">
    import { openInternal } from "./open";
    import { t } from "./i18n";
    import { Button, Input, Text } from "@imput/helium-prism";
    import { cubicOut } from "svelte/easing";
    import { flip, pop, slide } from "./motion";

    // names fold away under the icon instead of popping out
    function collapse(node: Element) {
        const s = slide(node, { duration: 220, easing: cubicOut });
        const css = s.css;
        if (!css) return s; // Speed / reduced motion: no fold
        return { ...s, css: (t: number, u: number) => `${css(t, u)}; opacity: ${t};` };
    }
    import SiteIcon from "./SiteIcon.svelte";
    import { forgetIcon } from "./icons";
    import { addIcon, IconError } from "./customIcons";
    import { offerUndo } from "./undo.svelte";
    import { cleanIcon, isFolder, normalizeUrl, type Shortcut } from "./storage.svelte";
    import Self from "./Shortcuts.svelte";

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
    let title = $state("");
    let url = $state("");
    let asFolder = $state(false);
    /** the dialog's icon choice (Shortcut.icon), "" for automatic */
    let iconRef = $state("");
    /** address typed for "another site's icon" */
    let iconSite = $state("");
    let iconSiteShown = $state(false);
    let iconError = $state("");
    let iconBusy = $state(false);
    let fileInput: HTMLInputElement | undefined = $state();
    /** the folder whose contents are showing */
    let inside: number | null = $state(null);
    let urlInput: HTMLInputElement | undefined = $state();
    let titleInput: HTMLInputElement | undefined = $state();
    let dragFrom: number | null = $state(null);
    let dragOver: number | null = $state(null);
    let altHeld = $state(false);
    let nav: HTMLElement | undefined = $state();
    let panel: HTMLElement | undefined = $state();

    $effect(() => panel?.focus());

    // stable keys for animate:flip, even if the same URL is pinned twice
    const keyed = $derived(
        items.map((item, i) => ({
            item,
            i,
            key: `${item.url || `folder:${item.title}`}#${items.slice(0, i).filter((x) => x.url === item.url).length}`,
        })).filter(({ item }) => !hideFolders || !isFolder(item)),
    );

    const host = (u: string) => {
        try {
            return new URL(u).hostname.replace(/^www\./, "");
        } catch {
            return u;
        }
    };

    function open(i: number) {
        editing = i;
        asFolder = i >= 0 && isFolder(items[i]);
        title = i >= 0 ? items[i].title : "";
        url = i >= 0 ? items[i].url : "";
        iconRef = (i >= 0 && items[i].icon) || "";
        iconSite = iconRef.startsWith("site:") ? iconRef.slice(5) : "";
        iconSiteShown = !!iconSite;
        iconError = "";
        queueMicrotask(() => (asFolder ? titleInput : urlInput)?.focus());
    }

    /** the dialog for the item at `i`, from outside */
    export const edit = (i: number) => open(i);

    export function addFolder() {
        open(-1);
        asFolder = true;
        queueMicrotask(() => titleInput?.focus());
    }

    export function endDrag() {
        dragFrom = dragOver = null;
    }

    function close() {
        editing = null;
    }

    /** a picked, pasted or dropped picture becomes the icon (stored now, used on Save) */
    async function useImage(file: File | Blob | null | undefined) {
        if (!file) return;
        iconError = "";
        iconBusy = true;
        try {
            iconRef = await addIcon(file);
            iconSite = "";
            iconSiteShown = false;
        } catch (e) {
            iconError = t(e instanceof IconError && e.reason === "too_big" ? "icon_too_big" : "icon_not_read");
        } finally {
            iconBusy = false;
        }
    }

    const imageIn = (data: DataTransfer | null) =>
        [...(data?.items ?? [])].find((x) => x.kind === "file" && x.type.startsWith("image/"))?.getAsFile();

    /** the typed address as a `site:` icon, once it looks like an address */
    function applySite() {
        const site = iconSite.trim() ? cleanIcon(`site:${normalizeUrl(iconSite) ?? ""}`) : undefined;
        if (site) iconRef = site;
        else if (iconRef.startsWith("site:")) iconRef = "";
    }

    // what the dialog previews: the link's own address once it is a real one, so typing
    // doesn't send a lookup per keystroke; a new link shows only a chosen icon
    const previewUrl = $derived(editing !== null && editing >= 0 && !asFolder ? items[editing]?.url ?? "" : "");

    function submit(e: SubmitEvent) {
        e.preventDefault();
        if (asFolder && editing !== null) {
            const name = title.trim() || t("folder");
            if (editing >= 0) items[editing].title = name;
            else {
                items.push({ title: name, url: "", items: [] });
                if (onfolder) onfolder(items.length - 1);
                else inside = items.length - 1;
            }
            close();
            onchange?.();
            return;
        }
        const normalized = normalizeUrl(url);
        if (!normalized || editing === null) return;
        if (iconSiteShown) applySite();
        const icon = cleanIcon(iconRef);
        const entry: Shortcut = { title: title.trim() || host(normalized), url: normalized, ...(icon && { icon }) };
        if (editing >= 0) {
            if (items[editing].url !== normalized) forgetIcon(items[editing].url);
            items[editing] = entry;
        } else {
            items.push(entry);
        }
        close();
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
        const name = gone.title || (isFolder(gone) ? t("folder") : host(gone.url));
        offerUndo(t(isFolder(gone) ? "folder_removed" : "shortcut_removed", { name }), () => {
            list.splice(Math.min(i, list.length), 0, gone);
            onchange?.();
        });
    }

    function drop(to: number) {
        if (dragFrom === null || dragFrom === to) return;
        // dropped on a folder: goes inside it
        const target = items[to];
        if (isFolder(target) && !isFolder(items[dragFrom])) {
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
        if (e.key === "Alt") altHeld = true;
    }}
    onkeyup={(e) => {
        if (e.key === "Alt") altHeld = false;
    }}
    onblur={() => (altHeld = false)}
/>

{#if !hidden}
<nav bind:this={nav} class={["shortcuts", !titles && "compact", titles && fullNames && "full"]} aria-label={label}>
    {#each keyed as { item, i, key }, n (key)}
        <div
            class={["tile-wrap", dragFrom === i && "dragging", dragOver === i && dragFrom !== i && "over"]}
            animate:flip={{ duration: 200, easing: cubicOut }}
            transition:pop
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
                const panel = nav?.closest(".folder")?.getBoundingClientRect();
                const out = panel && (e.clientX < panel.left || e.clientX > panel.right || e.clientY < panel.top || e.clientY > panel.bottom);
                if (onmoveout && out && dragFrom !== null && !isFolder(items[dragFrom])) moveOut(dragFrom);
                dragFrom = dragOver = null;
                ondragitem?.(null);
            }}
        >
            {#if isFolder(item)}
                <button type="button" class="button transparent tile" onclick={() => (inside = i)} title={item.title || t("folder")} aria-label={item.title || t("folder")}>
                    <span class="folder-icon" aria-hidden="true">
                        {#each (item.items ?? []).slice(0, 4) as sub}
                            {#if !isFolder(sub)}
                                <SiteIcon url={sub.url} title={sub.title} size={18} {tint} custom={sub.icon} />
                            {:else}
                                <span class="mini-folder"></span>
                            {/if}
                        {/each}
                    </span>
                    {#if titles}
                        <span class="title" transition:collapse>{item.title || t("folder")}</span>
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
                <button type="button" class="circle edit" aria-label={t("edit_name", { name: item.title })} onclick={() => open(i)}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" /><path d="M12 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" /><path d="M19 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" /></svg>
                </button>
            {/if}
            {#if numbers && altHeld && n < 9 && !isFolder(item)}
                <span class="hint" aria-hidden="true" transition:pop>{n + 1}</span>
            {/if}
        </div>
    {/each}

    {#if !readonly}
        <div class="tile-wrap" transition:pop>
            <button type="button" class="transparent tile add" onclick={() => open(-1)}>
                <span class="add-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                </span>
                {#if titles}
                    <span class="title" transition:collapse>{t("add")}</span>
                {/if}
            </button>
        </div>
    {/if}
</nav>
{/if}

{#if editing !== null}
    <div class="scrim" role="presentation" onclick={close} transition:pop={{ from: 1 }}></div>
    <form
        class="dialog"
        onsubmit={submit}
        transition:pop
        onpaste={(e) => {
            const file = !asFolder && imageIn(e.clipboardData);
            if (!file) return;
            e.preventDefault();
            useImage(file);
        }}
        ondragover={(e) => !asFolder && e.dataTransfer?.types.includes("Files") && e.preventDefault()}
        ondrop={(e) => {
            const file = !asFolder && imageIn(e.dataTransfer);
            if (!file) return;
            e.preventDefault();
            useImage(file);
        }}
    >
        <Text variant="subheading">
            {asFolder ? (editing >= 0 ? t("edit_folder") : t("new_folder")) : editing >= 0 ? t("edit_shortcut") : t("add_shortcut")}
        </Text>
        {#if !asFolder}
            <div class="icon-row">
                <span class="icon-preview" aria-hidden="true">
                    {#if previewUrl || iconRef}
                        <SiteIcon url={previewUrl || url} title={title || host(url)} {contained} {tint} custom={iconRef} auto={!!previewUrl} />
                    {:else}
                        <span class="icon-empty"></span>
                    {/if}
                </span>
                <span class="icon-buttons">
                    <Button disabled={iconBusy} onclick={() => fileInput?.click()}>{t("upload_icon")}</Button>
                    {#if iconRef}
                        <Button
                            transparent
                            onclick={() => {
                                iconRef = iconSite = iconError = "";
                                iconSiteShown = false;
                            }}>{t("reset_icon")}</Button
                        >
                    {:else if !iconSiteShown}
                        <Button transparent onclick={() => (iconSiteShown = true)}>{t("icon_from_site")}</Button>
                    {/if}
                </span>
                <input
                    bind:this={fileInput}
                    class="file"
                    type="file"
                    accept="image/*"
                    tabindex="-1"
                    aria-hidden="true"
                    onchange={(e) => {
                        const input = e.currentTarget;
                        useImage(input.files?.[0]);
                        input.value = "";
                    }}
                />
            </div>
            {#if iconSiteShown}
                <Input
                    bind:value={iconSite}
                    aria-label={t("icon_from_site")}
                    placeholder={t("icon_site_placeholder")}
                    spellcheck="false"
                    autocapitalize="off"
                    onchange={applySite}
                />
            {/if}
            {#if iconError}
                <p class="icon-note error" role="alert">{iconError}</p>
            {:else if !iconSiteShown}
                <!-- gone while the address is typed: were it to go when that is applied, on blur, the
                     dialog would shift under a click on Save -->
                <p class="icon-note">{t("icon_hint")}</p>
            {/if}
        {/if}
        <Input bind:value={title} bind:input={titleInput} aria-label={t("name")} placeholder={t("name")} />
        {#if !asFolder}
            <Input
                bind:value={url}
                bind:input={urlInput}
                aria-label={t("address")}
                placeholder="example.com"
                spellcheck="false"
                autocapitalize="off"
            />
        {/if}
        <div class="actions">
            {#if editing >= 0}
                <Button transparent onclick={() => remove(editing!)}>{t("remove")}</Button>
                {#if onmoveout && !asFolder}
                    <Button transparent onclick={() => moveOut(editing!)}>{t("move_out")}</Button>
                {/if}
            {:else if depth < 2}
                <Button
                    transparent
                    onclick={() => {
                        asFolder = !asFolder;
                        queueMicrotask(() => (asFolder ? titleInput : urlInput)?.focus());
                    }}>{asFolder ? t("add_shortcut") : t("new_folder")}</Button
                >
            {/if}
            <span class="spacer"></span>
            <Button onclick={close}>{t("cancel")}</Button>
            <Button primary type="submit" disabled={!asFolder && !normalizeUrl(url)}>{t("save")}</Button>
        </div>
    </form>
{/if}

{#if inside !== null && items[inside] && isFolder(items[inside])}
    <div class="scrim" role="presentation" onclick={() => (inside = null)} transition:pop={{ from: 1 }}></div>
    <div bind:this={panel} class="folder" role="dialog" aria-modal="true" aria-label={items[inside].title || t("folder")} tabindex="-1" transition:pop>
        <Text variant="subheading">{items[inside].title || t("folder")}</Text>
        <Self
            bind:items={items[inside].items!}
            {readonly}
            {contained}
            {titles}
            {fullNames}
            {tint}
            {onchange}
            label={items[inside].title || t("folder")}
            depth={depth + 1}
            onmoveout={(moved) => {
                items.push(moved);
                onchange?.();
            }}
        />
    </div>
{/if}

<style>
    /* flex, not grid: tiles change width smoothly and the row reflows with them */
    .shortcuts {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 6px;
        /* room for 8 tiles in a row */
        width: min(100%, 800px);
    }

    .tile-wrap {
        position: relative;
        transition: opacity calc(0.2s * var(--motion, 1));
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
            background-color calc(0.2s * var(--motion, 1)),
            transform calc(0.2s * var(--motion, 1)),
            color calc(0.2s * var(--motion, 1)),
            width calc(0.25s * var(--motion, 1)) ease,
            padding calc(0.25s * var(--motion, 1)) ease;
        min-height: 0;
        padding: 12px 6px 10px !important;
        border: none;
        border-radius: 18px;
        color: var(--secondary);
        font: inherit;
        text-decoration: none;
        cursor: pointer;
    }

    .compact .tile {
        width: 72px;
        padding: 12px !important;
    }

    .tile:hover {
        color: var(--primary);
    }

    .tile-wrap.over .tile {
        background-color: var(--helium-elevated-10);
    }

    .tile:focus-visible {
        outline-offset: -2px;
    }

    .title {
        margin-top: 8px;
        max-width: 100%;
        overflow: hidden;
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
        filter: drop-shadow(0 0 2px var(--halo-ink));
    }

    /* the plate under "+" darkens with the halo, so the icon holds on a bright picture */
    :global(:root[data-picture]) .add-icon,
    :global(:root[data-picture]) .folder-icon {
        background: color-mix(in srgb, var(--background) calc(var(--halo) * 100%), var(--helium-elevated-7));
    }

    :global(:root[data-picture]) .add:hover .add-icon,
    :global(:root[data-picture]) .tile:hover .folder-icon {
        background: color-mix(in srgb, var(--background) calc(var(--halo) * 100%), var(--helium-elevated-10));
    }

    .add-icon {
        display: grid;
        place-items: center;
        width: 48px;
        height: 48px;
        border-radius: 14px;
        background: var(--helium-elevated-7);
        transition: background-color calc(0.2s * var(--motion, 1));
    }

    .add:hover .add-icon {
        background: var(--helium-elevated-10);
    }

    .add-icon svg {
        width: 20px;
        height: 20px;
        stroke-width: 1.8;
    }

    /* small Prism circle button, appears like a tooltip */
    .edit {
        --size: 26px;
        position: absolute;
        top: 2px;
        right: 2px;
        color: var(--secondary);
        background-color: var(--background) !important;
        box-shadow: 0 0 0 1px var(--helium-elevated-10), 0 2px 6px var(--tooltip-shadow);
        opacity: 0;
        scale: 0.8;
        transition: opacity calc(0.15s * var(--motion, 1)), scale calc(0.15s * var(--motion, 1)), color calc(0.2s * var(--motion, 1));
    }

    .edit svg {
        width: 16px;
        height: 16px;
    }

    /* the number key for this tile, shown only while Alt is held */
    .hint {
        position: absolute;
        top: 2px;
        left: 2px;
        z-index: 1;
        display: grid;
        place-items: center;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        font-size: 11px;
        font-weight: 600;
        line-height: 1;
        color: var(--background);
        background-color: var(--secondary);
        pointer-events: none;
    }

    .tile-wrap:hover .edit,
    .edit:focus-visible {
        opacity: 1;
        scale: 1;
    }

    .edit:hover {
        color: var(--primary);
    }

    .scrim {
        position: fixed;
        inset: 0;
        z-index: 10;
        background: rgb(0 0 0 / 0.2);
    }

    /* same surface as the settings panel */
    .dialog {
        position: fixed;
        top: 50%;
        left: 50%;
        z-index: 11;
        display: flex;
        flex-direction: column;
        gap: var(--gap-2);
        width: min(calc(100vw - 32px), 380px);
        padding: var(--gap-4);
        border-radius: var(--card-border-radius);
        background: var(--background);
        outline: 1.5px solid var(--helium-elevated-10);
        outline-offset: -1.5px;
        box-shadow: 4px 4px 24px 0 var(--tooltip-shadow);
        translate: -50% -50%;
    }

    /* no translate: the dialogs of the list inside are fixed too, and must stay relative to the window */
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
        background: var(--background);
        outline: 1.5px solid var(--helium-elevated-10);
        outline-offset: -1.5px;
        box-shadow: 4px 4px 24px 0 var(--tooltip-shadow);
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
        transition: background-color calc(0.2s * var(--motion, 1)), scale calc(0.2s * var(--motion, 1));
    }

    .tile:hover .folder-icon {
        background: var(--helium-elevated-10);
    }

    /* a tile held over a folder goes into it */
    .tile-wrap.over .folder-icon {
        background: var(--helium-elevated-15);
        scale: 1.08;
    }

    .mini-folder {
        width: 18px;
        height: 18px;
        border-radius: 5px;
        background: var(--helium-elevated-10);
    }

    .dialog :global(h4),
    .folder > :global(h4) {
        margin: 0 0 4px;
        font-size: 18px;
        font-weight: 600;
    }

    .icon-row {
        display: flex;
        align-items: center;
        gap: var(--gap-2);
    }

    .icon-preview {
        display: grid;
        place-items: center;
        flex-shrink: 0;
        width: 56px;
        height: 56px;
    }

    .icon-empty {
        width: 48px;
        height: 48px;
        border-radius: 14px;
        border: 1.5px dashed var(--helium-elevated-15);
    }

    .icon-buttons {
        display: flex;
        flex-wrap: wrap;
        gap: var(--gap-1);
    }

    .file {
        display: none;
    }

    .icon-note {
        margin: 0;
        font-size: 13px;
        color: var(--tertiary);
    }

    .icon-note.error {
        color: var(--secondary);
    }

    .actions {
        display: flex;
        gap: var(--gap-1);
        margin-top: var(--gap-2);
    }

    .spacer {
        flex: 1;
    }
</style>

<script lang="ts">
    // Adds or edits a shortcut or a folder. The icon is the button that changes the icon; the
    // address comes first, the name is optional (its placeholder says what it would be).
    import { Button, IconCheck, IconWorld, Input } from "@imput/helium-prism";
    import { t } from "./i18n";
    import { menuPop, panelPop, pop, slide } from "./motion";
    import { trapFocus } from "./focusTrap";
    import { bookmarkFolders, canBookmarks, findFolder, folderContents, remember, watchBookmarks } from "./bookmarks.svelte";
    import { hostOf } from "./open";
    import { grant, perms } from "./permissions.svelte";
    import { arrows } from "./settings/radios";
    import { addIcon, IconError } from "./customIcons";
    import Segmented from "./Segmented.svelte";
    import SiteIcon from "./SiteIcon.svelte";
    import { cleanIcon, isFolder, normalizeUrl, type Shortcut } from "./storage.svelte";

    type Props = {
        /** what is edited; null for a new one */
        item: Shortcut | null;
        /** a new one starts as a folder */
        folder?: boolean;
        /** a new one may be a folder */
        folders?: boolean;
        contained?: boolean;
        tint?: string | null;
        onsave: (item: Shortcut) => void;
        onclose: () => void;
        onremove: () => void;
        /** inside a folder: take it out */
        onmoveout?: () => void;
    };
    let { item, folder = false, folders = false, contained = false, tint = null, onsave, onclose, onremove, onmoveout }: Props = $props();

    // the dialog is made anew for every item, so its first values are all it needs
    // svelte-ignore state_referenced_locally
    const start = { item: $state.snapshot(item), folder: item ? isFolder(item) : folder };
    let kind: "shortcut" | "folder" | "bookmarks" = $state(start.item?.bookmarks ? "bookmarks" : start.folder ? "folder" : "shortcut");
    const asBookmarks = $derived(kind === "bookmarks");
    /** either kind of folder */
    const asFolder = $derived(kind !== "shortcut");

    // the browser's folder a "bookmarks" one shows
    $effect(() => {
        if (asBookmarks) watchBookmarks();
    });
    const choices = $derived(asBookmarks && perms.bookmarks ? bookmarkFolders() : []);
    let chosen: string | null = $state(null);
    const pickedId = $derived(chosen ?? (start.item?.bookmarks ? findFolder(start.item.bookmarks)?.id : undefined));
    const picked = $derived(choices.find((f) => f.id === pickedId));
    let list: HTMLElement | undefined = $state();
    $effect(() => {
        if (list) list.querySelector("input:checked")?.closest("label")?.scrollIntoView({ block: "nearest" });
    });
    const preview = $derived(
        asBookmarks ? (picked ? folderContents(picked.id).slice(0, 4) : []) : (start.item?.items ?? []).slice(0, 4),
    );
    let title = $state(start.item?.title ?? "");
    let url = $state(start.item?.url ?? "");
    /** the icon choice (Shortcut.icon), "" for automatic */
    let icon = $state(start.item?.icon ?? "");
    /** address typed for "another site's icon" */
    let site = $state(start.item?.icon?.startsWith("site:") ? start.item.icon.slice(5) : "");
    let siteShown = $state(!!start.item?.icon?.startsWith("site:"));
    let error = $state("");
    let busy = $state(false);
    let dropping = $state(false);
    let menuOpen = $state(false);

    let fileInput: HTMLInputElement | undefined = $state();
    let urlInput: HTMLInputElement | undefined = $state();
    let titleInput: HTMLInputElement | undefined = $state();
    let siteInput: HTMLInputElement | undefined = $state();
    let iconButton: HTMLButtonElement | undefined = $state();
    let menu: HTMLElement | undefined = $state();

    $effect(() => (asFolder ? titleInput : urlInput)?.focus());
    $effect(() => menu?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus());

    const normalized = $derived(normalizeUrl(url));

    // the icon shown follows the address once it is typed to the end, not at every key: each new
    // address may be looked up
    let previewUrl = $state(start.item?.url ?? "");

    const source = $derived(icon.startsWith("img:") ? "upload" : siteShown ? "site" : "auto");

    /** a picked, pasted or dropped picture becomes the icon (stored now, used on Save) */
    async function useImage(file: File | null | undefined) {
        if (!file) return;
        error = "";
        busy = true;
        try {
            icon = await addIcon(file);
            site = "";
            siteShown = false;
        } catch (e) {
            error = t(e instanceof IconError && e.reason === "too_big" ? "icon_too_big" : "icon_not_read");
        } finally {
            busy = false;
        }
    }

    const imageIn = (data: DataTransfer | null) =>
        asFolder ? null : [...(data?.items ?? [])].find((x) => x.kind === "file" && x.type.startsWith("image/"))?.getAsFile();

    /** the typed address as a `site:` icon, once it looks like an address */
    function applySite() {
        const next = site.trim() ? normalizeUrl(site) : null;
        if (next && /^https?:/.test(next)) icon = `site:${next}`;
        else if (icon.startsWith("site:")) icon = "";
    }

    function choose(from: "auto" | "site" | "upload") {
        menuOpen = false;
        error = "";
        if (from === "upload") {
            iconButton?.focus();
            fileInput?.click();
        } else if (from === "site") {
            if (icon.startsWith("img:")) icon = "";
            siteShown = true;
            queueMicrotask(() => siteInput?.focus());
        } else {
            icon = site = "";
            siteShown = false;
            iconButton?.focus();
        }
    }

    function submit(e: SubmitEvent) {
        e.preventDefault();
        if (asBookmarks) {
            if (!picked) return;
            const ref = { id: picked.id, name: picked.title };
            remember(ref, picked.id);
            // without a name of its own it follows the browser's
            return onsave({ title: title.trim(), url: "", items: [], bookmarks: ref });
        }
        if (asFolder) {
            const name = title.trim() || t("folder");
            return onsave(start.item ? { ...start.item, title: name } : { title: name, url: "", items: [] });
        }
        if (!normalized) return;
        if (siteShown) applySite();
        const cleaned = cleanIcon(icon);
        onsave({ title: title.trim() || hostOf(normalized), url: normalized, ...(cleaned && { icon: cleaned }) });
    }

    const moveMenu = arrows(1, false, true);
    function onkeydown(e: KeyboardEvent) {
        if (!menuOpen) return;
        if (e.key === "Escape" || e.key === "Tab") {
            menuOpen = false;
            iconButton?.focus();
        } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            if (menu) moveMenu({ ...e, currentTarget: menu } as KeyboardEvent & { currentTarget: HTMLElement });
            return;
        } else return;
        // Esc here closes only the menu
        e.preventDefault();
        e.stopPropagation();
    }
</script>

{#snippet choice(from: "auto" | "site" | "upload", label: string)}
    <button type="button" class="glass-menu-item" role="menuitemradio" aria-checked={source === from} tabindex="-1" onclick={() => choose(from)}>
        <span class="label">{label}</span>
        {#if source === from}
            <span class="check" in:pop={{ from: 0.5, duration: 150 }}><IconCheck /></span>
        {/if}
    </button>
{/snippet}

<div class="scrim" role="presentation" onclick={onclose} transition:pop={{ from: 1, duration: 180 }}></div>
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
    {@attach trapFocus}
    class="dialog dialog-surface"
    role="dialog"
    aria-modal="true"
    tabindex="-1"
    aria-label={start.item ? t(asFolder ? "edit_folder" : "edit_shortcut") : t(asFolder ? "new_folder" : "add_shortcut")}
    transition:panelPop
    {onkeydown}
    onpointerdown={(e) => menuOpen && !(e.target as Element).closest(".icon-side") && (menuOpen = false)}
    onpaste={(e) => {
        const file = imageIn(e.clipboardData);
        if (!file) return;
        e.preventDefault();
        useImage(file);
    }}
    ondragover={(e) => {
        if (asFolder || !e.dataTransfer?.types.includes("Files")) return;
        e.preventDefault();
        dropping = true;
    }}
    ondragleave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && (dropping = false)}
    ondrop={(e) => {
        dropping = false;
        const file = imageIn(e.dataTransfer);
        if (!file) return;
        e.preventDefault();
        useImage(file);
    }}
>
    <form class="dialog-form" onsubmit={submit}>
    {#if !start.item && folders}
        <div class="kind">
            <Segmented
                options={[
                    { value: "shortcut", label: t("shortcut") },
                    { value: "folder", label: t("folder") },
                    ...(canBookmarks ? [{ value: "bookmarks" as const, label: t("bookmarks") }] : []),
                ]}
                bind:value={kind}
                label={t("add")}
            />
        </div>
    {/if}

    <div class="main">
        {#if asFolder}
            <span class="icon-box folder-box" aria-hidden="true">
                {#each preview as sub}
                    {#if isFolder(sub)}
                        <span class="mini"></span>
                    {:else}
                        <SiteIcon url={sub.url} title={sub.title} size={22} {tint} custom={sub.icon} />
                    {/if}
                {:else}
                    <svg class="empty" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h4l3 3h7a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2" /></svg>
                {/each}
            </span>
        {:else}
            <div class="icon-side">
                <button
                    bind:this={iconButton}
                    type="button"
                    class={["icon-box", dropping && "dropping", busy && "busy"]}
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    aria-label={t("change_icon")}
                    title={t("change_icon")}
                    onclick={() => (menuOpen = !menuOpen)}
                >
                    {#if previewUrl || icon}
                        <SiteIcon url={previewUrl} title={title || hostOf(previewUrl)} size={52} {contained} {tint} custom={icon} auto={!!previewUrl} />
                    {:else}
                        <span class="empty" aria-hidden="true"><IconWorld /></span>
                    {/if}
                    <span class="pen" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4" /><path d="M13.5 6.5l4 4" /></svg>
                    </span>
                </button>
                {#if menuOpen}
                    <div bind:this={menu} class="menu glass-surface" role="menu" aria-label={t("change_icon")} transition:menuPop>
                        {@render choice("auto", t("icon_auto"))}
                        {@render choice("site", t("icon_from_site"))}
                        {@render choice("upload", t("upload_icon"))}
                    </div>
                {/if}
            </div>
        {/if}

        <div class="fields">
            {#if !asFolder}
                <Input
                    bind:value={url}
                    bind:input={urlInput}
                    name="shortcut-url"
                    inputmode="url"
                    aria-label={t("address")}
                    placeholder="example.com"
                    spellcheck="false"
                    autocapitalize="off"
                    autocomplete="off"
                    onchange={() => (previewUrl = normalized ?? "")}
                />
            {/if}
            <Input
                bind:value={title}
                bind:input={titleInput}
                name="shortcut-title"
                aria-label={t("name")}
                placeholder={picked?.title || (!asFolder && normalized && hostOf(normalized)) || t("name")}
                autocomplete="off"
            />
        </div>
    </div>

    {#if asBookmarks}
        {#if !canBookmarks}
            <p class="note">{t("bookmarks_unsupported")}</p>
        {:else if !perms.bookmarks}
            <div class="access">
                <p class="note">{t("bookmarks_denied")}</p>
                <Button onclick={() => grant("bookmarks")}>{t("bookmarks_allow")}</Button>
            </div>
        {:else}
            <div bind:this={list} class="choices" role="radiogroup" aria-label={t("bookmarks_choose")}>
                {#each choices as f (f.id)}
                    <label style:padding-inline-start="{10 + Math.min(f.depth, 6) * 16}px">
                        <input type="radio" name="bookmark-folder" value={f.id} checked={f.id === pickedId} onchange={() => (chosen = f.id)} />
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4l3 3h7a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2" /></svg>
                        <span class="choice-name">{f.title}</span>
                        <span class="count">{f.count}</span>
                    </label>
                {/each}
            </div>
            <p class="note">{t("bookmarks_hint")}</p>
        {/if}
    {/if}

    {#if siteShown && !asFolder}
        <div transition:slide={{ duration: 200 }}>
            <Input
                bind:value={site}
                bind:input={siteInput}
                name="shortcut-icon-site"
                inputmode="url"
                aria-label={t("icon_from_site")}
                placeholder={t("icon_site_placeholder")}
                spellcheck="false"
                autocapitalize="off"
                autocomplete="off"
                onchange={applySite}
            />
        </div>
    {/if}
    {#if error && !asFolder}
        <p class="note error" role="alert">{error}</p>
    {:else if source === "upload" && !asFolder}
        <p class="note">{t("icon_local")}</p>
    {/if}

    <input
        bind:this={fileInput}
        class="file"
        type="file"
        name="shortcut-icon-file"
        accept="image/*"
        tabindex="-1"
        aria-hidden="true"
        onchange={(e) => {
            const input = e.currentTarget;
            useImage(input.files?.[0]);
            input.value = "";
        }}
    />

    <div class="dialog-actions actions">
        {#if start.item}
            <button type="button" class="tool remove" aria-label={t("remove")} title={t("remove")} onclick={onremove}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16" /><path d="M10 11v6" /><path d="M14 11v6" /><path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12" /><path d="M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3" /></svg>
            </button>
            {#if onmoveout && !asFolder}
                <button type="button" class="tool" aria-label={t("move_out")} title={t("move_out")} onclick={onmoveout}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19h-7a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2h4l3 3h7a2 2 0 0 1 2 2v3" /><path d="M16 22l5 -5" /><path d="M21 21.500v-4.500h-4.500" /></svg>
                </button>
            {/if}
        {/if}
        <span class="dialog-spacer"></span>
        <Button onclick={onclose}>{t("cancel")}</Button>
        <Button primary type="submit" disabled={busy || (asBookmarks ? !picked : !asFolder && !normalized)}>{t(start.item ? "save" : "add")}</Button>
    </div>
    </form>
</div>

<style>
    .dialog {
        gap: 10px;
        padding: 16px;
        border-radius: 24px;
    }

    .kind {
        align-self: stretch;
        margin-bottom: 4px;
    }

    .main {
        display: flex;
        align-items: stretch;
        gap: 10px;
    }

    .icon-side {
        position: relative;
        display: flex;
        flex-shrink: 0;
    }

    /* as tall as the two fields next to it */
    .icon-box {
        position: relative;
        display: grid;
        flex-shrink: 0;
        place-items: center;
        width: 112px;
        height: 112px;
        min-height: 0;
        padding: 0 !important;
        border: none;
        border-radius: 18px;
        background: var(--helium-elevated-7) !important;
        backdrop-filter: none !important;
        color: var(--tertiary);
        transition:
            background-color calc(0.18s * var(--motion, 1)) var(--ease-out),
            box-shadow calc(0.18s * var(--motion, 1)) var(--ease-out),
            transform calc(0.18s * var(--motion, 1)) var(--ease-out);
    }

    button.icon-box {
        cursor: pointer;
    }

    button.icon-box:active {
        transform: scale(0.97);
    }

    button.icon-box:is(:hover, [aria-expanded="true"]) {
        background: var(--helium-elevated-10) !important;
    }

    .icon-box.dropping {
        box-shadow: inset 0 0 0 2px var(--helium-elevated);
    }

    .icon-box.busy {
        opacity: 0.6;
    }

    .folder-box {
        grid-template-columns: repeat(2, 24px);
        grid-auto-rows: 24px;
        place-content: center;
        gap: 8px;
    }

    .folder-box:has(.empty) {
        grid-template-columns: auto;
        grid-auto-rows: auto;
    }

    .mini {
        width: 22px;
        height: 22px;
        border-radius: 6px;
        background: var(--helium-elevated-15);
    }

    .empty {
        width: 40px;
        height: 40px;
    }

    .pen {
        position: absolute;
        inset-inline-end: 7px;
        bottom: 7px;
        display: grid;
        place-items: center;
        width: 26px;
        height: 26px;
        border-radius: 50%;
        background: var(--background);
        box-shadow: 0 0 0 1px var(--surface-edge), var(--shadow-control);
        color: var(--secondary);
        transition: color calc(0.16s * var(--motion, 1)) var(--ease-out), transform calc(0.18s * var(--motion, 1)) var(--ease-out);
    }

    .icon-box:hover .pen {
        color: var(--primary);
        transform: scale(1.06);
    }

    .pen svg {
        width: 14px;
        height: 14px;
    }

    .fields {
        display: flex;
        flex: 1;
        flex-direction: column;
        justify-content: center;
        gap: 10px;
        min-width: 0;
    }

    .fields :global(.input-field) {
        width: 100%;
        height: 51px;
    }

    /* like the search engine menu */
    .menu {
        position: absolute;
        top: calc(100% + 6px);
        left: 0;
        z-index: 1;
        display: flex;
        flex-direction: column;
        width: 224px;
        padding: 6px;
        border-radius: 16px;
        transform-origin: 25% top;
    }

    .menu button {
        gap: 9px;
        text-align: start;
    }

    .menu button[aria-checked="true"] {
        color: var(--primary);
    }

    .menu button:is(:hover, :focus-visible) {
        background: var(--helium-elevated-10) !important;
        color: var(--primary);
        outline: none;
    }

    .check {
        display: grid;
        place-items: center;
        color: var(--helium-elevated);
    }

    .check :global(svg) {
        width: 18px;
        height: 18px;
    }

    .label {
        flex: 1;
    }

    .file {
        display: none;
    }

    .access {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
        padding: 8px 0;
        text-align: center;
    }

    .choices {
        display: flex;
        flex-direction: column;
        max-height: min(240px, 35dvh);
        padding: 6px;
        overflow-y: auto;
        overscroll-behavior: contain;
        border-radius: 16px;
        background: var(--helium-elevated-7);
    }

    .choices label {
        position: relative;
        display: flex;
        flex-shrink: 0;
        align-items: center;
        gap: 9px;
        min-height: 36px;
        padding: 6px 10px;
        border-radius: 10px;
        color: var(--secondary);
        font-size: 14px;
        cursor: pointer;
        transition:
            background-color calc(0.14s * var(--motion, 1)) var(--ease-out),
            color calc(0.14s * var(--motion, 1)) var(--ease-out);
    }

    .choices label:hover {
        color: var(--primary);
    }

    .choices label:has(:checked) {
        background: var(--helium-elevated-10);
        color: var(--primary);
    }

    .choices label:has(:focus-visible) {
        box-shadow: inset 0 0 0 1.5px var(--helium-elevated);
    }

    /* the row is the control; the radio only takes the keyboard */
    .choices input {
        position: absolute;
        opacity: 0;
        pointer-events: none;
    }

    .choices svg {
        flex-shrink: 0;
        width: 18px;
        height: 18px;
    }

    .choice-name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .count {
        color: var(--tertiary);
        font-variant-numeric: tabular-nums;
    }

    .note {
        margin: 0;
        padding: 0 4px;
        font-size: 13px;
        color: var(--secondary);
    }

    .note.error {
        color: var(--danger);
    }

    .actions {
        align-items: center;
        margin-top: 4px;
    }

    .tool {
        display: grid;
        place-items: center;
        width: 40px;
        height: 40px;
        min-height: 0;
        padding: 0 !important;
        border: none;
        border-radius: 50%;
        background: none !important;
        backdrop-filter: none !important;
        color: var(--secondary);
        cursor: pointer;
        transition:
            background-color calc(0.16s * var(--motion, 1)) var(--ease-out),
            color calc(0.16s * var(--motion, 1)) var(--ease-out),
            transform calc(0.16s * var(--motion, 1)) var(--ease-out);
    }

    .tool:active {
        transform: scale(0.92);
    }

    .tool:hover {
        background: var(--helium-elevated-10) !important;
        color: var(--primary);
    }

    .tool.remove:hover {
        background: var(--danger-soft) !important;
        color: var(--danger);
    }

    .tool svg {
        width: 20px;
        height: 20px;
    }
</style>

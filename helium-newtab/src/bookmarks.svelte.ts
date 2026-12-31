// Bookmark folders shown among the shortcuts (Shortcut.bookmarks). The settings keep only which
// folder it is: what's inside is read from the browser and follows it, nothing is written back.
import { readLs, writeLs } from "./db";
import { t } from "./i18n";
import { perms } from "./permissions.svelte";
import { isFolder, normalizeUrl, type BookmarksRef, type Shortcut } from "./storage.svelte";

type Node = chrome.bookmarks.BookmarkTreeNode;

/** outside the extension there are no bookmarks to read */
export const canBookmarks = typeof chrome !== "undefined" && !!chrome.permissions;

let tree: Node[] | null = $state.raw(null);
const byId = $derived.by(() => {
    const map = new Map<string, Node>();
    const walk = (nodes: Node[]) => {
        for (const n of nodes) {
            if (n.url) continue;
            map.set(n.id, n);
            walk(n.children ?? []);
        }
    };
    walk(tree ?? []);
    return map;
});

async function read() {
    try {
        tree = await chrome.bookmarks.getTree();
    } catch {
        tree = null; // the permission was taken back
    }
}

let timer: ReturnType<typeof setTimeout> | undefined;
// deleting or importing many bookmarks fires an event for each
const changed = () => {
    clearTimeout(timer);
    timer = setTimeout(read, 80);
};

/** reads the bookmarks and keeps them up to date; does nothing without the permission */
export function watchBookmarks() {
    if (!perms.bookmarks || !chrome.bookmarks) return;
    const b = chrome.bookmarks;
    // adding the same listener again is a no-op
    for (const event of [b.onCreated, b.onRemoved, b.onChanged, b.onMoved, b.onChildrenReordered, b.onImportEnded])
        (event as chrome.events.Event<() => void>).addListener(changed);
    void read();
}

// Settings sync between devices but bookmark ids don't: the same id can be another folder there.
// So an id is trusted once this device has matched it, and looked up by its name before that.
const KNOWN = "bookmark-folders";
let known: Record<string, string> = {};
try {
    known = JSON.parse(readLs(KNOWN) ?? "{}") ?? {};
} catch {}
const keyOf = (ref: BookmarksRef) => `${ref.id}/${ref.name}`;

/** this device's folder for `ref` is `id`; it stays so when the folder is renamed */
export function remember(ref: BookmarksRef, id: string) {
    if (known[keyOf(ref)] === id) return;
    known[keyOf(ref)] = id;
    writeLs(KNOWN, JSON.stringify(known));
}

/** the browser's folder for `ref`, if this device has it */
export function findFolder(ref: BookmarksRef): Node | null {
    const mine = byId.get(known[keyOf(ref)]);
    if (mine) return mine;
    const same = byId.get(ref.id);
    // the bookmarks bar and its siblings have fixed ids, and names in the browser's language
    let found = same && (same.title === ref.name || same.parentId === "0") ? same : null;
    if (!found) {
        let match: Node | null = null;
        for (const n of byId.values()) {
            if (n.title !== ref.name) continue;
            if (match) {
                match = null;
                break;
            }
            match = n;
        }
        found = match;
    }
    if (found) remember(ref, found.id);
    return found;
}

/** every bookmark folder in tree order, for the picker */
export function bookmarkFolders() {
    const out: { id: string; title: string; depth: number; count: number }[] = [];
    const walk = (nodes: Node[], depth: number) => {
        for (const n of nodes) {
            if (n.url) continue;
            out.push({ id: n.id, title: n.title || t("folder"), depth, count: (n.children ?? []).filter((c) => c.url).length });
            walk(n.children ?? [], depth + 1);
        }
    };
    // the root itself has no name and only holds the bookmarks bar and its siblings
    for (const root of tree ?? []) walk(root.children ?? [], 0);
    return out;
}

const toShortcuts = (nodes: Node[]): Shortcut[] =>
    nodes.flatMap((n): Shortcut[] => {
        if (!n.url) return [{ title: n.title, url: "", items: toShortcuts(n.children ?? []) }];
        // bookmarklets and files can't be opened from here
        const url = normalizeUrl(n.url);
        return url ? [{ title: n.title, url }] : [];
    });

// one list per folder until the bookmarks change
const converted = new WeakMap<Node, Shortcut[]>();
const NONE: Shortcut[] = [];

/** bookmarks inside a resolved folder node, cached until the tree refreshes */
function nodeShortcuts(node: Node): Shortcut[] {
    let list = converted.get(node);
    if (!list) converted.set(node, (list = toShortcuts(node.children ?? [])));
    return list;
}

/** what a folder holds: its own shortcuts, or the bookmarks in the browser's folder */
export function contents(folder: Shortcut): Shortcut[] {
    if (!folder.bookmarks) return folder.items ?? NONE;
    const node = canBookmarks && perms.bookmarks && tree ? findFolder(folder.bookmarks) : null;
    return node ? nodeShortcuts(node) : NONE;
}

/** bookmarks inside a browser folder by id (for the picker preview) */
export function folderContents(id: string): Shortcut[] {
    const node = byId.get(id);
    return node ? nodeShortcuts(node) : NONE;
}

type BookmarksState = "loading" | "unsupported" | "denied" | "missing" | "ready";

export function bookmarksState(folder: Shortcut): BookmarksState {
    if (!canBookmarks) return "unsupported";
    if (!perms.epoch) return "loading";
    if (!perms.bookmarks) return "denied";
    if (!tree) return "loading";
    return findFolder(folder.bookmarks!) ? "ready" : "missing";
}

/** a folder's own name; a bookmark folder without one goes by its name in the browser */
export function folderName(folder: Shortcut) {
    const ref = folder.bookmarks;
    return folder.title || (ref && (findFolder(ref)?.title || ref.name)) || t("folder");
}

/** some shortcut, at any depth, is a bookmark folder */
export const usesBookmarks = (list: Shortcut[]): boolean =>
    list.some((s) => !!s.bookmarks || (isFolder(s) && usesBookmarks(s.items!)));

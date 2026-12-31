// How the settings are laid out in chrome.storage.sync, and how two versions of them are merged.
// Plain functions without the browser or runes, so they can be run on their own.
//
// One item there holds 8 KB at most. While the settings fit they are one item, `settings`, as they
// always were. When they don't, the lists that grow (shortcuts, bangs) move out into the items
// `settings-0`, `settings-1`…, and `settings.parts` says how many there are and of which save:
// browsers sync item by item, so another device may see the new half of a save before the rest.

type Raw = Record<string, unknown>;

export const KEY = "settings";
export const partKey = (i: number) => `${KEY}-${i}`;
const LISTS = ["links", "customBangs"] as const;
/** QUOTA_BYTES_PER_ITEM is 8192 for the key and the JSON of the value; a little is left spare */
const MAX_ITEM = 8000;

const encoder = new TextEncoder();
const bytes = (value: unknown) => encoder.encode(JSON.stringify(value)).length;

/** the items to store for `settings` */
export function split(settings: Raw, rev: string): Record<string, unknown> {
    if (KEY.length + bytes(settings) <= MAX_ITEM) return { [KEY]: settings };
    const rest = { ...settings };
    const lists: Raw = {};
    for (const key of LISTS) {
        lists[key] = rest[key];
        delete rest[key];
    }
    // the text is cut rather than the list: a single folder can be over the limit too
    const texts: string[] = [];
    let text = "";
    let size = 0;
    const room = MAX_ITEM - partKey(99).length - bytes({ rev, text: "" });
    // by code point, so no character is cut in half; quotes are escaped again inside the item
    for (const char of JSON.stringify(lists)) {
        const n = bytes(char) - 2;
        if (size + n > room) {
            texts.push(text);
            text = "";
            size = 0;
        }
        text += char;
        size += n;
    }
    texts.push(text);
    const items: Record<string, unknown> = { [KEY]: { ...rest, parts: { rev, count: texts.length } } };
    texts.forEach((text, i) => (items[partKey(i)] = { rev, text }));
    return items;
}

/** the settings in these items; "torn" when some parts of the save haven't arrived yet */
export function join(items: Record<string, unknown>): Raw | null | "torn" {
    const main = items[KEY] as Raw | undefined;
    if (!main) return null;
    const { parts, ...rest } = main as Raw & { parts?: { rev: string; count: number } };
    // a version without parts keeps the marker it doesn't know, but writes the shortcuts next to it
    if (!parts || rest.links) return rest;
    let text = "";
    for (let i = 0; i < parts.count; i++) {
        const part = items[partKey(i)] as { rev?: string; text?: string } | undefined;
        if (part?.rev !== parts.rev || typeof part.text !== "string") return "torn";
        text += part.text;
    }
    try {
        return { ...rest, ...JSON.parse(text) };
    } catch {
        return "torn";
    }
}

/** the part items that `written` no longer uses */
export const leftovers = (items: Record<string, unknown>, written: Record<string, unknown>) =>
    Object.keys(items).filter((key) => /^settings-\d+$/.test(key) && !(key in written));

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

type Item = { title?: string; items?: Item[]; bookmarks?: unknown };
const isOwnFolder = (x: Item) => Array.isArray(x?.items) && !x.bookmarks;

/** both sides changed the list: what either added stays, what either removed goes */
function mergeList(base: Item[], mine: Item[], theirs: Item[]): Item[] {
    const keys = (list: Item[]) => new Set(list.map((x) => JSON.stringify(x)));
    const [inBase, inMine, inTheirs] = [keys(base), keys(mine), keys(theirs)];
    const used = new Set<Item>();
    const twin = (list: Item[], folder: Item) => list.find((x) => isOwnFolder(x) && x.title === folder.title);
    const out = mine.flatMap((x) => {
        const key = JSON.stringify(x);
        if (inTheirs.has(key)) return [x];
        // a folder changed on both sides, or on theirs only: merged inside
        const other = isOwnFolder(x) ? twin(theirs, x) : undefined;
        if (other && !used.has(other)) {
            used.add(other);
            return [{ ...x, items: mergeList(twin(base, x)?.items ?? [], x.items!, other.items!) }];
        }
        return inBase.has(key) ? [] : [x];
    });
    for (const x of theirs) {
        const key = JSON.stringify(x);
        if (!used.has(x) && !inBase.has(key) && !inMine.has(key)) out.push(x);
    }
    return out;
}

/** `mine` and `theirs` both started from `base`: each setting is taken from the side that changed it */
export function merge<T extends object>(base: T, mine: T, theirs: T): T {
    const out = { ...theirs };
    for (const key of Object.keys(mine) as (keyof T)[]) {
        if (same(mine[key], theirs[key]) || same(base[key], mine[key])) continue;
        const lists = [base[key], mine[key], theirs[key]];
        out[key] =
            !same(base[key], theirs[key]) && lists.every(Array.isArray)
                ? (mergeList(...(lists as unknown as [Item[], Item[], Item[]])) as T[keyof T])
                : mine[key];
    }
    return out;
}

/** the settings of `next` that differ from `now` */
export function changes<T extends object>(now: T, next: T): Partial<T> {
    const out: Partial<T> = {};
    for (const key of Object.keys(next) as (keyof T)[]) if (!same(now[key], next[key])) out[key] = next[key];
    return out;
}

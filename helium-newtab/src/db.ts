// One IndexedDB database for everything too big for chrome.storage: the wallpapers
// (wallpaper.svelte.ts, keys `wp:`), uploaded shortcut icons (customIcons.ts, keys `ic:`)
// and the user's own logo and tab icon (brand/customBrand.svelte.ts, keys `brand:`).
const DB = "shimmer-tab";
const STORE = "kv";

/** Safe localStorage read (returns null if blocked or unavailable). */
export function readLs(key: string): string | null {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

/** Safe localStorage write; passing `null` removes the key. */
export function writeLs(key: string, value: string | null) {
    try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
    } catch {}
}

let cached: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
    if (!cached) {
        cached = new Promise((resolve, reject) => {
            const req = indexedDB.open(DB, 1);
            req.onupgradeneeded = () => req.result.createObjectStore(STORE);
            req.onsuccess = () => {
                const db = req.result;
                db.onclose = () => (cached = null);
                db.onversionchange = () => {
                    db.close();
                    cached = null;
                };
                resolve(db);
            };
            req.onerror = () => {
                cached = null;
                reject(req.error);
            };
            req.onblocked = () => {
                cached = null;
                reject(new Error("IndexedDB blocked"));
            };
        });
    }
    return cached;
}

export async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
        const req = work(db.transaction(STORE, mode).objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

export async function transact(work: (store: IDBObjectStore) => void) {
    const db = await open();
    await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, "readwrite");
        work(tx.objectStore(STORE));
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

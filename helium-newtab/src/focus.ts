import { WEB } from "./permissions.svelte";
import { loadCached } from "./storage.svelte";

// Chromium focuses the address bar on a new tab, and a page cannot take that focus back.
// A tab the extension opens itself gives the focus to the page, so with the option on the
// new tab is swapped for one of those, marked with this query.
const MARK = "?focus";

/** this page is the replacement tab: it should put the cursor in the search bar */
export const focusRequested = location.search === MARK;

/** true when this tab is being replaced, and so has nothing to render */
export function reopenForFocus(): boolean {
    if (WEB || focusRequested || typeof chrome === "undefined" || !chrome.tabs || !chrome.runtime?.id) return false;
    // only a fresh tab: going Back to the new tab page must not throw away the forward history
    if (history.length > 1 || !loadCached().focusSearch) return false;

    chrome.tabs.getCurrent((tab) => {
        if (!tab?.id) return;
        const { id, windowId, index, active, pinned, groupId } = tab;
        const url = chrome.runtime.getURL(`index.html${MARK}${location.hash}`);
        chrome.tabs.create({ url, windowId, index, active, pinned }, (created) => {
            if (chrome.runtime.lastError || !created?.id) return;
            if (groupId > -1) chrome.tabs.group({ groupId, tabIds: created.id });
            chrome.tabs.remove(id);
        });
    });
    return true;
}

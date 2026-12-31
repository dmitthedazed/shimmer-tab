// Backup file: everything lives in `settings` (shortcuts included), so that's the file.
// Version 2 adds the uploaded shortcut icons (`icons`, id → base64 picture) and the user's own
// logo and tab icon (`brand`), which live in IndexedDB and don't sync. Wallpapers stay out: they are far bigger.
import { brandImages, restoreBrandImages } from "./brand/customBrand.svelte";
import { t } from "./i18n";
import { iconData, restoreIcon } from "./customIcons";
import { countLinks, defaults, iconIds, normalize, parseShortcutsJson, type Settings } from "./storage.svelte";

const FORMAT = "shimmer-tab";
const OLD_FORMATS = ["helium-prism-newtab"];

/** downloads the settings as a file; returns the note to show */
export async function exportSettings(settings: Settings) {
    const snapshot = $state.snapshot(settings);
    const icons: Record<string, { type: string; data: string }> = {};
    for (const id of new Set(iconIds(snapshot.links))) {
        const icon = await iconData(id);
        if (icon) icons[id] = icon;
    }
    const data = { format: FORMAT, version: 2, exported: new Date().toISOString(), settings: snapshot, icons, brand: brandImages() };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `shimmer-tab-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return t("saved_to_your_downloads");
}

/** a backup replaces the settings, all but the language the page is in; a list of links (or a Yet Another Speed Dial export) is added to the shortcuts */
export async function importSettings(file: File, settings: Settings) {
    try {
        const data = JSON.parse(await file.text());
        const added = Array.isArray(data) || Array.isArray(data?.shortcuts) || Array.isArray(data?.yasd?.bookmarks) ? parseShortcutsJson(data) : [];
        if (added.length) {
            settings.links = [...settings.links, ...added];
            return { ok: true, text: t("shortcuts_added", { count: countLinks(added) }) };
        }
        const raw = data?.format === FORMAT || OLD_FORMATS.includes(data?.format) ? data.settings : data;
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, text: t("that_file_isn_t") };
        // pictures first, so the shortcuts that use them show them right away
        const icons = data?.icons && typeof data.icons === "object" ? data.icons : {};
        await Promise.all(Object.entries(icons).map(([id, icon]) => restoreIcon(id, icon)));
        await restoreBrandImages(data?.brand);
        Object.assign(settings, normalize(raw), { language: settings.language });
        return { ok: true, text: t("backup_loaded") };
    } catch {
        return { ok: false, text: t("that_file_isn_t") };
    }
}

export function resetSettings(settings: Settings) {
    Object.assign(settings, structuredClone(defaults), { language: settings.language });
    return t("back_to_defaults");
}

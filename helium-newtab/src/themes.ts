// Ready palettes: the same CSS variables the browser's color fills in (theme.ts). Picked in
// Settings → Look; bundled, so the first paint already has them. Collected by samba
// (white-wolf-err) for Glint Tab; the palettes belong to the authors named in themes.json.
import list from "./themes.json";

export type Theme = { name: string; author?: string; scheme: "dark" | "light"; colors: Record<string, string> };

export const THEMES = list as Record<string, Theme>;

export const themeOf = (id: string): Theme | null => (Object.hasOwn(THEMES, id) ? THEMES[id] : null);

// Ready palettes: the same CSS variables the browser's color fills in (theme.ts). Picked in
// Settings, first page; bundled, so the first paint already has them. Collected by samba
// (white-wolf-err) for Glint Tab; the palettes belong to the authors named in themes.json.
import list from "./themes.json";

type Colors = Record<string, string>;
/** `other`: the same theme in the other scheme, for a background that needs it (a light theme on
 * the stars, a dark one on a bright picture): another palette's id, or colors of its own */
export type Theme = { name: string; author?: string; scheme: "dark" | "light"; colors: Colors; other: string | Colors };

export const THEMES = list as unknown as Record<string, Theme>;

export const themeOf = (id: string): Theme | null => (Object.hasOwn(THEMES, id) ? THEMES[id] : null);

/** the theme in this scheme: itself or its counterpart */
export function inScheme(theme: Theme, scheme: Theme["scheme"]): Theme {
    if (theme.scheme === scheme) return theme;
    return typeof theme.other === "string" ? THEMES[theme.other] : { ...theme, scheme, colors: theme.other };
}

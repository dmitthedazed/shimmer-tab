// Ready palettes: the same CSS variables the browser's color fills in (theme.ts). Picked in
// Settings, first page; bundled, so the first paint already has them. Collected by samba
// (white-wolf-err) for Glint Tab; the palettes live in compact tuple form in themes.json.
import list from "./themes.json";

type Colors = Record<string, string>;
type PackedColors = string[];
type PackedTheme = [name: string, light: 0 | 1, colors: PackedColors, other: string | PackedColors];
/** `other`: the same theme in the other scheme, for a background that needs it (a light theme on
 * the stars, a dark one on a bright picture): another palette's id, or colors of its own */
export type Theme = { name: string; scheme: "dark" | "light"; colors: Colors; other: string | Colors };

const COLOR_KEYS = [
    "--background", "--primary", "--secondary", "--tertiary", "--white",
    "--helium-blue", "--helium-blue-hover", "--helium-blue-press", "--helium-elevated",
    "--tooltip-bg", "--bg-gradient-start", "--bg-gradient-end",
    "--stars-top", "--stars-bottom", "--star-color",
] as const;

function unpack(a: PackedColors): Colors {
    const full = a.length === 12 ? [...a.slice(0, 6), "", "", "", ...a.slice(6)] : a;
    const out: Colors = { "--bg-surface": full[0] };
    for (let i = 0; i < COLOR_KEYS.length; i++) {
        out[COLOR_KEYS[i]] = i >= 6 && i <= 8 && full[i] === "" ? full[5] : full[i];
    }
    return out;
}

export const THEMES: Record<string, Theme> = Object.fromEntries(
    Object.entries(list as unknown as Record<string, PackedTheme>).map(([id, [name, light, colors, other]]) => [
        id,
        { name, scheme: light ? "light" : "dark", colors: unpack(colors), other: typeof other === "string" ? other : unpack(other) },
    ]),
);

export const themeOf = (id: string): Theme | null => (Object.hasOwn(THEMES, id) ? THEMES[id] : null);

/** the theme in this scheme: itself or its counterpart */
export function inScheme(theme: Theme, scheme: Theme["scheme"]): Theme {
    if (theme.scheme === scheme) return theme;
    return typeof theme.other === "string" ? THEMES[theme.other] : { ...theme, scheme, colors: theme.other };
}

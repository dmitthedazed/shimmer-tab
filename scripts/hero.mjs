// The page of the README's hero in six looks, all laid out the same, for hero.py to cut into stripes.
// Usage: node hero.mjs <outdir> [names...] (record-clips.sh hero runs it)
import { mkdirSync, writeFileSync } from "node:fs";
import { baseSettings, connect } from "./rec-lib.mjs";

const [OUT, ...only] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const r = await connect();
await r.spring();
const base = { ...baseSettings, intro: false, weather: false, clock: false, logo: "wordmark", effects: "beauty", links: baseSettings.links.filter((l) => !["X", "ChatGPT"].includes(l.title)) };
const tint = { iconTint: true, tintColor: "accent" };
const tiles = { iconStyle: "contained" };
const looks = {
    default: { background: "shimmer" },
    latte: { background: "shimmer", theme: "catppuccin-latte", ...tiles },
    gruvbox: { background: "shimmer", theme: "gruvbox-dark", ...tint },
    picture: { background: "image", wallpaperDim: false },
    solarized: { background: "shimmer", theme: "solarized-dark", ...tint },
    white: { background: "shimmer", theme: "white" },
};
await r.send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 560, deviceScaleFactor: 2, mobile: false });
await r.setup(base, { wait: 5000 });
for (const [name, look] of Object.entries(looks)) {
    if (only.length && !only.includes(name)) continue;
    await r.setup({ ...base, ...look }, { wait: 4000, pictures: look.background === "image" ? 1 : 0 });
    await r.ev(`document.getElementById("demo-cursor")?.remove()`);
    const res = await r.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(`${OUT}/${name}.png`, Buffer.from(res.result.data, "base64"));
}
process.exit(0);

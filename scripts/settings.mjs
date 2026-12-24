// Three pages of the settings panel, each in its own theme, for settings.py to put on a card.
// Usage: node settings.mjs <outdir> (record-clips.sh settings runs it)
import { mkdirSync, writeFileSync } from "node:fs";
import { baseSettings, connect } from "./rec-lib.mjs";

const OUT = process.argv[2];
mkdirSync(OUT, { recursive: true });
const r = await connect();
await r.spring();
await r.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 3, mobile: false });
await r.setup({ ...baseSettings, intro: false }, { wait: 4000 });
for (const [page, theme] of [["home", "default"], ["shortcuts", "catppuccin-latte"], ["layout", "gruvbox-dark"]]) {
    await r.setup({ ...baseSettings, intro: false, background: "none", theme }, { wait: 2500 });
    await r.clickEl(`document.querySelector('[aria-label="Settings"]')`, 200);
    await r.sleep(800);
    if (page !== "home") await r.clickEl(`document.querySelector('[data-page="${page}"]')`, 200);
    await r.moveTo(60, 700, 200);
    await r.ev(`document.getElementById("demo-cursor")?.remove(); document.activeElement?.blur()`);
    await r.sleep(900);
    const [x, y, width, height] = await r.ev(`(() => { const b = document.querySelector("aside").getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; })()`);
    const res = await r.send("Page.captureScreenshot", { format: "png", clip: { x, y, width, height, scale: 1 } });
    writeFileSync(`${OUT}/${page}.png`, Buffer.from(res.result.data, "base64"));
    console.log(page, width, height);
}
process.exit(0);

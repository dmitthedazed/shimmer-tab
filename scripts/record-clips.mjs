// The README's clips: a small window, so that the page stays readable at half a column, and a new
// theme or wallpaper for each. Usage: node record-clips.mjs <outdir> [clip names...]
import { baseSettings, connect } from "./rec-lib.mjs";

const OUT = process.argv[2];
const only = process.argv.slice(3);
const r = await connect();
const { sleep } = r;
const base = { ...baseSettings, intro: false, weather: false, links: baseSettings.links.filter((l) => !["X", "ChatGPT", "Figma"].includes(l.title)) };
const gear = `document.querySelector('[aria-label="Settings"]')`;
const search = `document.querySelector('input[type=search]')`;
const labelled = (name) => `document.querySelector('[aria-label="${name}"]')`;
const page = (name) => `document.querySelector('[data-page="${name}"]')`;
const wallpaper = (name) => r.byText(".bg-option", name);
const sw = (name) => r.byText("[role=switch], button", name);

/** The window's size: small, or a bit wider when the settings panel has to fit beside the page. */
const size = (width) =>
    r.send("Emulation.setDeviceMetricsOverride", { width, height: Math.round(width * 0.6244), deviceScaleFactor: 1640 / width, mobile: false });

/** Opens settings, and one of their pages, before the recording starts. */
async function openSettings(name) {
    await size(1080);
    await sleep(300);
    await r.clickEl(gear, 200);
    await sleep(500);
    if (name) await r.clickEl(page(name), 200);
    await sleep(600);
}

const clips = {
    // stripes punch down, stars fly in, the sky fades up, and around again
    async wallpapers(dir) {
        await r.setup({ ...base, background: "stars", align: "left" });
        await openSettings();
        r.start(dir);
        await sleep(300);
        for (const name of ["Shimmer", "Weather", "Stars"]) {
            await r.clickEl(wallpaper(name), 400);
            await sleep(1700);
        }
    },

    // the live sky at dusk, the forecast over it, then night
    async weather(dir) {
        const button = `document.querySelector('button[aria-label*="°"]')`;
        await r.setup({ ...base, background: "weather", weather: true, clock: false, effects: "beauty" });
        await r.ev(`location.hash = "sky-fair-19"; location.reload()`);
        for (let i = 0; i < 20 && !(await r.ev(`!!${button}`)); i++) await sleep(500);
        await sleep(2500);
        await r.cursor();
        r.start(dir);
        await sleep(700);
        await r.clickEl(button, 600);
        await sleep(2600);
        await r.key("Escape", 27);
        await sleep(500);
        await r.ev(`location.hash = "sky-clear-23"`);
        await sleep(2200);
    },

    // bangs: autocomplete, then the search itself
    async bangs(dir) {
        await r.setup({ ...base, background: "shimmer", theme: "gruvbox-dark" });
        r.start(dir);
        await sleep(300);
        await r.clickEl(search, 450);
        await r.type("!y", 120, 150);
        await sleep(700);
        await r.key("ArrowDown", 40);
        await sleep(350);
        await r.key("Tab", 9);
        await sleep(300);
        await r.type("lofi");
        await sleep(1100);
        await r.clearSearch();
        await sleep(300);
        await r.type("12 km in mi");
        await sleep(1300);
        await r.clearSearch();
        await sleep(400);
    },

    // icons: tiles, then one color after another
    async icons(dir) {
        await r.setup({ ...base, background: "stars", theme: "black", align: "left" });
        await openSettings("shortcuts");
        r.start(dir);
        await sleep(300);
        await r.clickEl(sw("Icons on tiles"), 380);
        await sleep(800);
        for (const color of ["Red", "Amber", "Green", "Purple"]) {
            await r.clickEl(labelled(color), 260);
            await sleep(550);
        }
        await r.clickEl(`document.querySelector('.swatches button')`, 350);
        await sleep(600);
        await r.clickEl(sw("Icons on tiles"), 380);
        await sleep(800);
    },

    // the page slides to the corners and back
    async layout(dir) {
        await r.setup({ ...base, background: "shimmer", theme: "catppuccin-latte" });
        await openSettings("layout");
        r.start(dir);
        await sleep(300);
        for (const spot of ["Top, Left", "Bottom, Left", "Center, Left", "Bottom, Center", "Center"]) {
            await r.clickEl(`[...document.querySelectorAll('.pad button')].find((b) => b.ariaLabel.toLowerCase() === ${JSON.stringify(spot.toLowerCase())})`, 320);
            await sleep(950);
        }
    },

    // focus mode strips the page to the search bar
    async focus(dir) {
        await r.setup({ ...base, background: "stars", theme: "rose-pine" });
        r.start(dir);
        await sleep(400);
        await r.clickEl(`document.querySelector('[aria-label^="Focus mode"]')`, 550);
        await sleep(1100);
        await r.clickEl(search, 450);
        await r.type("helium browser");
        await sleep(800);
        await r.clearSearch();
        await r.clickEl(labelled("Show everything"), 550);
        await sleep(1200);
    },

    // your own pictures fade into each other and the page takes the picture's colors
    async pictures(dir) {
        await r.setup({ ...base, background: "image", wallpaperEvery: "never", align: "left" }, { pictures: 3 });
        await openSettings();
        await r.clickEl(page("pictures"), 200);
        await sleep(700);
        const pick = (i) => `document.querySelectorAll('.thumb .pick')[${i}]`;
        r.start(dir);
        await sleep(300);
        await r.clickEl(sw("Colors from picture"), 400);
        await sleep(900);
        for (const i of [1, 2, 0]) {
            await r.clickEl(pick(i), 400);
            await sleep(1500);
        }
    },

    // one page, a few of the palettes
    async themes(dir) {
        await r.setup({ ...base, background: "shimmer", align: "left" });
        await openSettings();
        r.start(dir);
        await sleep(300);
        for (const theme of ["Rosé Pine", "Catppuccin Latte", "Gruvbox Dark", "Solarized Dark", "White", "Black", "Default"]) {
            await r.clickEl(labelled(theme), 300);
            await sleep(800);
        }
    },
};

await r.spring();
await size(820);
// warm-up (not recorded): icons and the bang catalog get fetched and cached
await r.setup(base, { wait: 6000 });
await r.ev(`fetch('bangs.bin').then((res) => res.arrayBuffer())`);

for (const [name, run] of Object.entries(clips)) {
    if (only.length && !only.includes(name)) continue;
    await size(820);
    await run(`${OUT}/${name}`);
    console.log(name, r.stop(), "frames");
}
process.exit(0);

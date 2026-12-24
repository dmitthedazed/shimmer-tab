// Runs before the page's own code: with a picture wallpaper the very first frame already shows
// that picture's small preview, under its veil, instead of a plain page color. A file of its own
// because an extension page can't have inline scripts. ImageBg.svelte takes over and removes the
// style; which picture is on and how strong its veil is must match wallpaper.svelte.ts.
(() => {
    try {
        const raw = localStorage.getItem("settings-mirror");
        if (!raw || !raw.includes('"image"')) return;
        const settings = JSON.parse(raw);
        if (settings.background !== "image") return;
        const { cur, next, due, thumbs, looks, frames } = JSON.parse(localStorage.getItem("wallpaper-set"));
        const id = next && Date.now() >= due ? next : cur;
        if (!/^data:image\/[a-z]+;base64,[\w+/=]+$/.test(thumbs[id])) return;
        const look = looks[id];
        const scrim = look?.scrim[Math.max(0, [0, 8, 20, 40].indexOf(settings.imageBlur))] ?? 0.65;
        const alpha = settings.wallpaperDim === false ? 0 : scrim * (settings.effects === "beauty" ? 0.5 : 1);
        const veil = `rgb(${look?.light ? "255 255 255" : "0 0 0"} / ${alpha})`;
        // the picture's own place in the window (src/framing.ts), over its copy that fills it
        const f = frames?.[id];
        let own = "";
        if (f && [f.x, f.y, f.zoom, f.r].every(Number.isFinite)) {
            const part = Math.min(1, f.zoom);
            const w = `(min(100vw, 100vh * ${f.r}) * ${1 - part} + max(100vw, 100vh * ${f.r}) * ${part}) * ${Math.max(1, f.zoom)}`;
            const at = `calc((100vw - ${w}) * ${f.x}) calc((100vh - ${w} / ${f.r}) * ${f.y})`;
            own = `url("${thumbs[id]}") ${at} / calc(${w}) calc(${w} / ${f.r}) no-repeat, `;
        }
        const style = document.createElement("style");
        style.id = "boot";
        style.dataset.id = id;
        style.textContent = `html body { background: linear-gradient(${veil}, ${veil}), ${own}url("${thumbs[id]}") center / cover no-repeat !important; }`;
        document.head.append(style);
    } catch {}
})();

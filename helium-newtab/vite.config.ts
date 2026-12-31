import { fileURLToPath } from "node:url";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig, type Plugin } from "vite";

// Strips comments, blank lines, and redundant whitespace from @takustaqu/atmosphere's inline
// GLSL fragment shader (~275 KB raw / ~92 KB gzip) while keeping # directives on their own lines.
function stripAtmosphereGlsl(): Plugin {
    const minifyBlock = (block: string) =>
        block
            .split(/(\$\{[^}]+\})/g)
            .map((part, i) =>
                i % 2
                    ? part
                    : part
                          .replace(/\s*([(),;{}\[\]=+\-*\/<>?:&|!])\s*/g, "$1")
                          .replace(/\b(\d+)\.0+\b(?!\d)/g, "$1.")
                          .replace(/(^|[^\d.])0\.(\d+)/g, "$1.$2")
                          .replace(/\s+/g, " ")
                          .trim(),
            )
            .join("");

    return {
        name: "strip-atmosphere-glsl",
        enforce: "pre",
        transform(code, id) {
            if (!id.includes("@takustaqu/atmosphere/dist/index.js")) return;
            const start = code.indexOf("var FRAG = `");
            if (start < 0) return;
            const bodyStart = start + "var FRAG = `".length;
            const end = code.indexOf("`;\n", bodyStart);
            if (end < 0) return;
            const lines = code
                .slice(bodyStart, end)
                .replace(/\/\*[\s\S]*?\*\//g, "")
                .replace(/\/\/[^\n]*/g, "")
                .split("\n");
            const out: string[] = [];
            let buf: string[] = [];
            const flush = () => {
                if (!buf.length) return;
                const m = minifyBlock(buf.join(" "));
                if (m) out.push(m);
                buf = [];
            };
            for (const raw of lines) {
                const line = raw.trim();
                if (!line) continue;
                if (line.startsWith("#")) {
                    flush();
                    out.push(line);
                } else {
                    buf.push(line);
                }
            }
            flush();
            return { code: code.slice(0, bodyStart) + out.join("\n") + code.slice(end), map: null };
        },
    };
}

const mcuDir = fileURLToPath(new URL("./node_modules/@material/material-color-utilities", import.meta.url));

export default defineConfig({
    base: "./",
    plugins: [stripAtmosphereGlsl(), svelte()],
    resolve: {
        alias: {
            "@mcu/hct": `${mcuDir}/hct/hct.js`,
            "@mcu/str": `${mcuDir}/utils/string_utils.js`,
        },
    },
    build: {
        outDir: "dist",
        emptyOutDir: true,
        // extension pages: no inline scripts, no remote assets
        modulePreload: false,
        assetsInlineLimit: 0,
        // only ever runs in a current Chromium
        target: "chrome120",
    },
});

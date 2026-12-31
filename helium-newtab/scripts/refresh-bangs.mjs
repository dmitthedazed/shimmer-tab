// Downloads Helium's bang catalog and writes the deflate-compressed TSV the page loads lazily.
// Same idea as exsesx/helium-new-tab's scripts/refresh-bangs.js, without Bun.
import { writeFile } from "node:fs/promises";
import { deflateRawSync } from "node:zlib";

const CATALOG_URL = "https://services.helium.imput.net/bangs.json";

const response = await fetch(CATALOG_URL, { signal: AbortSignal.timeout(30_000) });
if (!response.ok) throw new Error(`Bang catalog download failed: HTTP ${response.status}`);

// JSON with // comments and trailing commas
const source = await response.text();
const entries = JSON.parse(
    source.replace(/^\s*\/\/.*$/gm, "").replace(/,(\s*[\]}])/g, "$1"),
);
if (!Array.isArray(entries) || !entries.length) throw new Error("Expected a nonempty bang catalog");

// TSV format: service \t space-separated triggers \t url (https:// stripped, {searchTerms} → {s}) [\t flags]
const tsv = entries
    .map(({ s, ts, u, f }) => {
        const url = u.replace(/^https:\/\//, "").replaceAll("{searchTerms}", "{s}");
        return f === undefined ? `${s}\t${ts.join(" ")}\t${url}` : `${s}\t${ts.join(" ")}\t${url}\t${f}`;
    })
    .join("\n");
const out = new URL("../public/bangs.bin", import.meta.url);
await writeFile(out, deflateRawSync(tsv, { level: 9 }));
const generatedAt = /^\/\/ Generated at (\S+)$/m.exec(source)?.[1] ?? "unknown";
console.log(`Wrote ${entries.length} bangs (generated ${generatedAt})`);

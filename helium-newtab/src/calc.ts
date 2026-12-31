import { locale } from "./i18n";
// Inline answers for the search bar: math ("2+2*3", "15% of 2400", "sqrt(16)"),
// unit conversions ("10 km in mi", "2,5 гб в мб") and time zones ("18:00 MSK in CET").
// A small recursive-descent parser, no eval.

type Table = { units: Record<string, number>; aliases: Record<string, string>; label?: Record<string, string> };

const tables: Table[] = [
    // length in meters
    {
        units: { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344 },
        aliases: {
            мм: "mm", см: "cm", м: "m", км: "km",
            дюйм: "in", дюйма: "in", дюймов: "in",
            фут: "ft", фута: "ft", футов: "ft",
            ярд: "yd", ярда: "yd", ярдов: "yd",
            ми: "mi", миля: "mi", мили: "mi", миль: "mi",
        },
    },
    // mass in grams
    {
        units: { mg: 0.001, g: 1, kg: 1000, t: 1e6, oz: 28.349523125, lb: 453.59237 },
        aliases: {
            мг: "mg", г: "g", кг: "kg", т: "t",
            унц: "oz", фунт: "lb", фунта: "lb", фунтов: "lb", lbs: "lb",
        },
    },
    // data in bytes (SI + IEC)
    {
        units: {
            b: 1, kb: 1e3, mb: 1e6, gb: 1e9, tb: 1e12,
            kib: 1024, mib: 1024 ** 2, gib: 1024 ** 3, tib: 1024 ** 4,
        },
        aliases: { б: "b", кб: "kb", мб: "mb", гб: "gb", тб: "tb", киб: "kib", миб: "mib", гиб: "gib", тиб: "tib" },
        label: { b: "B", kb: "KB", mb: "MB", gb: "GB", tb: "TB", kib: "KiB", mib: "MiB", gib: "GiB", tib: "TiB" },
    },
    // time in seconds
    {
        units: { ms: 0.001, s: 1, min: 60, h: 3600, d: 86400, w: 604800 },
        aliases: {
            мс: "ms", с: "s", сек: "s", sec: "s",
            мин: "min", ч: "h", час: "h", часа: "h", часов: "h", hr: "h", hrs: "h",
            д: "d", дн: "d", день: "d", дня: "d", дней: "d", day: "d", days: "d",
            нед: "w", wk: "w", week: "w",
        },
    },
    // volume in liters
    {
        units: { ml: 0.001, cl: 0.01, l: 1, gal: 3.785411784, pt: 0.473176473, cup: 0.2365882365 },
        aliases: { мл: "ml", сл: "cl", л: "l", гал: "gal", пт: "pt", cups: "cup" },
        label: { l: "L" },
    },
];

// temperature is not linear, so it is handled apart
const temp: Record<string, [(v: number) => number, (v: number) => number]> = {
    c: [(v) => v, (v) => v],
    f: [(v) => ((v - 32) * 5) / 9, (v) => (v * 9) / 5 + 32],
    k: [(v) => v - 273.15, (v) => v + 273.15],
};
const tempAliases: Record<string, string> = { "°c": "c", ц: "c", "°ц": "c", "°f": "f", ф: "f", "°ф": "f", "°k": "k", к: "k", "°к": "k" };

// fixed offsets in minutes for common abbreviations; local and IANA zones use Intl
const TZ_OFFSETS: Record<string, number> = {
    utc: 0, gmt: 0, wet: 0, west: 60, bst: 60,
    cet: 60, cest: 120, eet: 120, eest: 180,
    msk: 180, мск: 180, trt: 180, ist: 330, sgt: 480, jst: 540, kst: 540,
    aest: 600, aedt: 660, nzst: 720, nzdt: 780,
    hst: -600, akst: -540, pst: -480, pdt: -420, mst: -420, mdt: -360,
    cst: -360, cdt: -300, est: -300, edt: -240, brt: -180,
};
const LOCAL_TZ = new Set(["local", "локальное", "местное"]);

const constants: Record<string, number> = { pi: Math.PI };
const functions: Record<string, (x: number) => number> = { sqrt: Math.sqrt };

export type Answer = { text: string; value: string };

const pad2 = (n: number) => String(n).padStart(2, "0");

// 7 significant digits read at a glance and hide float noise like 0.30000000000000004;
// `value` is the plain number for the clipboard, `text` the grouped one with its unit
function format(n: number, unit = ""): Answer | null {
    if (!Number.isFinite(n)) return null;
    const value = String(Number(n.toPrecision(7)));
    const text = n.toLocaleString(locale, { maximumSignificantDigits: 7 });
    return { text: unit ? `${text} ${unit}` : text, value };
}

type Zone = { kind: "offset"; minutes: number; label: string } | { kind: "iana"; zone: string; label: string };

function parseZone(raw: string): Zone | null {
    const k = raw.toLowerCase();
    if (LOCAL_TZ.has(k)) {
        const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        return { kind: "iana", zone, label: "local" };
    }
    if (Object.hasOwn(TZ_OFFSETS, k)) return { kind: "offset", minutes: TZ_OFFSETS[k], label: raw.toUpperCase() };
    const off = k.match(/^(?:utc|gmt)?([+-])(\d{1,2})(?::?(\d{2}))?$/);
    if (off && (k.startsWith("utc") || k.startsWith("gmt") || k.includes(":"))) {
        const mins = Number(off[2]) * 60 + Number(off[3] ?? 0);
        if (mins <= 14 * 60) {
            return { kind: "offset", minutes: off[1] === "-" ? -mins : mins, label: `UTC${off[1]}${off[2]}${off[3] ? `:${off[3]}` : ""}` };
        }
    }
    if (raw.includes("/")) {
        try {
            new Intl.DateTimeFormat(undefined, { timeZone: raw });
            return { kind: "iana", zone: raw, label: raw.split("/").pop()!.replace(/_/g, " ") };
        } catch {}
    }
    return null;
}

/** Parts of `ms` as wall-clock numbers in `zone`. */
function partsIn(ms: number, zone: Zone) {
    if (zone.kind === "offset") {
        const d = new Date(ms + zone.minutes * 60000);
        return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), m: d.getUTCMinutes() };
    }
    const fmt = new Intl.DateTimeFormat("en-GB", {
        timeZone: zone.zone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    });
    const map: Record<string, number> = {};
    for (const p of fmt.formatToParts(ms)) if (p.type !== "literal") map[p.type] = Number(p.value);
    return { y: map.year, mo: map.month, d: map.day, h: map.hour === 24 ? 0 : map.hour, m: map.minute };
}

/** Converts wall-clock HH:MM today in `from` to `to`. */
function convertTime(query: string): Answer | null {
    const m = query.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s+([a-zа-яё0-9/_+:-]{2,32})\s+(?:in|to|в)\s+([a-zа-яё0-9/_+:-]{2,32})$/i);
    if (!m) return null;
    let h = Number(m[1]);
    const min = Number(m[2] ?? 0);
    const ap = m[3]?.toLowerCase();
    if (min > 59) return null;
    if (ap) {
        if (h < 1 || h > 12) return null;
        h = (h % 12) + (ap === "pm" ? 12 : 0);
    } else if (h > 23) {
        return null;
    }
    const from = parseZone(m[4]);
    const to = parseZone(m[5]);
    if (!from || !to) return null;

    const base = partsIn(Date.now(), from);
    const srcDay = Date.UTC(base.y, base.mo - 1, base.d);
    const targetWall = srcDay + (h * 60 + min) * 60000;
    let utc = targetWall;
    if (from.kind === "offset") {
        utc = targetWall - from.minutes * 60000;
    } else {
        // two-pass wall-clock -> UTC resolution (handles DST accurately)
        for (let i = 0; i < 2; i++) {
            const p = partsIn(utc, from);
            utc += targetWall - (Date.UTC(p.y, p.mo - 1, p.d) + (p.h * 60 + p.m) * 60000);
        }
    }
    const out = partsIn(utc, to);
    const dstDay = Date.UTC(out.y, out.mo - 1, out.d);
    const dayDiff = Math.round((dstDay - srcDay) / 864e5);
    const value = `${pad2(out.h)}:${pad2(out.m)}`;
    const suffix = dayDiff > 0 ? ` (+${dayDiff}d)` : dayDiff < 0 ? ` (${dayDiff}d)` : "";
    return { text: `${value} ${to.label}${suffix}`, value };
}

function convert(query: string): Answer | null {
    const m = query.match(/^(-?\d*\.?\d+)\s*([a-zа-яё°]+)\s+(?:in|to|в)\s+([a-zа-яё°]+)$/i);
    if (!m) return null;
    const value = Number(m[1]);
    const rawFrom = m[2].toLowerCase();
    const rawTo = m[3].toLowerCase();
    const tf = tempAliases[rawFrom] ?? rawFrom;
    const tt = tempAliases[rawTo] ?? rawTo;
    if (Object.hasOwn(temp, tf) && Object.hasOwn(temp, tt)) return format(temp[tt][1](temp[tf][0](value)), tt === "k" ? "K" : `°${tt.toUpperCase()}`);
    for (const table of tables) {
        const from = table.aliases[rawFrom] ?? rawFrom;
        const to = table.aliases[rawTo] ?? rawTo;
        if (Object.hasOwn(table.units, from) && Object.hasOwn(table.units, to)) {
            return format((value * table.units[from]) / table.units[to], table.label?.[to] ?? to);
        }
    }
    return null;
}

type Token = { type: "num" | "op" | "fn"; text: string; value?: number };

function tokenize(input: string): Token[] | null {
    const tokens: Token[] = [];
    let i = 0;
    while (i < input.length) {
        const ch = input[i];
        if (/\s/.test(ch)) {
            i++;
        } else if (/[\d.]/.test(ch)) {
            const num = input.slice(i).match(/^\d*\.?\d+/)?.[0];
            if (!num) return null;
            tokens.push({ type: "num", text: num, value: Number(num) });
            i += num.length;
        } else if (/[a-zа-яё]/i.test(ch)) {
            const word = input.slice(i).match(/^[a-zа-яё]+/i)![0].toLowerCase();
            i += word.length;
            if (word === "of" || word === "от") {
                // "15% of 2400" reads as a multiplication, so "of" is just an operator
                tokens.push({ type: "op", text: "*" });
            } else if (Object.hasOwn(constants, word)) {
                tokens.push({ type: "num", text: word, value: constants[word] });
            } else if (Object.hasOwn(functions, word)) {
                tokens.push({ type: "fn", text: word });
            } else {
                return null;
            }
        } else if ("+-*/^%()".includes(ch)) {
            tokens.push({ type: "op", text: ch });
            i++;
        } else {
            return null;
        }
    }
    return tokens;
}

function calculate(query: string): Answer | null {
    const tokens = tokenize(query);
    if (!tokens?.length) return null;
    // binary operators, powers, percents and functions seen; a lone number is not a calculation
    let pos = 0, ops = 0, percentEnd = -1;
    const peek = (text: string) => (tokens[pos]?.type === "op" && tokens[pos].text === text ? tokens[pos] : undefined);
    const eat = (text: string) => {
        if (!peek(text)) throw new Error(`expected ${text}`);
        pos++;
    };
    const group = (): number => {
        eat("(");
        const v = expr();
        eat(")");
        return v;
    };
    const expr = (): number => {
        let v = term();
        while (peek("+") || peek("-")) {
            const op = tokens[pos++].text;
            ops++;
            const r = term();
            // "100 - 15%" means 15% of 100, like on a calculator
            const share = percentEnd === pos ? v * r : r;
            v = op === "+" ? v + share : v - share;
        }
        return v;
    };
    const term = (): number => {
        let v = unary();
        while (peek("*") || peek("/")) {
            const op = tokens[pos++].text;
            ops++;
            const r = unary();
            v = op === "*" ? v * r : v / r;
        }
        return v;
    };
    const unary = (): number => {
        if (peek("-") || peek("+")) {
            const op = tokens[pos++].text;
            const v = unary();
            return op === "-" ? -v : v;
        }
        return power();
    };
    const power = (): number => {
        const base = postfix();
        if (!peek("^")) return base;
        pos++;
        ops++;
        return base ** unary();
    };
    const postfix = (): number => {
        let v = primary();
        while (peek("%")) {
            pos++;
            ops++;
            v /= 100;
            percentEnd = pos;
        }
        return v;
    };
    const primary = (): number => {
        const t = tokens[pos];
        if (!t) throw new Error("unexpected end");
        if (t.text === "(") return group();
        pos++;
        if (t.type === "num") return t.value!;
        if (t.type === "fn") {
            ops++;
            return functions[t.text](group());
        }
        throw new Error("unexpected token");
    };
    try {
        const value = expr();
        if (pos !== tokens.length) return null;
        return ops ? format(value) : null;
    } catch {
        return null;
    }
}

/** The answer to a calculation, unit conversion or time zone query, or null if not one. */
export function answer(query: string): Answer | null {
    let q = query.trim();
    // "1,000" is a thousand where the decimal mark is a point, and one where it is a comma
    if ((1.5).toLocaleString(locale).includes(".")) q = q.replace(/(?<![\d.,])\d{1,3}(?:,\d{3})+(?![\d,])/g, (n) => n.replaceAll(",", ""));
    q = q.replace(/(\d),(\d)/g, "$1.$2");
    if (!q) return null;
    return convertTime(q) ?? convert(q) ?? calculate(q);
}

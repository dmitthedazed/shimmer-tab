import { readLs, writeLs } from "./db";
import { locale, t } from "./i18n";
// Current weather from Open-Meteo (no key) for a manually set city.
export type Weather = {
    temp: number;
    code: number;
    day: boolean;
    /** local hour at the place, 0..24 */
    hour?: number;
    place: string;
    country?: string;
    feels?: number;
    humidity?: number;
    wind?: number;
    high?: number;
    low?: number;
    rain?: number;
    unit: "C" | "F";
    /** the next hours, three apart; `at` is the place's own clock */
    hours?: { at: string; temp: number; code: number; day: boolean }[];
    /** today and the days after it */
    days?: { date: string; high: number; low: number; code: number }[];
};

const CACHE = "weather3";
const MAX_AGE = 15 * 60 * 1000;
// after a try that fails, leave Open-Meteo alone for a bit (reloads, flaky networks)
const ATTEMPT = "weather-try";
const BACKOFF = 60 * 1000;

/** why the last fetch for a city came back empty; shown under the city in the settings */
export type WeatherProblem = "city" | "offline" | null;
let problem: WeatherProblem = null;
export const weatherProblem = () => problem;

const cacheKey = (city: string, fahrenheit: boolean) => `${city.trim().toLowerCase()}|${fahrenheit}${locale ? `|${locale}` : ""}`; // the place's name comes in the language

function failed(key: string, why: Exclude<WeatherProblem, null>) {
    problem = why;
    writeLs(ATTEMPT, JSON.stringify({ key, at: Date.now(), problem: why }));
}

type Place = { lat: number; lon: number; name: string; country?: string };

async function geocode(city: string): Promise<Place | null> {
    const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
    url.searchParams.set("name", city);
    url.searchParams.set("count", "1");
    url.searchParams.set("language", (locale ?? navigator.language).split("-")[0] || "en");
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`geocode ${res.status}`);
    const hit = (await res.json()).results?.[0];
    return hit ? { lat: hit.latitude, lon: hit.longitude, name: hit.name, country: hit.country } : null;
}


// Open-Meteo's `current.time` is the place's own clock ("2026-10-26T08:15")
const hourOf = (time: unknown) => {
    const m = typeof time === "string" ? /T(\d\d):(\d\d)/.exec(time) : null;
    return m ? Number(m[1]) + Number(m[2]) / 60 : undefined;
};

type Series = Record<string, unknown[] | undefined> | undefined;

function hoursFrom(hourly: Series, now: unknown): Weather["hours"] {
    const times = (hourly?.time ?? []) as string[];
    // "2026-10-26T08" matches this hour's row
    const from = typeof now === "string" ? times.findIndex((at) => at.startsWith(now.slice(0, 13))) : -1;
    if (from < 0) return undefined;
    return [1, 2, 3, 4, 5].flatMap((n) => {
        const i = from + n * 3;
        const temp = hourly!.temperature_2m?.[i];
        return typeof temp === "number"
            ? [{ at: times[i], temp: Math.round(temp), code: Number(hourly!.weather_code?.[i] ?? 0), day: hourly!.is_day?.[i] === 1 }]
            : [];
    });
}

function daysFrom(daily: Series): Weather["days"] {
    return ((daily?.time ?? []) as string[]).flatMap((date, i) => {
        const [high, low] = [daily!.temperature_2m_max?.[i], daily!.temperature_2m_min?.[i]];
        return typeof high === "number" && typeof low === "number"
            ? [{ date, high: Math.round(high), low: Math.round(low), code: Number(daily!.weather_code?.[i] ?? 0) }]
            : [];
    });
}

let cachedRaw: string | null | undefined = undefined;
let cachedObj: { key?: string; at?: number; weather?: Weather } | null = null;

function readCache() {
    const raw = readLs(CACHE);
    if (raw === cachedRaw) return cachedObj;
    try {
        cachedRaw = raw;
        cachedObj = JSON.parse(raw ?? "null");
        return cachedObj;
    } catch {
        return null;
    }
}

/** Last fetched weather for these settings, even if stale; for the first frame. */
export function peekWeather(city: string, fahrenheit: boolean): Weather | null {
    const cached = readCache();
    return cached?.key === cacheKey(city, fahrenheit) ? (cached.weather ?? null) : null;
}

export async function getWeather(city: string, fahrenheit: boolean): Promise<Weather | null> {
    const key = cacheKey(city, fahrenheit);
    const cached = readCache();
    if (cached?.key === key && typeof cached.at === "number" && Date.now() >= cached.at && Date.now() - cached.at < MAX_AGE) {
        problem = null;
        return cached.weather ?? null;
    }

    problem = null;
    if (!city.trim()) return null;
    const stale = cached?.key === key ? (cached.weather ?? null) : null;
    try {
        // per city, so typing a new one is never held back
        const last = JSON.parse(readLs(ATTEMPT) ?? "null");
        if (last?.key === key && last.at <= Date.now() && Date.now() - last.at < BACKOFF) return (problem = last.problem ?? null), stale;
        writeLs(ATTEMPT, JSON.stringify({ key, at: Date.now() }));
    } catch {}

    try {
        const place = await geocode(city.trim());
        if (!place) return failed(key, "city"), null;
        const url = new URL("https://api.open-meteo.com/v1/forecast");
        url.searchParams.set("latitude", String(place.lat));
        url.searchParams.set("longitude", String(place.lon));
        url.searchParams.set(
            "current",
            "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day",
        );
        url.searchParams.set(
            "daily",
            "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
        );
        url.searchParams.set("hourly", "temperature_2m,weather_code,is_day");
        url.searchParams.set("forecast_days", "5");
        url.searchParams.set("timezone", "auto");
        if (fahrenheit) {
            url.searchParams.set("temperature_unit", "fahrenheit");
            url.searchParams.set("wind_speed_unit", "mph");
        }
        const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error(`forecast ${res.status}`);
        const data = await res.json();
        const { current, daily } = data;
        const round = (n: unknown) => (typeof n === "number" ? Math.round(n) : undefined);
        const weather: Weather = {
            temp: Math.round(current.temperature_2m),
            code: current.weather_code,
            day: current.is_day === 1,
            hour: hourOf(current.time),
            place: place.name,
            country: place.country,
            feels: round(current.apparent_temperature),
            humidity: round(current.relative_humidity_2m),
            wind: round(current.wind_speed_10m),
            high: round(daily?.temperature_2m_max?.[0]),
            low: round(daily?.temperature_2m_min?.[0]),
            rain: round(daily?.precipitation_probability_max?.[0]),
            unit: fahrenheit ? "F" : "C",
            hours: hoursFrom(data.hourly, current.time),
            days: daysFrom(daily),
        };
        const payload = { key, at: Date.now(), weather };
        const json = JSON.stringify(payload);
        writeLs(CACHE, json);
        cachedRaw = json;
        cachedObj = payload;
        writeLs(ATTEMPT, null);
        return weather;
    } catch {
        failed(key, "offline");
        return stale;
    }
}

/** WMO weather code → icon kind and label */
export function describe(code: number): { kind: string; label: string } {
    if (code === 0) return { kind: "clear", label: t("weather_clear") };
    if (code <= 2) return { kind: "partly", label: t("weather_partly_cloudy") };
    if (code === 3) return { kind: "cloud", label: t("weather_overcast") };
    if (code <= 48) return { kind: "fog", label: t("weather_fog") };
    if (code <= 57) return { kind: "rain", label: t("weather_drizzle") };
    if (code <= 67) return { kind: "rain", label: t("weather_rain") };
    if (code <= 77) return { kind: "snow", label: t("weather_snow") };
    if (code <= 82) return { kind: "rain", label: t("weather_showers") };
    if (code <= 86) return { kind: "snow", label: t("weather_snow_showers") };
    return { kind: "storm", label: t("weather_thunderstorm") };
}

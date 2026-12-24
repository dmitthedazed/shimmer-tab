export type Sky = "clear" | "fair" | "summer" | "overcast" | "fog" | "rain" | "thunderstorm" | "snow";

/** WMO weather code → the closest sky preset */
export function skyFor(code: number): Sky {
    if (code === 0) return "clear";
    if (code === 1) return "fair";
    if (code === 2) return "summer";
    if (code === 3) return "overcast";
    if (code <= 48) return "fog";
    if (code <= 67) return "rain";
    if (code <= 77) return "snow";
    if (code <= 82) return "rain";
    if (code <= 86) return "snow";
    return "thunderstorm";
}

// The days around New Year, when it snows on the page (Snow.svelte):
// 20 December to 8 January, by the local clock.
export function isNewYearSeason(date: Date): boolean {
    const m = date.getMonth(), d = date.getDate();
    return (m === 11 && d >= 20) || (m === 0 && d <= 8);
}

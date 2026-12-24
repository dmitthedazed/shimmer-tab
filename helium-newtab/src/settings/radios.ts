/**
 * Arrow keys for a grid of choices (a radiogroup with `cols` in a row): one tab stop, the
 * arrows move the focus. `pick` also chooses what they land on, like native radios; without it
 * Space or Enter does, for choices that cost something (a wallpaper, a file picker).
 */
export const arrows =
    (cols: number, pick = false) =>
    (e: KeyboardEvent & { currentTarget: HTMLElement }) => {
        const all = [...e.currentTarget.querySelectorAll<HTMLElement>("button, input")];
        const at = all.indexOf(e.target as HTMLElement);
        const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
        const to = e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : step ? at + step : -1;
        if (at < 0 || (!step && to < 0)) return;
        e.preventDefault();
        all[to]?.focus();
        if (pick) all[to]?.click();
    };

/**
 * Arrow keys for a grid or list of choices: one tab stop, the arrows move the focus.
 * `pick` also chooses what they land on, like native radios; `wrap` cycles past the ends.
 */
export const arrows =
    (cols: number, pick = false, wrap = false) =>
    (e: KeyboardEvent & { currentTarget: HTMLElement }) => {
        const all = [...e.currentTarget.querySelectorAll<HTMLElement>("button, input")];
        const at = all.indexOf(e.target as HTMLElement);
        const h = e.currentTarget.matches(":dir(rtl)") ? -1 : 1;
        const step = { ArrowRight: h, ArrowLeft: -h, ArrowDown: cols, ArrowUp: -cols }[e.key];
        let to = e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : step ? at + step : -1;
        if (at < 0 || (!step && to < 0) || !all.length) return;
        if (wrap && step) to = (to + all.length) % all.length;
        e.preventDefault();
        all[to]?.focus();
        if (pick) all[to]?.click();
    };

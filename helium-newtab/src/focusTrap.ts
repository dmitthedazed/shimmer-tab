// Shared modal focus management: keeps Tab cycling inside the topmost dialog and
// restores focus to the trigger element once the dialog unmounts.
const FOCUSABLE =
    'a[href], button:not([disabled]):not([tabindex="-1"]), input:not([disabled]):not([type="hidden"]):not([tabindex="-1"]), textarea:not([disabled]):not([tabindex="-1"]), select:not([disabled]):not([tabindex="-1"]), [tabindex]:not([tabindex="-1"])';

export function trapFocus(node: HTMLElement) {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const getItems = () =>
        [...node.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => {
            if (el.closest("[inert]")) return false;
            const style = getComputedStyle(el);
            return style.display !== "none" && style.visibility !== "hidden" && el.getClientRects().length > 0;
        });

    const onKeyDown = (e: KeyboardEvent) => {
        if (e.key !== "Tab") return;
        const items = getItems();
        if (!items.length) {
            e.preventDefault();
            node.focus();
            return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (!node.contains(active)) {
            e.preventDefault();
            (e.shiftKey ? last : first).focus();
        } else if (e.shiftKey && (active === first || active === node)) {
            e.preventDefault();
            last.focus();
        } else if (!e.shiftKey && active === last) {
            e.preventDefault();
            first.focus();
        }
    };

    node.addEventListener("keydown", onKeyDown);
    return () => {
        node.removeEventListener("keydown", onKeyDown);
        if (opener?.isConnected && !opener.closest("[inert]")) {
            queueMicrotask(() => opener.focus({ preventScroll: true }));
        }
    };
}

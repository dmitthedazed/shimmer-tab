<script lang="ts">
    // Prism's Toggle without its card, for rows that hold more than the switch.
    type Props = { checked: boolean; label: string; onchange?: (on: boolean) => void };
    let { checked = $bindable(), label, onchange }: Props = $props();
</script>

<button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onclick={() => {
        checked = !checked;
        onchange?.(checked);
    }}
>
    <span class={["track", checked && "on"]}><span class="runner"></span></span>
</button>

<style>
    button {
        flex: none;
        min-height: 0;
        padding: 0;
        border-radius: 50px;
        background: none !important;
        cursor: pointer;
    }

    button:active {
        transform: none;
    }

    .track {
        display: block;
        width: 48px;
        height: 28px;
        border-radius: 50px;
        background-color: var(--helium-elevated-30);
        box-shadow: inset 0 1px 2px rgb(0 0 0 / 0.14);
        transition: background-color calc(0.22s * var(--motion, 1)) var(--ease-out);
    }

    button:hover .track:not(.on) {
        background-color: var(--helium-elevated-40);
    }

    .runner {
        display: block;
        width: 22px;
        height: 22px;
        margin: 3px;
        border-radius: 50px;
        background-color: var(--toggle-thumb-off);
        box-shadow: var(--shadow-control);
        translate: 0;
        transition:
            translate calc(0.22s * var(--motion, 1)) var(--ease-out),
            width calc(0.16s * var(--motion, 1)) var(--ease-out),
            background-color calc(0.2s * var(--motion, 1)) var(--ease-out);
    }

    button:active .runner {
        width: 26px;
    }

    .on {
        background-color: var(--helium-blue);
    }

    .on .runner {
        background-color: var(--white);
        translate: 20px 0;
    }

    button:active .on .runner {
        translate: 16px 0;
    }

    :global(:dir(rtl)) .on .runner {
        translate: -20px 0;
    }

    :global(:dir(rtl)) button:active .on .runner {
        translate: -16px 0;
    }

    @media (prefers-reduced-motion: reduce) {
        .track,
        .runner {
            transition: none;
        }
    }
</style>

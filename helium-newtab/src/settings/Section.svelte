<script lang="ts">
    import type { Snippet } from "svelte";

    /** `value` is what's chosen in it, at the other end of the heading */
    let { title, value, children }: { title: string; value?: string; children: Snippet } = $props();
</script>

<section>
    <div class="head">
        <h5>{title}</h5>
        {#if value}<span aria-hidden="true">{value}</span>{/if}
    </div>
    {@render children()}
</section>

<style>
    section {
        display: flex;
        flex-direction: column;
        gap: var(--gap-2);
    }

    .head {
        display: flex;
        justify-content: space-between;
        gap: var(--gap-3);
        padding: 0 var(--gap-1);
        color: var(--tertiary);
        font-size: 13px;
        font-weight: 500;
        line-height: 16px;
    }

    h5 {
        font: inherit;
    }

    span {
        color: var(--secondary);
    }
</style>

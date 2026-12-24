<script lang="ts">
    import { Button, Dropdown } from "@imput/helium-prism";
    import { t } from "../i18n";
    import { grow, pop } from "../motion";
    import { offerUndo } from "../undo.svelte";
    import type { Settings } from "../storage.svelte";
    import Row from "../Row.svelte";
    import Segmented from "../Segmented.svelte";
    import { BROWSER_LIST, getBrowserMeta, resolveBrowserId, type BrowserLogoSetting } from "./brands";
    import {
        brandState,
        removeCustomImage,
        setCustomImage,
        type BrandImageKind,
    } from "./customBrand.svelte";

    let { settings = $bindable(), emphasize }: { settings: Settings; emphasize: () => void } = $props();

    const ACCEPT = "image/png,image/jpeg,image/webp,image/svg+xml,image/x-icon,image/vnd.microsoft.icon,image/gif,.ico";

    let inputs = $state<Record<BrandImageKind, HTMLInputElement | undefined>>({ logo: undefined, favicon: undefined });
    let errors = $state<Record<BrandImageKind, string>>({ logo: "", favicon: "" });

    const activeId = $derived(resolveBrowserId(settings.browserLogo, brandState.detected, brandState.hasCustomLogo));
    const showStyle = $derived(activeId !== "custom" && getBrowserMeta(activeId).hasColor);

    const uploadSlots = $derived([
        {
            kind: "logo" as const,
            visible: settings.browserLogo === "custom",
            src: brandState.customLogo,
            titleKey: "custom_logo_image",
            removedKey: "custom_logo_removed",
            previewClass: "brand-preview",
        },
        {
            kind: "favicon" as const,
            visible: settings.faviconMode === "custom",
            src: brandState.customFavicon,
            titleKey: "custom_favicon_image",
            removedKey: "custom_favicon_removed",
            previewClass: "brand-preview favicon",
        },
    ]);

    function setSettingFor(kind: BrandImageKind, value: string) {
        if (kind === "logo") settings.browserLogo = value as BrowserLogoSetting;
        else settings.faviconMode = value as Settings["faviconMode"];
    }

    async function handleFile(kind: BrandImageKind, file: File | undefined) {
        if (!file) return;
        errors[kind] = "";
        const err = await setCustomImage(kind, file);
        if (err) {
            errors[kind] = err;
        } else {
            setSettingFor(kind, "custom");
            emphasize();
        }
        if (inputs[kind]) inputs[kind]!.value = "";
    }

    function removeImage(kind: BrandImageKind, removedKey: string) {
        const prev = kind === "logo" ? settings.browserLogo : settings.faviconMode;
        errors[kind] = "";
        if ((kind === "logo" && settings.browserLogo === "custom") || (kind === "favicon" && settings.faviconMode === "custom")) {
            setSettingFor(kind, kind === "logo" ? "auto" : "match");
        }
        const restoreFile = removeCustomImage(kind);
        offerUndo(t(removedKey), () => {
            restoreFile();
            setSettingFor(kind, prev);
            emphasize();
        });
        emphasize();
    }
</script>

{#snippet imageUploader(slot: (typeof uploadSlots)[number])}
    {#if slot.visible}
        <div class="more" transition:grow>
            <Row name={t(slot.titleKey)} desc={slot.src ? undefined : t("custom_image_desc")}>
                <div class="upload-controls">
                    {#if slot.src}
                        <img class={slot.previewClass} src={slot.src} alt="" draggable="false" />
                    {/if}
                    <Button onclick={() => inputs[slot.kind]?.click()}>
                        {slot.src ? t("replace") : t("upload")}
                    </Button>
                    {#if slot.src}
                        <Button transparent class="brand-remove" onclick={() => removeImage(slot.kind, slot.removedKey)}>{t("remove")}</Button>
                    {/if}
                    <input
                        bind:this={inputs[slot.kind]}
                        class="s-file"
                        type="file"
                        accept={ACCEPT}
                        onchange={(e) => handleFile(slot.kind, e.currentTarget.files?.[0])}
                    />
                </div>
            </Row>
            {#if errors[slot.kind]}
                <p class="s-note brand-error" role="alert" transition:pop={{ from: 0.96, duration: 150 }}>{errors[slot.kind]}</p>
            {/if}
        </div>
    {/if}
{/snippet}

<Row name={t("browser_logo")}>
    <Dropdown
        width="166px"
        aria-label={t("browser_logo")}
        value={settings.browserLogo}
        onchange={(e) => {
            settings.browserLogo = e.currentTarget.value as BrowserLogoSetting;
            emphasize();
        }}
    >
        <option value="auto">
            {t("brand_auto_detected", { name: getBrowserMeta(brandState.detected).name })}
        </option>
        {#each BROWSER_LIST as b (b.id)}
            <option value={b.id}>{b.name}</option>
        {/each}
        <option value="custom">{t("brand_custom_image")}</option>
    </Dropdown>
</Row>

{#if showStyle}
    <div class="more" transition:grow>
        <Row name={t("logo_style")}>
            <Segmented
                small
                options={[
                    { value: "mono", label: t("logo_style_mono") },
                    { value: "color", label: t("logo_style_color") },
                ]}
                bind:value={settings.logoStyle}
                label={t("logo_style")}
                onchange={emphasize}
            />
        </Row>
    </div>
{/if}

{@render imageUploader(uploadSlots[0])}

<Row name={t("tab_favicon")}>
    <Segmented
        small
        options={[
            { value: "match", label: t("favicon_match") },
            { value: "custom", label: t("custom") },
        ]}
        bind:value={settings.faviconMode}
        label={t("tab_favicon")}
        onchange={emphasize}
    />
</Row>

{@render imageUploader(uploadSlots[1])}

<style>
    .upload-controls {
        display: flex;
        align-items: center;
        gap: var(--gap-1);
    }

    .brand-preview {
        width: 32px;
        height: 32px;
        object-fit: contain;
        border-radius: 8px;
        padding: 3px;
        background: var(--helium-elevated-7);
        outline: 1px solid var(--helium-elevated-10);
        outline-offset: -1px;
    }

    .brand-preview.favicon {
        width: 28px;
        height: 28px;
    }

    .s-note.brand-error {
        padding: 6px 14px;
        border-radius: 0;
        background-color: transparent;
        color: var(--danger);
    }

    :global(.brand-remove:hover) {
        background: var(--danger-soft) !important;
        color: var(--danger) !important;
    }
</style>

<script lang="ts">
    import { locale, t } from "./i18n";
    import { onMount, tick } from "svelte";
    import { undo } from "./undo.svelte";
    import { drop, menuPop, morphPage, ms, panelPop, pop, recede, reducedMotion as isReducedMotion, reveal, scrollFade, setMotionSpeed, still } from "./motion";
    import { forceScheme, type Forced } from "./scheme.svelte";
    import { hasOrigin, perms } from "./permissions.svelte";
    import {
        Button,
        GradientShimmer,
        Input,
        IconCheck,
        IconSearch,
        IconX,
        IconBang,
    } from "@imput/helium-prism";
    import { readLs, writeLs } from "./db";
    import { engineOrigin, ENGINES, searchUrl, suggestEndpoint, suggestions } from "./engines";
    import { hasBang, resolveBang, resolveBangAsync, setCustomBangs, suggestBangs } from "./bangs.svelte";
    import type { Answer } from "./calc";
    import { openInternal } from "./open";
    import BrowserLogo from "./brand/BrowserLogo.svelte";
    import { applyFavicon, brandState, initBrand, syncBrandState } from "./brand/customBrand.svelte";
    import { focusRequested } from "./focus";
    import type * as PlacesMod from "./places";
    import type { Place } from "./places";
    import { isNewYearSeason } from "./season";
    import { skyFor, type Sky } from "./sky";
    import ImageBg from "./ImageBg.svelte";
    import { checkLatest, dismiss, fromZip, updatedNotice, type Notice } from "./updates";
    import { watchFrames } from "./perf";
    import { adjust, lookAt, wallpaper } from "./wallpaper.svelte";
    import Shortcuts from "./Shortcuts.svelte";
    import FolderTabs from "./FolderTabs.svelte";
    import { usesBookmarks, watchBookmarks } from "./bookmarks.svelte";
    import EngineIcon from "./EngineIcon.svelte";
    import { inScheme, THEMES, themeOf } from "./themes";
    import SiteIcon from "./SiteIcon.svelte";
    import WeatherIcon from "./WeatherIcon.svelte";
    import { describe, getWeather, peekWeather, weatherProblem, type Weather, type WeatherProblem } from "./weather";
    import { holdGreeting } from "./greetings";
    import { sweepIcons } from "./customIcons";
    import {
        dialogOpen,
        FULL_TOLD,
        iconIds,
        loadCached,
        load,
        normalizeUrl,
        save,
        sync,
        watchSettings,
        favicon,
        type Settings as SettingsData,
        type Shortcut,
    } from "./storage.svelte";
    import {
        applyBrowserTheme,
        applySeedTheme,
        applyTheme,
        pictureSeed,
        hasFileAccess,
        clearBrowserTheme,
        onSchemeChange,
        refreshBrowserTheme,
    } from "./theme";

    let settings: SettingsData = $state(loadCached());
    $effect.pre(() => setCustomBangs(settings.customBangs));

    // decided before the first paint, and kept for an hour so new tabs don't reroll it
    const greeting = (() => {
        const raw = readLs("greeting");
        let saved = null;
        try {
            saved = JSON.parse(raw ?? "null");
        } catch {}
        const g = holdGreeting(new Date(), saved);
        const next = JSON.stringify(g.held);
        if (next !== raw) writeLs("greeting", next);
        return g.text;
    })();
    let addingShortcuts = $state(false);
    let ready = $state(false);
    let query = $state("");
    let now = $state(new Date());
    // #settings or #settings-<tab> opens the panel (handy for screenshots)
    let settingsOpen = $state(location.hash.startsWith("#settings"));
    let shimmer: { emphasize: () => void } | undefined = $state();

    const emphasize = () => shimmer?.emphasize();

    // panels and optional widgets load on first use, not with every new tab; hovering the corner fetches ahead
    let settingsView: Promise<typeof import("./Settings.svelte")> | undefined;
    let addView: Promise<typeof import("./AddShortcuts.svelte")> | undefined;
    let starsView: Promise<typeof import("./Stars.svelte")> | undefined;
    let weatherBgView: Promise<typeof import("./WeatherBg.svelte")> | undefined;
    let snowView: Promise<typeof import("./Snow.svelte")> | undefined;
    let snowCapView: Promise<typeof import("./SnowCap.svelte")> | undefined;
    let weatherPopoverView: Promise<typeof import("./WeatherPopover.svelte")> | undefined;
    let engineMenuView: Promise<typeof import("./EngineMenu.svelte")> | undefined;
    let noticeView: Promise<typeof import("./UpdateNotice.svelte")> | undefined;
    let undoToastView: Promise<typeof import("./UndoToast.svelte")> | undefined;
    let calcMod: ((q: string) => Answer | null) | null = $state.raw(null);
    let calcLoading: Promise<void> | undefined;
    let placesMod: typeof PlacesMod | null = $state.raw(null);
    let placesLoading: Promise<typeof PlacesMod> | undefined;
    const loadPlaces = () => (placesLoading ??= import("./places").then((m) => (placesMod = m)));
    const hasPlacesApi = () => typeof chrome !== "undefined" && !!chrome.tabs && !!chrome.history && !!chrome.bookmarks;
    const shortUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
    const loadSettings = () => (settingsView ??= import("./Settings.svelte"));
    const loadAdd = () => (addView ??= import("./AddShortcuts.svelte"));
    const loadStars = () => (starsView ??= import("./Stars.svelte"));
    const loadWeatherBg = () => (weatherBgView ??= import("./WeatherBg.svelte"));
    const loadSnow = () => (snowView ??= import("./Snow.svelte"));
    const loadSnowCap = () => (snowCapView ??= import("./SnowCap.svelte"));
    const loadWeatherPopover = () => (weatherPopoverView ??= import("./WeatherPopover.svelte"));
    const loadEngineMenu = () => (engineMenuView ??= import("./EngineMenu.svelte"));
    const loadNotice = () => (noticeView ??= import("./UpdateNotice.svelte"));
    const loadUndoToast = () => (undoToastView ??= import("./UndoToast.svelte"));
    const ensureCalc = () => {
        if (calcMod || calcLoading) return;
        calcLoading = import("./calc").then((m) => void (calcMod = m.answer));
    };


    // picked once per tab
    const randomPick = Math.random() < 0.5 ? "shimmer" : "stars";
    const bg = $derived(settings.background === "random" ? randomPick : settings.background);

    const tint = $derived(
        !settings.iconTint
            ? null
            : settings.tintColor === "accent"
              ? "var(--helium-elevated)"
              : settings.tintColor === "text"
                ? "var(--primary)"
                : settings.tintColor,
    );

    // The starfield forces Prism's dark colors, a picture whichever scheme reads best on it
    // (wallpaper.svelte.ts). On load that happens right away; when switching, every color
    // eases over in step with the background reveal.
    const veil = $derived(!settings.wallpaperDim ? 0 : settings.effects === "beauty" ? 0.5 : 1);
    const look = $derived(bg === "image" ? lookAt(settings.imageBlur, veil) : null);
    const mode: Forced = $derived(
        look ? (look.light ? "light" : "dark") : bg === "stars" || bg === "weather" ? "dark" : (themeOf(settings.theme)?.scheme ?? null),
    );
    // One source of colors at a time: the picture's (when asked to), else the chosen theme, in the
    // scheme the wallpaper calls for, else the browser's, else Helium's own.
    const theme = $derived.by(() => {
        const picked = themeOf(settings.theme);
        if (!picked || (bg === "image" && settings.pictureColors)) return null;
        return inScheme(picked, mode ?? picked.scheme);
    });
    const root = document.documentElement;
    const picture = (on: typeof look) => {
        root.toggleAttribute("data-picture", !!on);
        // what sits right on a picture or the sky takes no color from the theme (lock.css)
        root.toggleAttribute("data-over", !!on || bg === "weather");
        root.style.setProperty("--halo", String(on?.halo ?? 0));
    };
    // Effects (Settings → Layout and effects), read by lock.css; set now so the first paint has it
    root.dataset.fx = settings.effects;
    $effect(() => {
        root.dataset.fx = settings.effects;
    });
    // the Black theme: backgrounds with colors of their own go black too
    const black = () => root.toggleAttribute("data-black", theme === THEMES.black);
    black();
    $effect(() => void black());
    // animation speed (Settings → Layout and effects), also before the wallpaper mounts; its
    // choice is hidden in Speed, so there the moving wallpapers keep their own pace
    const motionSpeed = () => (settings.effects === "performance" ? 1 : settings.animSpeed);
    setMotionSpeed(motionSpeed());
    $effect(() => setMotionSpeed(motionSpeed()));
    // the shimmer's frame cap (patches/@imput__helium-prism.patch): its wave is slow and soft, 30
    // frames a second look the same and cost a fraction on a fast display; Speed holds it still
    const FPS = { performance: 0, balanced: 30, beauty: 60 };
    const capFrames = () => ((globalThis as { __shimmerFps?: number }).__shimmerFps = FPS[settings.effects]);
    capFrames();
    $effect.pre(() => void capFrames());
    forceScheme(mode);
    picture(look);
    if (theme) applyTheme(theme);
    else if (settings.browserTheme || (settings.pictureColors && bg === "image")) refreshBrowserTheme();
    let darkBg = bg;
    $effect(() => {
        const switching = bg !== darkBg;
        darkBg = bg;
        const [next, nextLook] = [mode, look];
        const apply = () => {
            // a new picture may flip the scheme: ease that too
            forceScheme(next, ms(switching ? 1100 : 600));
            picture(nextLook);
            if (!theme && refreshBrowserTheme()) themeVersion++;
        };
        // a frame later, so the outgoing wallpaper has captured its own colors first
        if (switching) requestAnimationFrame(apply);
        else apply();
    });

    // after an update, a link to what changed; with the check on, a newer release too
    let notice: Notice | null = $state(updatedNotice());
    $effect(() => {
        if (!ready || !settings.updateCheck || !fromZip() || notice) return;
        checkLatest().then((found) => found && (notice = found));
    });

    // A device that can't keep up with the effects is moved to Speed once (perf.ts), unless
    // Effects were set by hand; a notice says so and can undo it. Frames are timed
    // once per tab, on the page itself (not over the settings or a sky preview).
    let framesTimed = false;
    $effect(() => {
        if (!ready || framesTimed || settingsOpen || skyPreview || bg === "none") return;
        if (settings.effects === "performance" || settings.effectsChosen) return;
        return watchFrames((struggling) => {
            framesTimed = true;
            if (!struggling || settings.effects === "performance" || settings.effectsChosen) return;
            settings.effects = "performance";
            settings.effectsAuto = true;
        });
    });
    // said once, until they fit again; Backup and about keeps saying it
    let fullTold = $state(readLs(FULL_TOLD) !== null);
    const fullNotice = $derived(sync.full && !fullTold);
    const speedNotice = $derived(settings.effectsAuto && settings.effects === "performance");

    // the picture is moved and resized on the page itself: the settings step aside
    $effect(() => {
        if (adjust.open) settingsOpen = false;
    });

    // which wallpaper is on screen, for picking the transition into the next one
    let shownBg: string = bg;
    function enter(node: Element) {
        const from = shownBg;
        shownBg = bg;
        // stars → shimmer: stripes punch down from the top; everything else flows
        return from === "stars" && bg === "shimmer" ? drop(node) : reveal(node);
    }

    // the column hugs one edge of the page instead of the center
    // PositionPad stays physically left/center/right even in RTL, so flip flex-start/flex-end
    const side = $derived.by(() => {
        if (settings.align === "center") return undefined;
        const rtl = document.documentElement.dir === "rtl";
        return (settings.align === "left") !== rtl ? "flex-start" : "flex-end";
    });

    // A new side glides everything over instead of jumping: each piece is measured before
    // the change and played back from where it was (FLIP). Only leaves move, so nothing
    // gets its parent's shift twice.
    const movers = () =>
        document.querySelectorAll<HTMLElement>(
            ".shell > :not(.below), .below .divider, .strip > *, .shortcuts > *, .datetime > *",
        );
    let before = new Map<HTMLElement, DOMRect>();
    let prevAlign = settings.align;
    let prevValign = settings.valign;
    let posChanged = false;
    $effect.pre(() => {
        const nextAlign = settings.align;
        const nextValign = settings.valign;
        if (nextAlign === prevAlign && nextValign === prevValign) {
            posChanged = false;
            return;
        }
        prevAlign = nextAlign;
        prevValign = nextValign;
        posChanged = true;
        if (still()) {
            before.clear();
            return;
        }
        before = new Map([...movers()].map((el) => [el, el.getBoundingClientRect()]));
    });
    $effect(() => {
        void settings.align;
        void settings.valign;
        if (!posChanged || still() || !before.size) return;
        for (const [el, was] of before) {
            const now = el.getBoundingClientRect();
            const dx = was.left - now.left;
            const dy = was.top - now.top;
            if (!el.isConnected || (Math.abs(dx) < 1 && Math.abs(dy) < 1)) continue;
            el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], {
                duration: ms(450),
                easing: "cubic-bezier(0.3, 1, 0.5, 1)",
                composite: "add",
            });
        }
        before.clear();
    });

    // #sky-rain or #sky-snow-13 shows that sky (at that hour) right away: for trying
    // the weather wallpaper out and for the showcase clips
    const readSkyHash = () => {
        const m = location.hash.match(/^#sky-([a-z]+)(?:-(\d+))?$/);
        return m ? { sky: m[1] as Sky, hour: m[2] ? Number(m[2]) : undefined } : null;
    };
    let skyPreview = $state(readSkyHash());
    onMount(() => {
        const onHash = () => (skyPreview = readSkyHash());
        addEventListener("hashchange", onHash);
        return () => removeEventListener("hashchange", onHash);
    });

    // the page UI rises in after the star entrance (see Stars.svelte)
    const reducedMotion = isReducedMotion();
    const starsEntrance = bg === "stars" && settings.intro && settings.effects !== "performance" && !reducedMotion;
    let entrance = $state(starsEntrance);
    let arrived = $state(!starsEntrance);
    // snow around New Year; not among the stars, and the weather wallpaper has its own
    const snowing = $derived(
        settings.snow && !settings.quiet && settings.effects !== "performance" && !reducedMotion && bg !== "stars" && bg !== "weather" && isNewYearSeason(now),
    );
    let arriveTimer = starsEntrance ? setTimeout(() => arrive(), ms(1000)) : undefined; // never stay hidden
    function arrive() {
        clearTimeout(arriveTimer);
        if (arrived) return;
        arrived = true;
        // a replay: the greeting's own beat after the mark plays again too
        if (introRun) for (const p of document.querySelectorAll(".greeting p")) for (const a of p.getAnimations()) a.play();
    }

    // Settings → Layout and effects → Play intro: the whole entrance once more, at the chosen speed.
    // The wallpaper is remounted with its intro forced on for that one mount, and the page
    // hides and rises in again as it would after the warp: once the stars brake (Stars
    // onintro), as the shimmer's stripes come in, or after a beat on the other wallpapers.
    let introRun = $state(0);
    let replaying = $state(false);
    function replayIntro() {
        replaying = true;
        introRun++;
        tick().then(() => (replaying = false));
        if (still()) return;
        entrance = true;
        arrived = false;
        clearTimeout(arriveTimer);
        arriveTimer = setTimeout(arrive, ms(bg === "stars" ? 1000 : bg === "shimmer" ? 700 : 200));
    }

    // WebGL can lose its context (a GPU reset or driver update, too many contexts open): the
    // shimmer then draws nothing and only the page color is left, white in light mode. Its
    // gradient stands in meanwhile, and it starts over once the browser hands the context
    // back. The weather sky (atmosphere) recovers on its own.
    let glLost = $state(false);
    let glRun = $state(0);
    function watchGl(node: HTMLElement) {
        const lost = (e: Event) => {
            if (bg !== "shimmer") return;
            e.preventDefault(); // without this the browser never restores it
            glLost = true;
        };
        const restored = () => {
            if (!glLost) return;
            glLost = false;
            glRun++;
        };
        // context events don't bubble: catch them on the way down
        node.addEventListener("webglcontextlost", lost, true);
        node.addEventListener("webglcontextrestored", restored, true);
        return () => {
            node.removeEventListener("webglcontextlost", lost, true);
            node.removeEventListener("webglcontextrestored", restored, true);
        };
    }

    // the shimmer's intro reveal is for page load only, not for switching to it
    // (derived, so the new wallpaper already reads it as it mounts: an effect would set it a
    // frame too late and the shimmer would play its intro under the transition, a blink)
    let firstBg: string | null = $state(null);
    let switchedOnce = $state(false);
    const bgSwitched = $derived(switchedOnce || (firstBg !== null && bg !== firstBg));
    $effect(() => {
        if (!ready) return;
        firstBg ??= bg;
        if (bgSwitched) switchedOnce = true;
    });


    // bumped to remount the shimmer, which only reads its colors on mount
    let themeVersion = $state(0);
    // where browser colors come from: the policy, the color picked in settings, or nowhere yet
    let themeSource: "policy" | "own" | "no-access" | "no-policy" | null = $state(null);

    let themeToggled = false;

    // colors from the wallpaper (the picture's url changes with every switch)
    const pictureUrl = $derived(settings.pictureColors && bg === "image" ? wallpaper.url : null);

    let themeRun = 0;
    async function syncTheme(animate = false) {
        // a quicker later run (the next picture already) wins over a slow earlier one
        const run = ++themeRun;
        const paint = (fn: () => unknown) => (animate ? morphPage(fn) : fn());
        if (theme) {
            themeSource = null;
            await paint(() => {
                if (applyTheme(theme)) themeVersion++;
            });
            return;
        }
        // decode the picture before starting the View Transition so the page stays live
        const seed = pictureUrl ? await pictureSeed(pictureUrl) : null;
        if (run !== themeRun) return;
        if (seed || !settings.browserTheme) {
            themeSource = null;
            await paint(async () => {
                if (seed ? await applySeedTheme(seed) : clearBrowserTheme()) themeVersion++;
            });
            return;
        }
        const result = await applyBrowserTheme(settings.themeColor);
        if (run !== themeRun) return;
        themeSource = result
            ? result.fromPolicy
                ? "policy"
                : "own"
            : (await hasFileAccess())
              ? "no-policy"
              : "no-access";
        if (result?.changed) themeVersion++;
    }

    onMount(() => {
        void initBrand();
        let sweepTimer: ReturnType<typeof setTimeout> | undefined;
        let sweepIdle = 0;
        let weatherIdle = 0;
        let gone = false;
        let offSettings: (() => void) | undefined;
        if (settings.weather || settings.background === "weather") {
            weatherIdle = requestIdleCallback(() => {
                if (!gone && settings.weather) void loadWeatherPopover();
            });
        }
        load().then((s) => {
            if (gone) return;
            settings = s;
            ready = true;
            offSettings = watchSettings(() => settings, (changed) => Object.assign(settings, changed));
            if (s.weather && !weatherPopoverView) void loadWeatherPopover();
            // uploaded icons no shortcut uses any more, once the page has settled
            sweepTimer = setTimeout(() => {
                sweepIdle = requestIdleCallback(() => sweepIcons(iconIds(settings.links)));
            }, 5000);
        });
        const onVisible = () => {
            if (document.visibilityState !== "visible") return;
            now = new Date();
            if (theme || pictureUrl || settings.browserTheme) syncTheme();
        };
        document.addEventListener("visibilitychange", onVisible);
        const offScheme = onSchemeChange(syncTheme);
        return () => {
            gone = true;
            offSettings?.();
            clearTimeout(sweepTimer);
            if (sweepIdle) cancelIdleCallback(sweepIdle);
            if (weatherIdle) cancelIdleCallback(weatherIdle);
            offScheme();
            document.removeEventListener("visibilitychange", onVisible);
        };
    });

    $effect(() => {
        if (ready) save(settings);
    });

    // quiet when idle: after a while without input the shortcuts, top bar and corner buttons fade.
    // the search, settings and any open dialog keep it awake, since typing or tuning is still work
    const IDLE_MS = 6000;
    let idle = $state(false);
    let idleTimer: number | undefined;
    let lastWake = 0;
    const busy = () =>
        !!query ||
        !!document.activeElement?.closest(".search") ||
        settingsOpen ||
        addingShortcuts ||
        document.visibilityState !== "visible";
    const wake = (force = false) => {
        const ts = performance.now();
        if (!force && !idle && ts - lastWake < 500) return;
        lastWake = ts;
        idle = false;
        window.clearTimeout(idleTimer);
        if (document.visibilityState !== "visible") return;
        idleTimer = window.setTimeout(sleep, IDLE_MS);
    };
    // if still busy, check again later instead of fading in the middle of typing
    const sleep = () => {
        if (document.visibilityState !== "visible") return;
        if (busy()) idleTimer = window.setTimeout(sleep, IDLE_MS);
        else idle = true;
    };
    $effect(() => {
        if (!settings.idleFade) return;
        const onInput = () => wake(false);
        const onVis = () => wake(true);
        const events = ["pointermove", "pointerdown", "wheel", "keydown"] as const;
        for (const e of events) window.addEventListener(e, onInput, { passive: true });
        document.addEventListener("visibilitychange", onVis);
        wake(true);
        return () => {
            for (const e of events) window.removeEventListener(e, onInput);
            document.removeEventListener("visibilitychange", onVis);
            window.clearTimeout(idleTimer);
            idle = false;
        };
    });

    // the clock wakes up when its text changes: on the second, or only on the minute,
    // and rests while the tab is hidden
    $effect(() => {
        const step = settings.seconds ? 1000 : 60000;
        let t: ReturnType<typeof setTimeout>;
        const tick = () => {
            if (document.hidden) return;
            now = new Date();
            t = setTimeout(tick, step - (Date.now() % step));
        };
        const onVis = () => {
            clearTimeout(t);
            if (!document.hidden) tick();
        };
        document.addEventListener("visibilitychange", onVis);
        if (!document.hidden) tick();
        return () => {
            clearTimeout(t);
            document.removeEventListener("visibilitychange", onVis);
        };
    });

    $effect(() => {
        if (!ready) return;
        // the picture is read first so a switch of pictures re-runs this even with browser colors on
        const on = !!theme || !!pictureUrl || settings.browserTheme;
        const animate = themeToggled;
        themeToggled = true;
        if (on) {
            void syncTheme(animate);
        } else {
            const run = () => {
                themeSource = null;
                if (clearBrowserTheme()) themeVersion++;
            };
            if (animate) void morphPage(run);
            else run();
        }
    });

    // a newly picked color applies right away
    let ownColor = settings.themeColor;
    $effect(() => {
        if (!ready || settings.themeColor === ownColor) return;
        ownColor = settings.themeColor;
        syncTheme();
    });

    const time = $derived(
        now.toLocaleTimeString(locale, {
            hour: "2-digit",
            minute: "2-digit",
            second: settings.seconds ? "2-digit" : undefined,
            hour12: settings.hour12,
        }),
    );
    const date = $derived(
        now.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "long" }),
    );
    // active browser/custom logo and tab favicon follow settings and detected browser
    $effect(() => {
        syncBrandState(settings);
        applyFavicon(settings);
    });

    // the logo can be the clock; then the bar on top doesn't repeat what it shows
    const logoClock = $derived(settings.logoShown && (settings.logo === "clock" || settings.logo === "bigClock"));
    const barClock = $derived(settings.clock && !logoClock);
    let forecast: Weather | null = $state(
        settings.weather || bg === "weather" ? peekWeather(settings.city, settings.fahrenheit) : null,
    );
    const weather = $derived(settings.weather ? forecast : null);
    // a clock logo takes the date and weather along, so the bar goes away
    const barWeather = $derived(logoClock ? null : weather);

    // Keyword mode like Helium's omnibox: a complete "!yt " leaves the text and
    // turns into the service chip; Backspace at the start or Esc leaves it.
    let keyword: string | null = $state(null);
    let searchInput: HTMLInputElement | undefined = $state();

    // Arrowing through the list writes the row into the bar, as Google does. What was typed is
    // held here meanwhile, so the list stays put and Esc or arrowing back brings it back.
    // Typing on makes the bar's text the query.
    let typed: string | null = $state(null);
    const asked = $derived(typed ?? query);

    const bang = $derived(
        !settings.bangs ? null : keyword ? resolveBang(`!${keyword} ${asked}`) : resolveBang(asked),
    );

    $effect(() => {
        if (!settings.bangs || keyword || typed !== null) return;
        const m = query.match(/(?:^|\s)!(\S+)\s/);
        if (!m || !resolveBang(`!${m[1]}`)) return;
        keyword = m[1];
        query = (query.slice(0, m.index) + " " + query.slice(m.index! + m[0].length)).trimStart();
        queueMicrotask(() => searchInput?.setSelectionRange(query.length, query.length));
    });

    $effect(() => {
        if (!settings.bangs) keyword = null;
    });

    // a hidden search bar gives its room to the rest and opens up while you type
    let searchFocused = $state(false);
    const searchTucked = $derived(!settings.searchShown && !searchFocused && !query);

    let folderTabs: FolderTabs | undefined = $state();

    // bookmark folders among the shortcuts; read again once the permission is granted
    const bookmarksUsed = $derived(settings.shortcuts && usesBookmarks(settings.links));
    $effect(() => {
        if (bookmarksUsed) watchBookmarks();
    });

    // Number keys: 1–9 open the matching shortcut. Ctrl/Cmd opens it in a background tab.
    // Matches on the physical key (e.code) so Shift+digit still counts.
    function openByNumber(e: KeyboardEvent): boolean {
        const m = e.code.match(/^(?:Digit|Numpad)([1-9])$/);
        if (!m || e.altKey || e.isComposing || e.defaultPrevented) return false;
        if (!settings.shortcutKeys || !settings.shortcuts || settings.quiet) return false;
        // dialogs and the settings panel all sit under a scrim or are flagged here
        if (settingsOpen || addingShortcuts || dialogOpen()) return false;
        const target = e.target as HTMLElement | null;
        if (target?.closest("input, textarea, select, [contenteditable]")) return false;
        const n = Number(m[1]) - 1;
        const link = settings.folderTabs ? folderTabs?.linkAt(n) : settings.links[n];
        if (!link?.url) return false;
        const newTab = e.ctrlKey || e.metaKey;
        if (openInternal(link.url, newTab)) return true;
        if (newTab) window.open(link.url, "_blank", "noopener");
        else location.href = link.url;
        return true;
    }

    // a bang always wins over an answer; Enter copies the answer instead of searching.
    // calc.ts loads on demand once the query contains a digit.
    const wantsCalc = $derived(settings.answers && !keyword && !hasBang(asked) && /\d/.test(asked));
    $effect(() => {
        if (wantsCalc) ensureCalc();
    });
    const result = $derived(wantsCalc && calcMod ? calcMod(asked) : null);
    let copied = $state("");

    // Type-to-search: a printable key pressed anywhere outside a text field moves focus
    // into the search bar, and since focus moves during keydown the character lands there.
    function typeToSearch(e: KeyboardEvent) {
        if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
        if (e.key.length !== 1 || !searchInput || document.activeElement === searchInput) return;
        const target = e.target as HTMLElement | null;
        if (target?.closest("input, textarea, select, [contenteditable]")) return;
        if (e.key === " " && target?.closest("button, a, [role=switch], [role=radio]")) return;
        searchInput.focus();
    }

    // A tab reopened for focus (focus.ts) starts in the search bar, once. A hidden search bar
    // stays hidden: the page has the focus, so typing still opens it.
    let takeFocus = focusRequested;
    $effect(() => {
        if (!takeFocus || !searchInput) return;
        takeFocus = false;
        if (settings.searchShown && !settingsOpen) searchInput.focus();
    });

    // Bang autocomplete: while a "!…" word is being typed at the end of the query,
    // list matching services; arrows move, Enter/Tab picks, Esc dismisses.
    let bangIndex = $state(0);
    let bangDismissed = $state("");
    const bangPrefix = $derived(
        settings.bangs && !keyword ? (asked.match(/(?:^|\s)!(\S*)$/)?.[1] ?? null) : null,
    );
    const bangSuggestions = $derived(
        bangPrefix !== null && bangDismissed !== asked ? suggestBangs(bangPrefix) : [],
    );
    $effect(() => {
        void bangPrefix;
        bangIndex = 0;
    });

    function pickBang(trigger: string) {
        query = query.replace(/!(\S*)$/, `!${trigger} `);
        searchInput?.focus();
    }

    // Engine suggestions: asked for only when switched on, a moment after typing stops
    let suggested: string[] = $state([]);
    let sugIndex = $state(-1);
    let sugDismissed: string | null = $state(null);
    $effect(() => {
        void perms.epoch;
        const text = asked.trim();
        const engine = settings.engine;
        const endpoint = suggestEndpoint(engine);
        if (!settings.suggestions || !endpoint || !text || keyword || bangPrefix !== null || result || /^@[tbh](?:\s|$)/i.test(text)) {
            suggested = [];
            return;
        }
        // the previous list stays up while typing; it is swapped when the new one arrives
        const ctl = new AbortController();
        const timer = setTimeout(async () => {
            // access to this engine may not be granted (a synced or imported setting)
            const allowed = await hasOrigin(endpoint);
            if (ctl.signal.aborted) return;
            if (!allowed) return void (suggested = []);
            suggestions(engine, text, ctl.signal).then(
                (list) => {
                    if (typed === null) suggested = list.filter((s) => s !== text);
                },
                () => {},
            );
        }, 150);
        return () => {
            clearTimeout(timer);
            ctl.abort();
        };
    });
    // Open tabs, bookmarks and history, listed above the engine's suggestions. With nothing
    // typed, the open tabs, the last used first.
    let places: Place[] = $state([]);
    $effect(() => {
        const text = asked.trim();
        sugIndex = -1;
        void perms.places; // the APIs show up once the optional permission is granted
        if (!settings.places || !hasPlacesApi() || !searchFocused || keyword || bangPrefix !== null || bang || result) {
            places = [];
            return;
        }
        let stale = false;
        (placesMod ? Promise.resolve(placesMod) : loadPlaces())
            .then((m) => m.findPlaces(text))
            .then((found) => {
                if (stale || typed !== null) return;
                places = found.places;
                sugIndex = found.pick ? 0 : -1;
            });
        return () => (stale = true);
    });

    // the engine menu under the search icon
    let engineOpen = $state(false);
    const engineSite = $derived(engineOrigin(settings.engine, settings.customEngine));
    const engineName = $derived(
        ENGINES[settings.engine]?.name ?? t(settings.engine === "custom" && engineSite ? "custom" : "browser_default"),
    );

    type ListRow = { place: Place; text?: never } | { text: string; place?: never };
    // a short list, as in Google's box; with suggestions on, some rows are kept for them
    const MAX_ROWS = 8;
    const rows: ListRow[] = $derived(
        sugDismissed === asked || !searchFocused || settingsOpen || engineOpen || bangSuggestions.length
            ? []
            : [
                  ...places.slice(0, suggested.length ? 5 : MAX_ROWS).map((place) => ({ place })),
                  ...suggested.map((text) => ({ text })),
              ].slice(0, MAX_ROWS),
    );

    // The list ends inside the window wherever the search bar sits, and scrolls past that.
    function fitWindow(list: HTMLElement) {
        let raf = 0;
        const fit = () => {
            raf = 0;
            const bar = list.parentElement!.getBoundingClientRect();
            const room = settings.valign === "bottom" ? bar.top : window.innerHeight - bar.bottom;
            list.style.maxHeight = `${Math.max(96, room - 24)}px`;
        };
        const onResize = () => {
            if (!raf) raf = requestAnimationFrame(fit);
        };
        $effect(() => {
            void settings.valign;
            fit();
        });
        // once more when the page has finished moving into place
        const settle = setTimeout(fit, 700);
        window.addEventListener("resize", onResize, { passive: true });
        return () => {
            if (raf) cancelAnimationFrame(raf);
            clearTimeout(settle);
            window.removeEventListener("resize", onResize);
        };
    }

    function pickRow(row: ListRow) {
        if (row.place) return void (placesMod ?? null)?.goTo(row.place);
        typed = null;
        query = row.text;
        run();
    }

    /** moves the highlight to a row, or with -1 back to what was typed */
    function highlight(i: number) {
        const original = typed ?? query;
        const row = rows[i];
        sugIndex = i;
        typed = row ? original : null;
        query = !row ? original : row.place ? shortUrl(row.place.url) : row.text;
    }

    function onSearchKey(e: KeyboardEvent) {
        // Ctrl+Enter as in the address bar: one bare word (a path may follow) gets www. and .com,
        // anything else is taken as typed, past the list
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.isComposing) {
            e.preventDefault();
            typed = null;
            const bare = keyword ? null : query.trim().match(/^([\p{L}\p{N}-]+)(\/\S*)?$/u);
            if (bare) location.href = `https://www.${bare[1]}.com${bare[2] ?? ""}`;
            else run();
            return;
        }
        if (!bangSuggestions.length && rows.length) {
            const n = rows.length;
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                if (e.key === "ArrowDown") highlight(sugIndex >= n - 1 ? -1 : sugIndex + 1);
                else highlight(sugIndex < 0 ? n - 1 : sugIndex - 1);
                tick().then(() => document.querySelector(".places .active")?.scrollIntoView({ block: "nearest" }));
                return;
            }
            if (e.key === "Enter" && !e.isComposing && rows[sugIndex]) {
                e.preventDefault();
                pickRow(rows[sugIndex]);
                return;
            }
            if (e.key === "Escape") {
                e.preventDefault();
                if (typed !== null) highlight(-1);
                else sugDismissed = query;
                return;
            }
        }
        if (bangSuggestions.length) {
            const n = bangSuggestions.length;
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                bangIndex = (bangIndex + (e.key === "ArrowDown" ? 1 : n - 1)) % n;
                tick().then(() => document.querySelector(`#bang-opt-${bangIndex}`)?.scrollIntoView({ block: "nearest" }));
                return;
            }
            if (e.key === "Tab" || (e.key === "Enter" && bangPrefix)) {
                e.preventDefault();
                pickBang(bangSuggestions[bangIndex].trigger);
                return;
            }
            if (e.key === "Escape") {
                e.preventDefault();
                bangDismissed = query;
                return;
            }
        }
        if (!keyword) return;
        const atStart = searchInput?.selectionStart === 0 && searchInput?.selectionEnd === 0;
        if ((e.key === "Backspace" && atStart) || e.key === "Escape") {
            e.preventDefault();
            keyword = null;
        }
    }

    // how much sits under the search bar (see .shell); only animate after the first layout
    let belowH = $state(0);
    let settled = $state(false);
    onMount(() => {
        const t = setTimeout(() => (settled = true), ms(600));
        return () => clearTimeout(t);
    });

    // fetched when the widget is on or the weather wallpaper needs it; shown only with the widget
    let weatherIssue: WeatherProblem = $state(null);
    // last known list for the first frame, refreshed right after
    let top: Shortcut[] = $state(
        (() => {
            try {
                return JSON.parse(readLs("top-sites") ?? "[]");
            } catch {
                return [];
            }
        })(),
    );

    // tabs closed recently, restored by session id rather than opened by url
    let recent: (Shortcut & { id: string })[] = $state([]);

    $effect(() => {
        void perms.recentTabs; // the API shows up once the optional permission is granted
        if (!settings.recentTabs || typeof chrome === "undefined" || !chrome.sessions) return;
        const load = () =>
            chrome.sessions.getRecentlyClosed({ maxResults: 10 }, (sessions) => {
                recent = sessions
                    .filter((s) => /^https?:\/\//.test(s.tab?.url ?? "") && s.tab?.sessionId)
                    .slice(0, 5)
                    .map((s) => ({ title: s.tab?.title ?? "", url: s.tab?.url ?? "", id: s.tab?.sessionId ?? "" }));
            });
        load();
        chrome.sessions.onChanged.addListener(load);
        return () => chrome.sessions.onChanged.removeListener(load);
    });

    // debounced so typing a city doesn't fire a request per key
    $effect(() => {
        if (!ready) return;
        if (!settings.weather && bg !== "weather") {
            forecast = null;
            return;
        }
        const { city, fahrenheit } = settings;
        const t = setTimeout(async () => {
            forecast = await getWeather(city, fahrenheit);
            weatherIssue = weatherProblem();
        }, 500);
        return () => clearTimeout(t);
    });

    $effect(() => {
        void perms.topSites; // the API shows up once the optional permission is granted
        if (!settings.topSites || typeof chrome === "undefined" || !chrome.topSites) return;
        chrome.topSites.get((sites) => {
            top = sites.slice(0, 8).map(({ title, url }) => ({ title, url }));
            const json = JSON.stringify(top);
            if (readLs("top-sites") !== json) writeLs("top-sites", json);
        });
    });

    function search(e: SubmitEvent) {
        e.preventDefault();
        run();
    }

    async function run() {
        if (result) {
            const value = result.value;
            navigator.clipboard?.writeText(value).catch(() => {});
            copied = value;
            // the line goes back to the value on its own, so a later Enter reads as a fresh copy
            setTimeout(() => copied === value && (copied = ""), 1200);
            return;
        }
        const text = keyword ? `!${keyword} ${query.trim()}` : query.trim();
        if (!text) return;
        emphasize();
        const match = settings.bangs ? await resolveBangAsync(text) : null;
        if (match) {
            location.href = match.url;
            return;
        }
        const asUrl = /^\S+\.\S+$/.test(text) && !text.includes(" ") ? normalizeUrl(text) : null;
        if (asUrl) {
            location.href = asUrl;
        } else if (searchUrl(settings.engine, settings.customEngine, text)) {
            location.href = searchUrl(settings.engine, settings.customEngine, text)!;
        } else if (typeof chrome !== "undefined" && chrome.search) {
            chrome.search.query({ text, disposition: "CURRENT_TAB" });
        } else {
            location.href = `https://duckduckgo.com/?q=${encodeURIComponent(text)}`;
        }
    }


    // a clear button only while typing; also leaves keyword mode if the field is empty
    const hasSearchText = $derived(!!query || !!keyword);
    function clearSearch() {
        query = "";
        keyword = null;
        typed = null;
        sugDismissed = null;
        bangDismissed = "";
        searchInput?.focus();
    }
</script>

<!-- backgrounds crossfade when switched -->
<svelte:window onkeydown={(e) => openByNumber(e) || typeToSearch(e)} />

{#key bg}
    <div
        class={["bg-layer", bgSwitched && "switched", bg === "stars" && "bg-stars", bg === "weather" && "bg-weather", glLost && bg === "shimmer" && "gl-lost"]}
        {@attach watchGl}
        in:enter
        out:recede
        onintroend={() => bgSwitched && shimmer?.emphasize()}
    >
        {#if bg === "shimmer"}
            {#key `${themeVersion}:${introRun}:${glRun}`}
                <GradientShimmer
                    bind:this={shimmer}
                    background
                    intro={replaying || (settings.intro && settings.effects !== "performance" && themeVersion === 0 && glRun === 0 && !bgSwitched)}
                    class="bg"
                />
            {/key}
        {:else if bg === "stars"}
            {#key introRun}
                {#await loadStars() then { default: Stars }}
                    <Stars
                        still={settings.effects === "performance"}
                        intro={starsEntrance && !bgSwitched}
                        replay={replaying}
                        onintro={arrive}
                    />
                {/await}
            {/key}
        {:else if bg === "image"}
            <ImageBg blur={settings.imageBlur} {veil} play={settings.effects !== "performance"} />
        {:else if bg === "weather"}
            {#await loadWeatherBg() then { default: WeatherBg }}
                <WeatherBg
                    sky={skyPreview?.sky ?? (forecast ? skyFor(forecast.code) : "clear")}
                    hour={skyPreview?.hour ?? forecast?.hour}
                    brisk={!!skyPreview}
                    fps={{ performance: 0, balanced: 24, beauty: 30 }[settings.effects]}
                    fine={settings.effects === "beauty"}
                />
            {/await}
        {/if}
    </div>
{/key}

{#if snowing && arrived}
    {#await loadSnow() then { default: Snow }}
        <Snow pale={bg === "none"} fps={settings.effects === "beauty" ? 30 : 24} />
    {/await}
{/if}

<!-- one at a time: an update first, then settings that don't sync, then the switch to Speed -->
{#if notice && !settings.quiet && !settingsOpen}
    {#await loadNotice() then { default: UpdateNotice }}
        <UpdateNotice
            {notice}
            ondismiss={() => {
                dismiss(notice!);
                notice = null;
            }}
        />
    {/await}
{:else if fullNotice && !settings.quiet && !settingsOpen}
    {#await loadNotice() then { default: UpdateNotice }}
        <UpdateNotice
            notice={{ kind: "full" }}
            ondismiss={() => {
                fullTold = true;
                writeLs(FULL_TOLD, "1");
            }}
        />
    {/await}
{:else if speedNotice && !settings.quiet && !settingsOpen}
    {#await loadNotice() then { default: UpdateNotice }}
        <UpdateNotice
            notice={{ kind: "speed" }}
            ondismiss={() => (settings.effectsAuto = false)}
            onundo={() => {
                settings.effects = "balanced";
                settings.effectsChosen = true;
                settings.effectsAuto = false;
            }}
        />
    {/await}
{/if}

{#if (barClock || barWeather) && arrived && !settings.quiet}
    <header class={["datetime", side && "side", idle && "idle"]} style:--align={side} transition:pop={{ from: 0.96, y: -4, duration: 200 }}>
        {#if barClock}
            <span class="group" transition:pop={{ from: 0.92, duration: 180 }}>
                {#if !logoClock}
                    <!-- a new format (12/24h, seconds) pops in instead of jumping -->
                    {#key `${settings.hour12}${settings.seconds}`}
                        <span class="time" in:pop={{ from: 0.9, duration: 200 }}>{time}</span>
                    {/key}
                    <span class="dot" aria-hidden="true">·</span>
                {/if}
                <span class="date">{date}</span>
            </span>
        {/if}
        {#if barClock && barWeather}
            <span class="dot" aria-hidden="true" transition:pop={{ from: 0.6, duration: 180 }}>·</span>
        {/if}
        {#if barWeather}
            <span class="group" transition:pop={{ from: 0.92, duration: 180 }}>
                {@render weatherChip(barWeather)}
            </span>
        {/if}
    </header>
{/if}

{#snippet weatherChip(w: Weather, compact = false)}
    {@const wi = describe(w.code)}
    {#await loadWeatherPopover()}
        <span class={["weather-stub", compact && "compact"]} aria-hidden="true">
            <span class="wi"><WeatherIcon kind={wi.kind} day={w.day} /></span>
            <span dir="ltr">{w.temp}°</span>
        </span>
    {:then { default: WeatherPopover }}
        <WeatherPopover weather={w} hour12={settings.hour12} {compact} />
    {/await}
{/snippet}

{#snippet Mark({ height, text = false }: { height: number; text?: boolean })}
    <BrowserLogo
        id={brandState.id}
        style={brandState.style}
        {height}
        {text}
        customSrc={brandState.customLogo}
    />
{/snippet}

{#snippet dateLine()}
    <span class="date">{date}</span>
    {#if weather}
        <span aria-hidden="true">·</span>
        {@render weatherChip(weather, true)}
    {/if}
{/snippet}

<main
    inert={adjust.open}
    style:--below="{belowH}px"
    style:--align={side}
    class={["shell", side && "side", settings.valign !== "center" && settings.valign, !settings.logoShown && "no-logo", searchTucked && "no-search", idle && "idle", settled && "settled", bg !== "none" && "glass-children", !arrived && "waiting", entrance && "entrance"]}>
    <!-- fixed box: both variants swap in place without moving the search -->
    {#if settings.logoShown}
    <div class="logo" transition:pop>
        {#key settings.logo}
            <div class="logo-variant" transition:pop>
                {#if settings.logo === "greeting"}
                    <div class="greeting">
                        {@render Mark({ height: 40 })}
                        <p dir="auto">{greeting}</p>
                    </div>
                {:else if settings.logo === "wordmark"}
                    {@render Mark({ height: 44, text: true })}
                {:else if settings.logo === "clock"}
                    <div class="greeting">
                        {@render Mark({ height: 40 })}
                        <div class="logo-clock">
                            <p class="logo-time">{time}</p>
                            <span class="date-line">{@render dateLine()}</span>
                        </div>
                    </div>
                {:else if settings.logo === "bigClock"}
                    <div class="big-clock">
                        <span class="date-line big-date">{@render dateLine()}</span>
                        <span class="big-time">{time}</span>
                    </div>
                {:else}
                    {@render Mark({ height: 56 })}
                {/if}
            </div>
        {/key}
    </div>
    {/if}

    <form class={["search", searchTucked && "tucked", hasSearchText && "has-text"]} onsubmit={search} onfocusin={() => { if (settings.places && hasPlacesApi()) void loadPlaces(); searchFocused = true; }} onfocusout={() => { searchFocused = false; typed = null; }}>
        <!-- like Helium's omnibox keyword mode (and exsesx/helium-new-tab):
             service icon and name, then a divider before the query -->
        <Input
            bind:value={query}
            bind:input={searchInput}
            onkeydown={onSearchKey}
            oninput={() => {
                typed = null;
                engineOpen = false;
            }}
            name="search"
            dir="auto"
            width="100%"
            type="search"
            role="combobox"
            aria-label={t("search")}
            aria-describedby={bang ? "search-service" : undefined}
            aria-autocomplete="list"
            aria-expanded={bangSuggestions.length > 0 || rows.length > 0}
            aria-controls={bangSuggestions.length ? "bang-listbox" : rows.length ? "places-listbox" : undefined}
            aria-activedescendant={
                bangSuggestions.length
                    ? `bang-opt-${bangIndex}`
                    : rows.length && sugIndex >= 0
                      ? `place-opt-${sugIndex}`
                      : undefined
            }
            placeholder={keyword && bang ? t("search_service", { service: bang.service }) : t("search_or_enter_address")}
            autocomplete="off"
            spellcheck="false"
            enterkeyhint="search"
            class={["search-input", bang && "keyword"]}
            onfocus={() => {
                engineOpen = false;
                emphasize();
            }}
        >
            {#snippet leading()}
                <span class="search-icon">
                    {#if bang?.siteOrigin}
                        <!-- same icons as the shortcuts: vector logos for popular services -->
                        {#key bang.siteOrigin}
                            <SiteIcon url={bang.siteOrigin} title={bang.service} size={18} />
                        {/key}
                    {:else if bang}
                        <IconBang />
                    {:else}
                        <EngineIcon engine={settings.engine} custom={settings.customEngine} name={engineName} />
                    {/if}
                </span>
                {#if bang}
                    <span id="search-service" class="service-name" transition:pop={{ from: 0.9, duration: 160 }}>{bang.service}</span>
                {/if}
            {/snippet}
        </Input>

        {#if hasSearchText}
            <button
                type="button"
                class="clear-button"
                aria-label={t("dismiss")}
                onpointerdown={(e) => e.preventDefault()}
                onclick={clearSearch}
                transition:pop={{ from: 0.72, duration: 140 }}
            >
                <IconX />
            </button>
        {/if}

        {#if snowing && !searchTucked}
            {#await loadSnowCap() then { default: SnowCap }}
                <SnowCap pale={bg === "none"} />
            {/await}
        {/if}

        {#if !bang}
            <!-- over the icon: Prism hides what is inside the field from screen readers -->
            <button
                type="button"
                class="engine-button"
                aria-haspopup="menu"
                aria-expanded={engineOpen}
                title={t("change_engine", { name: engineName })}
                aria-label={t("change_engine", { name: engineName })}
                onpointerenter={loadEngineMenu}
                onfocus={loadEngineMenu}
                onclick={() => (engineOpen = !engineOpen)}
            ></button>
        {/if}
        {#if engineOpen}
            {#await loadEngineMenu() then { default: EngineMenu }}
                <EngineMenu
                    bind:settings
                    upward={settings.valign === "bottom"}
                    onclose={() => {
                        engineOpen = false;
                        searchInput?.focus();
                    }}
                />
            {/await}
        {/if}

        {#if result}
            <button
                type="button"
                class={["answer", copied === result.value && "copied"]}
                aria-live="polite"
                tabindex="-1"
                onpointerdown={(e) => e.preventDefault()}
                onclick={() => void run()}
                transition:pop={{ from: 0.94, y: -4, duration: 160 }}
            >
                {#if copied === result.value}
                    <span class="answer-check" in:pop={{ from: 0.5, duration: 160 }}><IconCheck /></span>
                    <span>{t("copied")}</span>
                {:else}
                    <span dir="ltr">= {result.text}</span>
                {/if}
            </button>
        {/if}

        {#if bangSuggestions.length}
            <ul id="bang-listbox" {@attach fitWindow} {@attach scrollFade} class="bang-list glass-surface" role="listbox" aria-label={t("bangs")} transition:menuPop={{ y: settings.valign === "bottom" ? 5 : -5 }}>
                {#each bangSuggestions as item, i (item.trigger + item.service)}
                    <li id="bang-opt-{i}" role="option" aria-selected={i === bangIndex}>
                        <button
                            type="button"
                            class={["glass-menu-item", i === bangIndex && "active"]}
                            onpointerenter={() => (bangIndex = i)}
                            onpointerdown={(e) => e.preventDefault()}
                            onclick={() => pickBang(item.trigger)}
                        >
                            <span class="bang-icon">
                                {#if item.origin}
                                    <SiteIcon url={item.origin} title={item.service} size={18} />
                                {:else}
                                    <IconBang />
                                {/if}
                            </span>
                            <span class="bang-trigger" dir="ltr">!{item.trigger}</span>
                            <span class="bang-service">{item.service}</span>
                        </button>
                    </li>
                {/each}
            </ul>
        {/if}

        {#if rows.length}
            <ul id="places-listbox" {@attach fitWindow} {@attach scrollFade} class="bang-list places glass-surface" role="listbox" aria-label={t(places.length ? "places" : "suggestions")} transition:menuPop={{ y: settings.valign === "bottom" ? 5 : -5 }}>
                {#each rows as row, i (row.place ? `${row.place.kind} ${row.place.tabId ?? row.place.url}` : `search ${row.text}`)}
                    <li id="place-opt-{i}" role="option" aria-selected={i === sugIndex}>
                        <button
                            type="button"
                            class={["glass-menu-item", i === sugIndex && "active"]}
                            onpointermove={() => (sugIndex = i)}
                            onpointerdown={(e) => e.preventDefault()}
                            onclick={() => pickRow(row)}
                        >
                            {#if row.place}
                                {@const fav = favicon(row.place.url, 18)}
                                <span class="bang-icon">
                                    {#if fav}
                                        <img class="place-fav" src={fav} alt="" width="18" height="18" decoding="async" />
                                    {:else}
                                        <IconSearch />
                                    {/if}
                                </span>
                                <span class="place-title">{row.place.title}</span>
                                <span class="place-url" dir="ltr">{shortUrl(row.place.url)}</span>
                                <span class={["place-kind", row.place.kind === "tab" && "is-tab"]}>
                                    {row.place.kind === "tab" ? t("place_tab") : row.place.kind === "bookmark" ? t("place_bookmark") : t("history")}
                                </span>
                            {:else}
                                <span class="bang-icon"><IconSearch /></span>
                                <span class="bang-service">{row.text}</span>
                            {/if}
                        </button>
                    </li>
                {/each}
            </ul>
        {/if}
    </form>

    <!-- everything under the search; its height decides how far up the page sits -->
    <div class="below" bind:clientHeight={belowH}>
        {#if settings.shortcuts && !settings.quiet}
            <div class="row" transition:panelPop={{ from: 0.97, y: 6, duration: 200 }}>
            {#if settings.folderTabs}
                <FolderTabs
                    bind:this={folderTabs}
                    bind:items={settings.links}
                    readonly={settings.lockShortcuts}
                    contained={settings.iconStyle === "contained"}
                    titles={settings.shortcutTitles}
                    fullNames={settings.fullNames}
                    numbers={settings.shortcutKeys}
                    {tint}
                    label={t("shortcuts")}
                    onchange={emphasize}
                />
            {:else}
            <Shortcuts
                bind:items={settings.links}
                readonly={settings.lockShortcuts}
                contained={settings.iconStyle === "contained"}
                titles={settings.shortcutTitles}
                fullNames={settings.fullNames}
                numbers={settings.shortcutKeys}
                {tint}
                label={t("shortcuts")}
                onchange={emphasize}
            />
            {/if}
            </div>
        {/if}
        {#if settings.topSites && top.length && !settings.quiet}
            <div class="row most-visited" transition:panelPop={{ from: 0.97, y: 6, duration: 200 }}>
                {#if settings.shortcuts}
                    <div class="divider" aria-hidden="true"><span>{t("most_visited")}</span></div>
                {/if}
            <Shortcuts
                items={top}
                readonly
                contained={settings.iconStyle === "contained"}
                titles={settings.shortcutTitles}
                fullNames={settings.fullNames}
                {tint}
                label={t("most_visited")}
            />
            </div>
        {/if}
        {#if settings.recentTabs && recent.length && !settings.quiet}
            <div class="row most-visited" transition:panelPop={{ from: 0.97, y: 6, duration: 200 }}>
                {#if settings.shortcuts || (settings.topSites && top.length)}
                    <div class="divider" aria-hidden="true"><span>{t("recently_closed")}</span></div>
                {/if}
            <Shortcuts
                items={recent}
                readonly
                contained={settings.iconStyle === "contained"}
                titles={settings.shortcutTitles}
                fullNames={settings.fullNames}
                {tint}
                label={t("recently_closed")}
                onopen={(i, e) => {
                    // the tab comes back with its history; Ctrl/Cmd keeps this new tab open
                    const keep = e.ctrlKey || e.metaKey;
                    chrome.sessions.restore(recent[i].id).then(() => {
                        if (!keep) chrome.tabs.getCurrent((tab) => tab?.id && chrome.tabs.remove(tab.id));
                    });
                    return true;
                }}
            />
            </div>
        {/if}
    </div>
</main>

<div role="group" class={["corner", settingsOpen && "open", settings.quiet && "quiet", idle && "idle"]} onpointerenter={loadSettings} onfocusin={loadSettings}>
    <Button
        circle
        transparent
        selected={settings.quiet}
        aria-label={settings.quiet ? t("show_everything") : t("focus_mode")}
        aria-pressed={settings.quiet}
        title={settings.quiet ? t("show_everything") : t("focus_mode_just_the")}
        onclick={() => {
            settings.quiet = !settings.quiet;
            emphasize();
        }}
    >
        {#key settings.quiet}
            <span class="corner-icon" in:pop={{ from: 0.72, duration: 200 }}>
                {#if settings.quiet}
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.585 10.587a2 2 0 0 0 2.829 2.828" /><path d="M16.681 16.673a8.717 8.717 0 0 1 -4.681 1.327c-3.6 0 -6.6 -2 -9 -6c1.272 -2.12 2.712 -3.678 4.32 -4.674m2.86 -1.146a9.055 9.055 0 0 1 1.82 -.18c3.6 0 6.6 2 9 6c-.666 1.11 -1.379 2.067 -2.138 2.87" /><path d="M3 3l18 18" /></svg>
                {:else}
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 12a2 2 0 1 0 4 0a2 2 0 0 0 -4 0" /><path d="M21 12c-2.4 4 -5.4 6 -9 6c-3.6 0 -6.6 -2 -9 -6c2.4 -4 5.4 -6 9 -6c3.6 0 6.6 2 9 6" /></svg>
                {/if}
            </span>
        {/key}
    </Button>
    <Button
        circle
        transparent
        selected={settingsOpen}
        aria-label={t("settings")}
        aria-expanded={settingsOpen}
        title={t("settings")}
        onclick={() => {
            settingsOpen = !settingsOpen;
            emphasize();
        }}
    >
        <svg class={["gear", settingsOpen && "turned"]} viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.325 4.317c.426 -1.756 2.924 -1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543 -.94 3.31 .826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756 .426 1.756 2.924 0 3.35a1.724 1.724 0 0 0 -1.066 2.573c.94 1.543 -.826 3.31 -2.37 2.37a1.724 1.724 0 0 0 -2.572 1.065c-.426 1.756 -2.924 1.756 -3.35 0a1.724 1.724 0 0 0 -2.573 -1.066c-1.543 .94 -3.31 -.826 -2.37 -2.37a1.724 1.724 0 0 0 -1.065 -2.572c-1.756 -.426 -1.756 -2.924 0 -3.35a1.724 1.724 0 0 0 1.066 -2.573c-.94 -1.543 .826 -3.31 2.37 -2.37c1 .608 2.296 .07 2.572 -1.065z" /><path d="M9 12a3 3 0 1 0 6 0a3 3 0 0 0 -6 0" /></svg>
    </Button>
</div>

{#if settingsOpen}
    {#await loadSettings() then { default: Settings }}
        <Settings
            bind:settings
            {themeSource}
            {weatherIssue}
            {emphasize}
            glass={bg !== "none"}
            onclose={() => (settingsOpen = false)}
            onaddshortcuts={() => (addingShortcuts = true)}
            {replayIntro}
        />
    {/await}
{/if}

{#if undo.restore}
    {#await loadUndoToast() then { default: UndoToast }}
        <UndoToast />
    {/await}
{/if}

{#if adjust.open && bg === "image"}
    {#await import("./WallpaperAdjust.svelte") then { default: WallpaperAdjust }}
        <WallpaperAdjust />
    {/await}
{/if}

{#if addingShortcuts}
    {#await loadAdd() then { default: AddShortcuts }}
        <AddShortcuts
            bind:items={settings.links}
            onchange={emphasize}
            onclose={() => (addingShortcuts = false)}
        />
    {/await}
{/if}

<style>
    :global(html),
    :global(body) {
        height: 100%;
        overflow-x: hidden;
    }

    .bg-layer {
        position: fixed;
        inset: 0;
        z-index: 0;
        overflow: hidden;
        contain: strict;
        /* opaque, so a revealing layer fully covers the one underneath */
        background: var(--background);
        pointer-events: none;
    }

    /* matching base gradients prevent any blank flash while lazy background chunks load */
    .bg-layer.bg-stars {
        background: linear-gradient(
            var(--stars-top, hsl(234 40% 14%)),
            var(--stars-bottom, hsl(230 47% 29%))
        );
    }

    .bg-layer.bg-weather {
        background: linear-gradient(hsl(234 40% 14%), hsl(230 47% 29%));
    }

    :global(:root[data-black]) .bg-layer.bg-weather {
        background: #000;
    }

    /* the shimmer's WebGL context is gone for now (watchGl): its colors without the stripes */
    .bg-layer.gl-lost {
        background: linear-gradient(180deg, var(--bg-gradient-start), var(--bg-gradient-end));
    }

    .bg-layer.gl-lost > :global(canvas) {
        visibility: hidden;
    }

    .row {
        display: flex;
        justify-content: center;
        width: 100%;
    }

    .most-visited {
        flex-direction: column;
        align-items: center;
        gap: var(--gap-3);
        margin-top: var(--gap-2);
    }

    /* a quiet label between two hairlines, so history doesn't read as your shortcuts */
    .divider {
        display: flex;
        align-items: center;
        gap: var(--gap-3);
        width: min(100%, 420px);
        color: var(--tertiary);
        font-size: 13px;
        white-space: nowrap;
    }

    .divider::before,
    .divider::after {
        content: "";
        flex: 1;
        height: 1px;
        background: linear-gradient(
            to var(--side, right),
            transparent,
            var(--helium-elevated-20)
        );
    }

    .divider::after {
        --side: left;
    }

    /* after the star entrance (and on Play intro): the UI rises out of the light, one piece after another */
    .shell.waiting > :global(:not(.search)),
    .shell.waiting > .search > :global(*) {
        opacity: 0;
    }

    .shell.entrance:not(.waiting) > :global(*) {
        animation: calc(0.45s * var(--motion, 1)) cubic-bezier(0.16, 1, 0.3, 1) backwards;
        animation-name: rise, emerge;
    }

    /* opacity or filter on the form would cut the field's glass off from the stars behind it: they
       showed through sharp until the end, so the form only moves and the field fades in itself */
    .shell.entrance:not(.waiting) > .search {
        animation-name: rise;
    }

    .shell.entrance:not(.waiting) > .search > :global(.input-field) {
        animation: emerge calc(0.45s * var(--motion, 1)) cubic-bezier(0.16, 1, 0.3, 1) backwards;
        animation-delay: inherit;
    }

    .shell.entrance:not(.waiting) > :global(:nth-child(2)) {
        animation-delay: calc(0.04s * var(--motion, 1));
    }

    .shell.entrance:not(.waiting) > :global(:nth-child(3)) {
        animation-delay: calc(0.08s * var(--motion, 1));
    }

    .shell.entrance:not(.waiting) > :global(:nth-child(4)) {
        animation-delay: calc(0.12s * var(--motion, 1));
    }

    @keyframes rise {
        from {
            translate: 0 18px;
            scale: 0.96;
        }
    }

    @keyframes emerge {
        from {
            opacity: 0;
            filter: blur(10px);
        }
    }

    .logo {
        display: grid;
        place-items: center;
        height: 56px;
    }

    /* also between a white logo and a white picture, or black and black */
    :global(:root[data-picture]) .logo {
        text-shadow: var(--text-halo);
    }

    :global(:root[data-picture]) .logo :global(:is(svg, img)) {
        filter: drop-shadow(0 0 6px var(--halo-soft)) drop-shadow(0 0 14px var(--halo-soft));
    }

    .logo-variant {
        grid-area: 1 / 1;
        display: grid;
        place-items: center;
    }

    .greeting {
        display: flex;
        align-items: center;
        gap: 14px;
        max-width: calc(100vw - 32px);
    }

    .greeting p {
        margin: 0;
        color: inherit; /* the wordmark's color, not Prism's muted paragraph */
        font-size: clamp(22px, 6.5vw, 30px);
        font-weight: 500;
        letter-spacing: -0.02em;
        line-height: 1.1;
        text-wrap: balance;
    }

    .logo-clock {
        display: grid;
        gap: 2px;
        text-align: start;
    }

    /* the same light weight as the big clock, quieter than a greeting */
    .greeting .logo-time {
        font-weight: 400;
        font-variant-numeric: tabular-nums;
    }

    .date-line {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        color: var(--secondary);
        font-size: 14px;
        font-variant-numeric: tabular-nums;
    }

    /* the time takes the logo's place; the date sits above it so the search stays put */
    /* the date line follows the column to its side (an absolute grid child still aligns) */
    .big-clock {
        position: relative;
        display: grid;
        place-items: center;
        justify-items: var(--align, center);
    }

    .big-time {
        font-size: clamp(48px, 12vw, 72px);
        font-weight: 400;
        letter-spacing: -0.04em;
        line-height: 56px;
        font-variant-numeric: tabular-nums;
    }

    .big-date {
        position: absolute;
        bottom: calc(100% + 10px);
        white-space: nowrap;
    }

    /* the words settle in a beat after the mark, like a tooltip popping in */
    @media (prefers-reduced-motion: no-preference) {
        .greeting p {
            animation: greet calc(0.35s * var(--motion, 1)) calc(0.08s * var(--motion, 1)) cubic-bezier(0.16, 1, 0.3, 1) both;
        }
    }

    @keyframes greet {
        from {
            opacity: 0;
            scale: 0.92;
        }
    }

    .shell {
        position: relative;
        z-index: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 28px;
        min-height: 100vh;
        /* Logo + search sit at a fixed spot while what's under them fits; with more rows
           (shortcuts, most visited) the whole block rises to stay centered. 76px is the
           search and the gap under it (--search), --logo the logo and the gap under that. */
        --logo: 84px;
        --search: 76px;
        padding: max(48px, min(calc(50vh - 6px - var(--logo)), calc(50vh - (var(--search) + var(--logo) + var(--below, 0px)) / 2)))
            16px 96px;
    }

    /* without the logo the search keeps its spot */
    .shell.no-logo {
        --logo: 0px;
    }

    .shell.no-search {
        --search: 0px;
    }

    /* to one side: everything lines up along the column's edge */
    .shell.side {
        align-items: var(--align);
        padding-inline: max(16px, 8vw);
    }

    .shell.side .logo,
    .shell.side .logo-variant {
        justify-items: var(--align);
    }

    .shell.side .below,
    .shell.side .most-visited {
        align-items: var(--align);
    }

    .shell.side .row,
    .shell.side :global(.shortcuts) {
        justify-content: var(--align);
    }

    .datetime.side {
        justify-content: var(--align);
        padding-inline: max(16px, 8vw);
    }

    /* right under the date line, or with the last row just above the window's edge */
    .shell.top {
        padding-top: 72px;
    }

    .shell.bottom {
        padding-top: max(48px, calc(100vh - 56px - var(--search) - var(--logo) - var(--below, 0px)));
        padding-bottom: 48px;
    }

    /* lists open upward there: below the search is only the window's edge */
    .shell.bottom .bang-list,
    .shell.bottom :global(.engines) {
        top: auto;
        bottom: calc(100% + 8px);
        transform-origin: bottom center;
    }

    .shell.settled {
        transition: padding-top calc(0.45s * var(--motion, 1)) cubic-bezier(0.3, 1, 0.5, 1);
    }

    .below {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 28px;
        width: 100%;
    }

    .below:empty {
        display: none;
    }

    .shell .below,
    .datetime {
        transition: opacity calc(0.2s * var(--motion, 1)) var(--ease-out);
    }

    .shell.idle .below,
    .datetime.idle,
    .corner.idle {
        opacity: 0;
        pointer-events: none;
        transition: opacity calc(0.8s * var(--motion, 1)) ease;
    }

    .datetime {
        position: fixed;
        top: 16px;
        left: 0;
        right: 0;
        z-index: 2;
        display: flex;
        justify-content: center;
        gap: 8px;
        font-size: 14px;
        color: var(--secondary);
        font-variant-numeric: tabular-nums;
        pointer-events: none;
    }

    :global(:root[data-picture]) .datetime,
    :global(:root[data-picture]) .divider,
    :global(:root[data-picture]) .answer {
        text-shadow: var(--text-halo);
    }

    :global(:root[data-picture]) .datetime :global(.wi),
    :global(:root[data-picture]) .date-line :global(.wi) {
        filter: drop-shadow(0 0 6px var(--halo-soft));
    }

    .date::first-letter {
        text-transform: uppercase;
    }

    .datetime .group,
    .datetime .time,
    .wi {
        display: inline-flex;
        align-items: center;
        gap: 8px;
    }

    /* holds the exact weather chip box before WeatherPopover finishes lazy-loading (CLS = 0) */
    .weather-stub {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-variant-numeric: tabular-nums;
    }

    .dot {
        color: var(--tertiary);
    }

    .search {
        position: relative;
        /* above the shortcut rows: the entrance animation makes every block its own
           stacking context, so the bang list's z-index alone can't escape the form */
        z-index: 10;
        width: min(100%, 600px);
        interpolate-size: allow-keywords;
        transition:
            height calc(0.3s * var(--motion, 1)) cubic-bezier(0.3, 1, 0.5, 1),
            margin calc(0.3s * var(--motion, 1)) cubic-bezier(0.3, 1, 0.5, 1),
            opacity calc(0.25s * var(--motion, 1)) var(--ease-out),
            scale calc(0.25s * var(--motion, 1)) var(--ease-out);
    }

    /* optical edge and top specular highlight on the hero search field */
    .search :global(.input-field) {
        box-shadow:
            inset 0 0 0 1px var(--helium-elevated-10),
            inset 0 1px 0 var(--surface-highlight);
    }

    .search :global(.input-field:focus-within) {
        box-shadow:
            inset 0 1px 0 var(--surface-highlight),
            0 4px 18px -6px var(--shadow-near);
    }

    .search.has-text :global(.input-field) {
        padding-inline-end: 44px;
    }

    /* folded away along with the gap under it, but still focusable, so type-to-search
       can open it again */
    .search.tucked {
        height: 0;
        margin-bottom: -28px;
        opacity: 0;
        scale: 0.98;
        pointer-events: none;
    }

    /* on a bright picture the glass field takes on the halo too, so its placeholder holds */
    :global(:root[data-picture]) .search :global(.input-field) {
        background-color: color-mix(in srgb, var(--veil) calc(var(--halo) * 100%), var(--helium-elevated-7));
    }

    :global(:root[data-picture]) .search :global(.input-field:is(:hover, :focus-within)) {
        background-color: color-mix(in srgb, var(--veil) calc(var(--halo) * 100%), var(--helium-elevated-10));
    }

    /* out of flow, so the bar and shortcuts never move; the side follows the column */
    .answer {
        position: absolute;
        top: calc(100% + 6px);
        display: inline-flex;
        align-items: center;
        gap: 5px;
        min-height: 0;
        padding: 4px 10px !important;
        border: none;
        border-radius: 999px;
        background: none !important;
        backdrop-filter: none !important;
        font: inherit;
        font-size: 14px;
        font-variant-numeric: tabular-nums;
        color: var(--secondary);
        cursor: pointer;
        transition:
            background-color calc(0.16s * var(--motion, 1)) var(--ease-out),
            color calc(0.16s * var(--motion, 1)) var(--ease-out);
    }

    .shell:not(.side) .answer {
        left: 50%;
        transform: translateX(-50%);
    }

    .shell.side .answer {
        inset-inline-start: 8px;
    }

    .answer:hover {
        background: var(--helium-elevated-10) !important;
        color: var(--primary);
    }

    .answer.copied {
        color: var(--primary);
    }

    .answer-check {
        display: grid;
        place-items: center;
        color: var(--helium-elevated);
    }

    .answer-check :global(svg) {
        width: 14px;
        height: 14px;
        stroke-width: 2.4;
    }

    /* bang autocomplete, unified Helium Prism glass surface */
    .bang-list {
        position: absolute;
        top: calc(100% + 8px);
        left: 0;
        right: 0;
        z-index: 5;
        margin: 0;
        padding: 6px;
        list-style: none;
        border-radius: 16px;
        transform-origin: top center;
        overflow-y: auto;
        overscroll-behavior: contain;
        contain: layout style;
    }

    .bang-list .active {
        background: var(--helium-elevated-10) !important;
        color: var(--primary);
    }

    .bang-icon {
        display: grid;
        place-items: center;
        flex-shrink: 0;
        width: 18px;
        height: 18px;
        color: var(--tertiary);
    }

    .place-fav {
        border-radius: 4px;
    }

    .bang-trigger {
        min-width: 64px;
        color: var(--secondary);
        font-variant-numeric: tabular-nums;
        unicode-bidi: isolate;
    }

    .bang-list .active .bang-trigger {
        color: var(--primary);
    }

    .bang-service {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }

    .places {
        text-align: start;
    }

    .place-title,
    .place-url {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        min-width: 0;
    }

    .place-url {
        flex: 1 1 0;
        color: var(--tertiary);
        font-size: 12px;
    }

    .place-kind {
        flex-shrink: 0;
        color: var(--tertiary);
        font-size: 12px;
    }

    .place-kind.is-tab {
        color: var(--helium-elevated);
        font-weight: 500;
    }

    .clear-button {
        position: absolute;
        top: calc(50% - 14px);
        inset-inline-end: 10px;
        display: grid;
        place-items: center;
        width: 28px;
        height: 28px;
        min-height: 0;
        padding: 0 !important;
        border: none;
        border-radius: 50%;
        background: none !important;
        backdrop-filter: none !important;
        color: var(--tertiary);
        cursor: pointer;
        transition:
            background-color calc(0.16s * var(--motion, 1)) var(--ease-out),
            color calc(0.16s * var(--motion, 1)) var(--ease-out),
            transform calc(0.16s * var(--motion, 1)) var(--ease-out);
    }

    .clear-button:hover {
        background: var(--helium-elevated-10) !important;
        color: var(--primary);
    }

    .clear-button:active {
        transform: scale(0.92);
    }

    .clear-button:focus-visible {
        outline: 2px solid var(--helium-elevated);
        outline-offset: -2px;
    }

    .clear-button :global(svg) {
        width: 14px;
        height: 14px;
        stroke-width: 2;
    }

    .engine-button {
        position: absolute;
        top: calc(50% - 14px);
        inset-inline-start: 11px;
        width: 28px;
        height: 28px;
        min-height: 0;
        padding: 0 !important;
        border: none;
        border-radius: 9px;
        background: none !important;
        /* it lies over the icon: glass would blur it */
        backdrop-filter: none !important;
        cursor: pointer;
        transition:
            background-color calc(0.16s * var(--motion, 1)) var(--ease-out),
            transform calc(0.16s * var(--motion, 1)) var(--ease-out);
    }

    .engine-button:active {
        transform: scale(0.92);
    }

    .engine-button:hover,
    .engine-button[aria-expanded="true"] {
        background: var(--helium-elevated-10) !important;
    }

    .engine-button:focus-visible {
        outline: 2px solid var(--helium-elevated);
        outline-offset: -2px;
    }

    .search-icon {
        position: relative;
        display: grid;
        place-items: center;
        width: 18px;
        height: 18px;
    }


    .service-name {
        max-width: 30vw;
        overflow: hidden;
        margin-inline-start: 8px;
        padding-inline-end: 10px;
        border-inline-end: 1px solid color-mix(in srgb, var(--secondary) 40%, transparent);
        color: var(--primary);
        font-size: 16px;
        line-height: 20px;
        white-space: nowrap;
        text-overflow: ellipsis;
    }

    .search :global(.keyword .input-accessory) {
        color: var(--helium-elevated);
    }

    .search :global(input[type="search"]::-webkit-search-decoration),
    .search :global(input[type="search"]::-webkit-search-cancel-button) {
        -webkit-appearance: none;
    }

    .corner {
        position: fixed;
        inset-inline-end: 20px;
        bottom: 20px;
        z-index: 3;
        display: flex;
        gap: var(--gap-1);
        opacity: 0.25;
        transition: opacity calc(0.22s * var(--motion, 1)) var(--ease-out);
    }

    .corner.quiet {
        opacity: 0.55;
    }

    @media (hover: none) {
        .corner:not(.idle) {
            opacity: 0.6;
        }
    }

    /* on a picture: clearer, on plates that take on the halo like the ones under the icons */
    :global(:root[data-picture]) .corner:not(.idle) {
        opacity: 0.8;
    }

    :global(:root[data-picture]) .corner :global(button) {
        color: var(--primary);
        background: color-mix(in srgb, var(--veil) calc(var(--halo) * 100%), var(--helium-elevated-10));
    }

    .corner:not(.idle):is(:hover, :focus-within, .open) {
        opacity: 1 !important;
    }

    .corner.idle,
    .corner.idle:hover {
        opacity: 0;
        pointer-events: none;
    }

    .gear {
        transition: transform calc(0.32s * var(--motion, 1)) var(--ease-out);
    }

    .gear.turned {
        transform: rotate(60deg);
    }

    @media (prefers-reduced-motion: reduce) {
        .shell .below,
        .datetime,
        .corner,
        .shell.idle .below,
        .datetime.idle,
        .corner.idle,
        .gear {
            transition: none;
        }
    }

    .corner-icon {
        display: grid;
        place-items: center;
    }

    .corner :global(svg) {
        width: 18px;
        height: 18px;
    }
</style>

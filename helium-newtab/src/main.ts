import { mount } from "svelte";
import "@fontsource-variable/instrument-sans";
import "@imput/helium-prism/styles.css";
import "./lock.css";
import "./lock";
import "./pointer";
import App from "./App.svelte";
import { initI18n, needsLocaleLoad } from "./i18n";
import { applyCachedBrowserTheme } from "./theme";
import { applyCachedFavicon } from "./brand/customBrand.svelte";
import { reopenForFocus } from "./focus";

applyCachedBrowserTheme();
applyCachedFavicon();

if (!reopenForFocus()) {
    const start = () => mount(App, { target: document.getElementById("app")! });
    if (needsLocaleLoad()) void initI18n().then(start);
    else start();
}

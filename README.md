<div align="center">

<img src="previews/icon.png" width="112" alt="Shimmer Tab icon">

# Shimmer Tab

A new tab page for the [Helium](https://helium.computer) browser, built with Helium's own UI kit, [Prism](https://github.com/imputnet/helium-prism).

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/acgnlhjcipkagocfggidelbghodlddmm?style=flat-square&label=Chrome%20Web%20Store&color=4285f4)](https://chromewebstore.google.com/detail/acgnlhjcipkagocfggidelbghodlddmm)
[![Release](https://img.shields.io/github/v/release/dmitthedazed/shimmer-tab?style=flat-square&color=8ab4f8)](https://github.com/dmitthedazed/shimmer-tab/releases/latest)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-lightgrey?style=flat-square)](LICENSE)

<a href="https://chromewebstore.google.com/detail/acgnlhjcipkagocfggidelbghodlddmm"><img src="previews/chrome-web-store-border.png" alt="Available in the Chrome Web Store" width="206"></a>

or **[try it in the browser](https://dmitthedazed.github.io/shimmer-tab/)**

<img src="previews/hero.webp" alt="One new tab page in slanted stripes, each in its own theme">

</div>

## Features

- **Wallpapers.** Prism's animated shimmer, a starfield that moves with the cursor, a sky that follows your city's weather and time of day, or your own pictures, GIFs and videos. Change them each tab, hourly, daily or never. Move and resize a picture so a phone wallpaper fits too, blur it or dim it.
- **Themes.** Fourteen palettes, from Nord and Dracula to Catppuccin, with a plain White and a pure Black for OLED screens. Or take the colors from your picture or from the browser's own theme.
- **Search with bangs.** `!yt lofi` or `cats !w`, with autocomplete from Helium's own catalog and bangs of your own. Start typing anywhere on the page. Math and unit conversions are answered in place. Search through open tabs, bookmarks and history is optional and stays on your device.
- **Shortcuts.** Vector logos for about 600 services and the site's own icon for the rest, all the same size to the eye. Put them on tiles, paint them one color, upload your own, or show folders as tabs.
- **Around the search bar.** Date and time, weather with the next hours and days, most visited and recently closed. Each has its own switch.
- **Your browser's logo.** Helium, Brave, Chrome, Chromium, Edge or your own picture, with a matching tab icon. Next to it: a greeting, a clock or the browser's name.
- **Layout.** Nine positions on the page, and a focus mode with only the logo and search.
- **Effects.** Speed, Balanced or Beauty, with animations from 0.5× to 2×. If a slow device struggles, Shimmer Tab switches to Speed on its own and tells you.
- **Undo** for removed pictures, shortcuts and folders, and for a reset. Settings export to a file.
- **Snow** around New Year, from 20 December to 8 January. It settles on the search bar and the cursor sweeps it off.

No account, no analytics, no server of its own. See the [privacy policy](PRIVACY.md).

<table>
  <tr>
    <td width="50%"><b>Wallpapers</b><br><img src="previews/clips/wallpapers.webp" alt="Switching from the starfield to the shimmer and to the sky"></td>
    <td width="50%"><b>Weather for the next days</b><br><img src="previews/clips/weather.webp" alt="Opening the forecast over an evening sky, then the sky turning to night"></td>
  </tr>
  <tr>
    <td><b>Bangs and quick answers</b><br><img src="previews/clips/bangs.webp" alt="Typing !y, picking YouTube, then converting 12 km to miles"></td>
    <td><b>Icons on tiles or in one color</b><br><img src="previews/clips/icons.webp" alt="Putting the icons on tiles, then painting them red, amber, green and purple"></td>
  </tr>
  <tr>
    <td><b>Nine positions</b><br><img src="previews/clips/layout.webp" alt="Moving the page to the corners from the settings"></td>
    <td><b>Focus mode</b><br><img src="previews/clips/focus.webp" alt="Focus mode leaves only the logo and search"></td>
  </tr>
  <tr>
    <td><b>Your pictures, your colors</b><br><img src="previews/clips/pictures.webp" alt="Switching between three pictures while the page takes its colors from each"></td>
    <td><b>Fourteen themes</b><br><img src="previews/clips/themes.webp" alt="Going through the themes in the settings"></td>
  </tr>
</table>

<p align="center">
  <img src="previews/settings.webp" alt="Three pages of the settings, each in its own theme">
</p>

## Install

Get it from the [Chrome Web Store](https://chromewebstore.google.com/detail/acgnlhjcipkagocfggidelbghodlddmm).

Or without an extension: set <https://dmitthedazed.github.io/shimmer-tab/> as your home or new tab page. Settings stay in that browser. Browser colors, most visited, sites' own icons, suggestions and the search over tabs, bookmarks and history need the extension.

> [!NOTE]
> For **Browser colors**, also turn on **Allow access to file URLs** in the extension's details. Chromium doesn't give extensions the theme, so Shimmer Tab reads it from the policy files in `/etc/chromium/policies/`.

<details>
<summary>Build from source</summary>

```sh
cd helium-newtab
pnpm install
pnpm build
```

Open `helium://extensions`, turn on **Developer mode**, click **Load unpacked** and pick `helium-newtab/dist`.

Other scripts:

| Command | |
| --- | --- |
| `pnpm icons:refresh` | Update the vector logo list from svgl |
| `pnpm bangs:refresh` | Update the bundled bang catalog |
| `pnpm pages` | Build the web version into `gh-pages` (`--push` to publish) |
| `scripts/record-clips.sh` | Record this README's clips with a headless Helium (needs a GPU and Pillow). Add `hero` or `settings` for the two big pictures |

Publishing a GitHub release attaches the extension zip and refreshes the web version.

</details>

<details>
<summary>How icons work</summary>

Best first:

1. Vector logos from [svgl](https://svgl.app) with light and dark variants.
2. The site's own high-res icons: web app manifest, apple-touch-icon, SVG favicon or a sized `<link rel="icon">`.
3. A colored letter.

Each icon is measured on a canvas and scaled by area, so round, square and wide logos look the same size. Reading other sites' icons needs the optional access to all websites.

</details>

## Translations

Every string is in [`helium-newtab/src/locales/en.json`](helium-newtab/src/locales/en.json), translated on [Crowdin](https://crowdin.com). The page follows the browser's language, or the one picked in the settings.

## Credits

- [Helium Prism](https://github.com/imputnet/helium-prism) (GPL-3.0) for the UI components
- Starfield after [ErrorZeros' Helium New Tab](https://github.com/ErrorZeros/Helium-New-Tab-by-ErrorZeros)
- Bang resolver from [exsesx/helium-new-tab](https://github.com/exsesx/helium-new-tab) (MIT)
- Browser logos, theme palettes and several ideas from [Glint Tab](https://github.com/white-wolf-err/glint-tab) by white-wolf-err (GPL-3.0)
- Search over tabs, bookmarks and history by [youssbm](https://github.com/youssbm), with matching from [Float](https://github.com/youssbm/float) (MIT)
- Height of the layout, black and white colors, the OLED theme and lighter moving wallpapers: ideas by [u/the_rs43](https://www.reddit.com/user/the_rs43/)
- Video wallpapers, resizing pictures and readable text on bright ones: ideas by [u/error-zeros](https://www.reddit.com/user/error-zeros/)
- Bang catalog by Kagi Search and imput (MIT)
- Logos via [svgl](https://svgl.app), trademarks of their owners
- Weather by [Open-Meteo](https://open-meteo.com), sky rendered with [Atmosphere](https://github.com/takustaqu/atmosphere) (MIT)

License texts for the MIT parts are in [`licenses/`](licenses).

Not affiliated with imput or the Helium project.

## License

GPL-3.0, since the extension bundles Helium Prism.

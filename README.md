<div align="center">

<img src="previews/icon.png" width="112" alt="Shimmer Tab icon">

# Shimmer Tab

A new tab page for the [Helium](https://helium.computer) browser, built with Helium's own UI kit, [Prism](https://github.com/imputnet/helium-prism).

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/acgnlhjcipkagocfggidelbghodlddmm?style=flat-square&label=Chrome%20Web%20Store&color=4285f4)](https://chromewebstore.google.com/detail/acgnlhjcipkagocfggidelbghodlddmm)
[![Release](https://img.shields.io/github/v/release/dmitthedazed/shimmer-tab?style=flat-square&color=8ab4f8)](https://github.com/dmitthedazed/shimmer-tab/releases/latest)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-lightgrey?style=flat-square)](LICENSE)

<a href="https://chromewebstore.google.com/detail/acgnlhjcipkagocfggidelbghodlddmm"><img src="previews/chrome-web-store-border.png" alt="Available in the Chrome Web Store" width="206"></a>

or **[try it in the browser](https://dmitthedazed.github.io/shimmer-tab/)**

<img src="previews/gifs/warp.gif" alt="Opening a tab on the starfield: dropping out of hyperspace">

</div>

## Features

- **Wallpapers.** Prism's animated shimmer, a starfield with cursor parallax, a live sky that follows your city's weather and time of day, or your own pictures, GIFs and videos: change them each tab, hourly, daily or never, with a soft fade between them. Move and resize a picture so a phone wallpaper fits too, blur and dim it, or let the page take its colors from it.
- **Search with bangs.** `!yt lofi`, `cats !w`, with autocomplete from Helium's own catalog. Start typing anywhere on the page. Add your own bangs, switch the engine from the search icon, and optionally find open tabs, bookmarks and history or start every new tab in the search bar.
- **Shortcuts with sharp icons.** Vector logos for about 600 services, the site's own app icon for the rest, all optically the same size. Containers, one-colour tint, names on or off, drag to reorder. Upload, paste or drop your own icon, let long names take two lines, or turn folders into tabs above the shortcuts.
- **Widgets.** Most visited, recently closed, date and time, weather with the next hours and days, and quick answers for math and unit conversions in the search bar.
- **Greetings** for the time of day and a few holidays, from your local clock only. Around New Year (20 December to 8 January) light snow falls over the page (not over the stars or the weather) and settles on the search bar, where the cursor sweeps it off, with a switch in Settings → Layout and effects.
- **Focus mode** with just the logo and search.
- **Layout** centered or along either edge, at the top, in the middle or at the bottom.
- **Your browser's logo**: Helium, Brave, Chrome, Chromium, Edge or your own picture, with a matching tab icon.
- **Themes.** Fourteen ready palettes, from Nord and Dracula to Catppuccin, with a plain White and a pure Black for OLED screens that the moving wallpapers follow.
- **Browser colors** from Helium's theme, expanded into a full Material palette.
- **Effects.** Speed, Balanced or Beauty. If a slow device struggles, Shimmer Tab switches to Speed on its own and tells you.
- **Animation speed** from 0.5× to 2×: menus, the intro and the moving wallpapers follow it. Play intro shows the entrance again.
- **Short settings.** The look and what's on the page up front, the details of each thing one tap away.
- **Undo** for removed pictures, shortcuts and folders, and for a reset.
- Light and dark settings in Prism style, with export and import.

No account, no analytics, no server of its own. See the [privacy policy](PRIVACY.md).

<table>
  <tr>
    <td width="50%"><b>Wallpapers that flow into each other</b><br><img src="previews/gifs/wallpapers.gif" alt="Switching between the starfield and the shimmer"></td>
    <td width="50%"><b>A live sky for the weather</b><br><img src="previews/gifs/weather.gif" alt="The weather wallpaper going from clear to rain, snow, fog and night"></td>
  </tr>
  <tr>
    <td><b>Bangs with autocomplete</b><br><img src="previews/gifs/bangs.gif" alt="Typing !y, picking YouTube, then !g for GitHub"></td>
    <td><b>Tiles, one color, names</b><br><img src="previews/gifs/icons.gif" alt="Icons on tiles, one color for all icons and names on or off"></td>
  </tr>
  <tr>
    <td><b>Left, center or right</b><br><img src="previews/gifs/layout.gif" alt="Moving the page to the left and right, then switching the logo text"></td>
    <td><b>Focus mode</b><br><img src="previews/gifs/focus.gif" alt="Weather details, then focus mode leaves only the search"></td>
  </tr>
  <tr>
    <td><b>Your pictures, your colors</b><br><img src="previews/gifs/pictures.gif" alt="Switching between three pictures, then the page takes its colors from the picture"></td>
    <td><b>Speed, Balanced or Beauty</b><br><img src="previews/gifs/effects.gif" alt="Effects going from Speed to Beauty and back"></td>
  </tr>
</table>

<p align="center">
  <img src="previews/settings.png" alt="Settings in light and dark">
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
| `scripts/record-clips.sh` | Record the preview clips with a headless Helium (needs ffmpeg and a GPU) |
| `scripts/clips-to-gifs.sh` | Turn the clips into the README GIFs |
| `scripts/settings-shots.sh` | Retake the settings picture |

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

Every string is in [`helium-newtab/src/locales/en.json`](helium-newtab/src/locales/en.json), translated on [Crowdin](https://crowdin.com). The page follows the browser's language.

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

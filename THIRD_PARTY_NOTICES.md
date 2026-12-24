# Third-Party Notices

This file documents the third-party browser logo assets added for multi-browser logo presets
(Helium, Brave, Brave Origin, Google Chrome, Chromium, and Microsoft Edge),
browser auto-detection, dynamic tab favicons, and custom logo/favicon image upload support.

This project remains licensed under the **GNU General Public License v3.0** (`LICENSE`), matching
upstream [Shimmer Tab](https://github.com/dmitthedazed/shimmer-tab) and `@imput/helium-prism` (`GPL-3.0-only`).
Existing and added third-party license texts are preserved under `licenses/`:

- `licenses/atmosphere-MIT.txt` — `@takustaqu/atmosphere`
- `licenses/bangs-MIT.txt` — Kagi / Helium bangs data
- `licenses/float-MIT.txt` — [Float](https://github.com/youssbm/float), text matching in `helium-newtab/src/fuzzy.ts`
- `licenses/helium-new-tab-MIT.txt` — `helium-new-tab` (third-party artwork excluded)
- `licenses/simple-icons-CC0-1.0.txt` — Simple Icons repository license (see trademark disclaimer below)
- `licenses/svgl-MIT.txt` — SVGL dataset license (`Copyright (c) 2022 Pablo Hdez`)
- `licenses/edge-logo-MIT.txt` — Microsoft Edge logo Expat/MIT notice (`Copyright (c) Microsoft Corporation`)
- `licenses/CC-BY-2.5.txt` — Creative Commons Attribution 2.5 Generic (<https://creativecommons.org/licenses/by/2.5/>)

---

## Bundled Browser Logo Assets

All built-in browser SVG geometries are bundled locally inside `helium-newtab/src/brand/brandIcons.ts`
(no runtime icon fetches, no `<script>`, no external references).

Under **GPL-3.0 §7(e)**, no trademark rights are granted by this repository's software license.
Upstream icon dataset licenses (`simple-icons` CC0-1.0, `svgl` MIT) cover the vector file collections
themselves — **not** the underlying brand trademarks. All browser names and marks belong to their
respective owners and are included solely for **nominative identification** (allowing users to choose
the mark of the browser they run). Shimmer Tab is **not affiliated with, sponsored by, or endorsed by**
any browser vendor listed below.

| ID | Browser | Monochrome Source | Color Source | License & Trademark Owner / Guidelines |
| --- | --- | --- | --- | --- |
| `helium` | Helium | `@imput/helium-prism` (`HeliumLogo`) & `helium-newtab/public/favicon.svg` | Derived from `helium-newtab/icon/icon.svg` (white mark on `#3450d1` plate) | Code: GPL-3.0 (`imputnet/helium`, `helium-prism` `GPL-3.0-only`). Brand/mark: Helium (`helium.computer`); non-free assets kept separate upstream. |
| `brave` | Brave | [Simple Icons `brave.svg`](https://raw.githubusercontent.com/simple-icons/simple-icons/develop/icons/brave.svg) (CC0-1.0) | [SVGL `brave.svg`](https://svgl.app/library/brave.svg) (MIT) | Trademark of Brave Software, Inc. (`brave-core` code is MPL-2.0, excluding marks). Guidelines: <https://brave.com/brave-branding-assets> |
| `brave-origin` | Brave Origin | Solid lion shield matching `brave-origin-icons_svgs/brave-mono-*.png` & [Simple Icons `brave.svg`](https://raw.githubusercontent.com/simple-icons/simple-icons/develop/icons/brave.svg) (CC0-1.0) | Obsidian shield variant derived from [SVGL `brave.svg`](https://svgl.app/library/brave.svg) (MIT) | Trademark of Brave Software, Inc. Product page: <https://brave.com/origin/> |
| `chrome` | Google Chrome | [Simple Icons `googlechrome.svg`](https://raw.githubusercontent.com/simple-icons/simple-icons/develop/icons/googlechrome.svg) (CC0-1.0) | Existing `helium-newtab/src/ChromeLogo.svelte` & [SVGL `chrome.svg`](https://svgl.app/library/chrome.svg) (MIT) | Wikimedia notes PD threshold / trademarked (`Google_Chrome_icon_(February_2022).svg`). Trademark of Google LLC. Guidelines: <https://partnermarketinghub.withgoogle.com/brands/chrome> |
| `chromium` | Chromium | Classic 3-sector silhouette (matches `googlechrome.svg`) | [SVGL `chromium.svg`](https://svgl.app/library/chromium.svg) & [Wikimedia `Chromium_Logo.svg`](https://commons.wikimedia.org/wiki/File:Chromium_Logo.svg) | **CC-BY-2.5** (<https://creativecommons.org/licenses/by/2.5/>; `licenses/CC-BY-2.5.txt`). Portions are reproduced from work created and shared by Google and used according to terms described in the Creative Commons 2.5 Attribution License (no vector modifications made). Chromium source is BSD-3-Clause; trademark of Google LLC (`chromium.org`). |
| `edge` | Microsoft Edge | [Simple Icons `microsoftedge.svg` (v12.0.0)](https://raw.githubusercontent.com/simple-icons/simple-icons/12.0.0/icons/microsoftedge.svg) (CC0-1.0) | [SVGL `edge.svg`](https://svgl.app/library/edge.svg) / [Wikimedia `Microsoft_Edge_logo_(2019).svg`](https://commons.wikimedia.org/wiki/File:Microsoft_Edge_logo_(2019).svg) | **Expat/MIT License** (`Copyright (c) Microsoft Corporation`, `licenses/edge-logo-MIT.txt`). Trademark of Microsoft Corporation. Guidelines: <https://www.microsoft.com/en-us/legal/intellectualproperty/trademarks> |

The Ecosia and Startpage marks in `helium-newtab/src/EngineIcon.svelte` are from Simple Icons (CC0-1.0); trademarks of Ecosia GmbH and Startpage B.V.

### Upstream Icon Collections
- **Simple Icons** — <https://github.com/simple-icons/simple-icons> — CC0-1.0 Universal (`licenses/simple-icons-CC0-1.0.txt`). See Simple Icons' `DISCLAIMER.md` regarding trademarks and brand guidelines.
- **SVGL** — <https://github.com/pheralb/svgl> — MIT License (`licenses/svgl-MIT.txt`; individual logos remain owned by their respective brands).

## Theme Palettes

`helium-newtab/src/themes.json` comes from [Glint Tab](https://github.com/white-wolf-err/glint-tab) (GPL-3.0). Its colors
follow the palettes of Catppuccin, Dracula, Everforest, Gruvbox, Kanagawa, Nord, One Dark, Rosé Pine, Solarized and
Tokyo Night, whose names belong to their projects.

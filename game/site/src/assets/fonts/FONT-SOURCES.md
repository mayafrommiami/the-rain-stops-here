# Local font sources

All fonts are bundled locally in this directory. The game does not request fonts from a runtime font service or CDN. Each face is embedded in `site/src/styles.css` as a base64 WOFF2 data URI, and the single-file offline build inlines that stylesheet, so the lettering renders the same on macOS, Windows, Linux and Android.

| Family | Source | Files | Licence / note |
|---|---|---|---|
| Trattatello | macOS system font `/System/Library/Fonts/Supplemental/Trattatello.ttf`, subset to Latin + punctuation and converted to WOFF2 | `trattatello-latin-400-normal.woff2` | Apple system typeface, bundled at the project owner's request; see `trattatello-SOURCE.txt` (not SIL OFL) |
| Shantell Sans | `@fontsource/shantell-sans` 5.3.1 (Google Fonts, by Shantell Martin and Arrow Type) | Latin 400, 500, 600, 700, 800 WOFF2 | `shantell-sans-OFL.txt` (SIL Open Font Licence 1.1) |

Trattatello is the original title lettering of The Rain Stops Here: it is used only for the title screen and the loading screen. Shantell Sans, an artist-drawn hand made for reading, is the menu and UI face for everything else: headings, buttons, tabs, tickets, body copy, labels, keycaps, film captions and the painted signs in the world.

Source files for the type review live at `/Users/maya/Desktop/TRSH-font-review-2026-12-24/fonts/files/`. The Trattatello subset was produced with `fontTools.subset` (unicodes U+0020-007E, U+00A0-00FF, U+2010-2027, U+2030-205E, U+2190-2193, U+00D7, U+2022, U+2026; `--layout-features='*' --flavor=woff2`).

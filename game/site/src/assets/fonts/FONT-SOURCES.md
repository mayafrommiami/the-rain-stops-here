# Local font sources

All fonts are bundled locally in this directory. The game does not request fonts from a runtime font service or CDN. Each face is embedded in `site/src/styles.css` as a base64 WOFF2 data URI, and the single-file offline build inlines that stylesheet, so the lettering renders the same on macOS, Windows, Linux and Android.

| Family | Source | Files | Licence / note |
|---|---|---|---|
| Trattatello | macOS system font `/System/Library/Fonts/Supplemental/Trattatello.ttf`, subset to Latin + punctuation and converted to WOFF2 | `trattatello-latin-400-normal.woff2` | Apple system typeface, bundled at the project owner's request; see `trattatello-SOURCE.txt` (not SIL OFL) |
| Kalam | `@fontsource/kalam` (the Fontsource build of the Google Fonts release; typeface by Indian Type Foundry) | `kalam-latin-400-normal.woff2`, `kalam-latin-700-normal.woff2` (Latin 400 and 700) | `kalam-OFL.txt` (SIL Open Font Licence 1.1) |

Trattatello is the original title lettering of The Rain Stops Here: it is used only for the title screen and the loading screen. Kalam, a warm handwritten face drawn for reading, is the menu and UI face for everything else: headings, buttons, tabs, tickets, body copy, labels, keycaps, film captions and the painted signs in the world. Kalam was picked by the project owner from ten handwritten candidates on 2026-12-24. Only these two families are bundled: the other nine candidates (Klee One, Mali, Neucha, Patrick Hand, Gochi Hand, Playpen Sans, Sriracha, Grandstander, Handlee) are not part of the game or its offline build; their review copies stay outside the repo in `~/Desktop/TRSH-font-options-2026-12-25/fonts/`.

The Trattatello subset was produced with `fontTools.subset` (unicodes U+0020-007E, U+00A0-00FF, U+2010-2027, U+2030-205E, U+2190-2193, U+00D7, U+2022, U+2026; `--layout-features='*' --flavor=woff2`).

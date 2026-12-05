# InkJoy Muse 10 page: apov reskin + 中文/English

Date: 2026-12-01 · Size: small change · Status: awaiting approval

## Intent

The InkJoy entry in apov.sg/catalog opens the existing Spectra 6 simulator directly. It should read as a page of that site, but the simulator itself barely changes. Catalog entries don't need to share one format, so the simulator keeps its own layout. Only the surface changes.

## Goals

- Looks like apov: same header, type, colours, buttons and stage as the catalog and product pages.
- 中文 / English switch like every apov page. English is the default, and the choice syncs with the catalog.
- Product identity is InkJoy Muse 10-inch.

## Non-goals

- No change to physics, refresh modes, image library, controls or their order.
- No layout restructure: three columns, everything on one screen, no page scroll.
- No other products (Pico etc.), no 3D real-world scenes (separate project), no deployment.

## Anti-goals

- Looking like a different site bolted onto the catalog.
- A language switch that leaves untranslated leftovers.

## Approaches (language mechanism)

- **A. apov's own pattern (chosen).** English in the HTML, Chinese in `data-zh` attributes, swapped in place. Strings built in JS come from a small `{en, zh}` table. The choice is stored under apov's `catalog-language` localStorage key, so it matches the catalog when served from apov.sg.
- B. One JS dictionary for everything, keyed by id. It's more uniform but diverges from the site's pattern and touches more markup.
- C. Two copies of the page. Ruled out because every future change would have to be made twice.

## Decisions

**Header (new, compact ~56 px so the one-screen layout still fits)**
- Left: **Catalog** by apov (bold black + #777 regular, Inter 450, -0.8px tracking), links to `https://apov.sg/catalog/`.
- Right: `中文 / English` switch (12px, muted, active one bold #171717) and a ✕ that also goes back to the catalog.
- 1px #e4e7e9 rule under it.

**Visual tokens** (taken from apov's CSS)
- Background #fff; panels #fff. Text #171717; muted #646b70; lines #e4e7e9; 3D/stage grey #edf0f2; focus outline 2px #526449.
- Font: Inter (Google Fonts, falls back to system). Chinese text falls back to PingFang SC.
- Dark mode removed (apov has none).

**Controls**
- Segmented options (refresh mode, view, speed, colour count, 3D environment): separate rounded pills (24px radius, 12px text). Selected = 1px #aeb7bd border on #f3f5f5, as on apov's option buttons.
- Play / Replay: black pill (#171717, white text, hover #353535).
- Image thumbnails: 4px radius; current one gets a #171717 outline instead of blue.
- Sliders: accent #171717.
- 3D canvas: #edf0f2 stage, 4px radius.
- Section headings (真实照片 etc.): 12px muted, no letter-spaced caps.

**Identity**
- Left column title: **Muse 10-inch** InkJoy, with "Refresh simulator / 刷新模拟器" under it.
- Panel text: "1200×1600, 13.3-inch, ~150 ppi" becomes Muse 10's "1200×1600, 10-inch, 200 ppi". This is text only; no code uses the ppi.

**English**
- Translate every visible string: labels, buttons, tooltips, aria labels, legends, captions, image titles and credits, the "about" notes and 3D loading/error messages.
- README's "UI text in Chinese only" convention becomes "UI is bilingual (中文/English)".

## Left to the builder

- Exact spacing and sizes inside the three columns, as long as nothing overflows at common laptop sizes.
- Canvas-drawn colours (waveform, cross-section): only adjust if they clash with the white background.
- English wording, kept short so the pills don't wrap.

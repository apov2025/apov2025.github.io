# InkJoy apov Reskin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `simulator/index.html` look like an apov.sg catalog page for InkJoy Muse 10-inch, with a 中文/English switch, without changing layout or behaviour.

**Architecture:** CSS token swap plus a compact apov header. Language uses apov's pattern: English in markup, Chinese in `data-zh` / `data-zh-title` / `data-zh-aria-label` attributes swapped in place. JS-built strings resolve through `tr(en, zh)` at render time, and the language is persisted under `catalog-language`.

**Tech Stack:** static HTML/CSS/JS, no build. three.js r149 (unchanged). Inter via Google Fonts.

**Spec:** `docs/specs/2026-12-01-inkjoy-apov-reskin-design.md`

## Global Constraints

- Colours: bg/panels `#fff`, text `#171717`, muted `#646b70`, lines `#e4e7e9`, stage `#edf0f2`, focus `2px #526449`, pressed pill `1px #aeb7bd` on `#f3f5f5`, black pill `#171717` / hover `#353535`.
- Font: `"Inter Variable", Inter, -apple-system, "PingFang SC", "Helvetica Neue", sans-serif`.
- Language key: `localStorage['catalog-language']`, values `'en'` (default) or `'zh-CN'`. Every storage access is in try/catch.
- No change to physics, controls, their order, or the 3-column one-screen layout. No dark mode.
- No test framework exists and none is added. Each task is verified in the browser preview (`simulator` launch config, port 8765).

## Review Focus

1. Language switched mid-refresh: phase label, clock, legend, selected-pixel text and waveform captions update on the next frame without restarting the refresh.
2. Image thumbnails' hover titles and aria labels follow the language, including user-uploaded images.
3. Long English labels push the transport row or settings past one screen at 1280×800. Pills must wrap, not overflow.
4. 3D view loading/error message follows the language when switched while showing.
5. Storage blocked (private mode): page still loads in English and the switch still works for the session.

---

### Task 1: apov header and visual restyle

**Files:** Modify `simulator/index.html` (`<head>`, `<style>`, top of `<body>`)

- [ ] Add the Google Fonts Inter link. Replace `:root` tokens with the Global Constraints colours (keep `--mat`, `--frame`) and add `--stage:#edf0f2`, `--soft:#f3f5f5`, `--pill:#aeb7bd`, `--focus:#526449`. Delete both `prefers-color-scheme: dark` blocks and the matchMedia listener at the end of the script.
- [ ] Add `<header class="site-header">` before `<main>`: `<a class="site-title" href="https://apov.sg/catalog/"><strong>Catalog</strong> <span>by apov</span></a>` on the left, and on the right a `.language-switch` (two `button[data-language]` with `aria-pressed`, `/` between) plus `<a class="close-button" href="https://apov.sg/catalog/">✕</a>`. Header height `--hdr: 56px`, 1px bottom line. `main` height becomes `calc(100vh - var(--hdr))`.
- [ ] Restyle: `.seg` becomes a wrapping row of separate pills (gap 4px, radius 24px, 12px text, pressed = `--pill` border on `--soft`). `.btn` becomes a black pill. Current thumb gets a `#171717` border. `h2` is 12px/500 muted with no tracking. `#three` gets a `--stage` background. Range `accent-color:#171717`. `details` summary is underlined ink. Canvas text font uses Inter.
- [ ] Verify: at 1440×900 and 1280×800, `document.documentElement.scrollHeight <= innerHeight`, no column scrolls horizontally, and a screenshot reads as apov.

### Task 2: Language switch and static strings

**Files:** Modify `simulator/index.html` (markup + new i18n block at the top of the script)

**Produces:** `let LANG`; `tr(en: string, zh: string): string`; `nm(pair: {en, zh} | string): string`; `applyLanguage(lang: 'en'|'zh-CN'): void` which swaps `[data-zh]` innerHTML, `[data-zh-title]` title and `[data-zh-aria-label]` aria-label (English originals cached on first run), sets `<html lang>` and `<title>`, updates `aria-pressed`, stores the choice, and calls `onLanguage` hooks (`langHooks: Array<() => void>`).

- [ ] Rewrite every static visible string, `title`, `aria-label` in markup to English, with the existing Chinese moved to the matching `data-zh*` attribute (all of lines 126–261, including all `<details>` paragraphs).
- [ ] Page titles: `Muse 10-inch Refresh Simulator — Catalog by apov` / `Muse 10-inch 刷新模拟器 — Catalog by apov`.
- [ ] Wire the header buttons. On load read the stored language (default `'en'`) and call `applyLanguage` before `init` builds thumbnails.
- [ ] Verify: in English, a browser check over the body finds no CJK characters in visible text or `title`/`aria-label`/`alt`, except the `中文` button and in-image poster art. Switching to 中文 restores the original Chinese strings exactly.

### Task 3: JS-built strings

**Files:** Modify `simulator/index.html` (script), `simulator/scene3d.js`, `simulator/photos.js`

**Consumes:** `tr`, `nm`, `langHooks` from Task 2.

- [ ] Turn into `{en, zh}` pairs, resolved with `nm()` where shown: `FULL_PHASES` and `PROFILES` phase names, `STATE_NAMES`, `NAME6`, `makePalette` names, ad/hard/test image names, upload name `Uploaded image / 上传的图片`. Photo credits: `p.label + ' · Photo ' + author` / `' · 摄影 '`.
- [ ] Use `tr()` in `render()` (phase, `Selected pixel:` / `Waiting` / `Done` / `Idle`, ` s` / ` 秒`, Play/Pause), `drawWave` canvas captions (add `LANG` to `waveKey`), `selinfo`, `patchInfo`, `compv` (split out `envText()`), and the legend builder.
- [ ] `addImage` stores `{en, zh}` title on each button. A lang hook re-applies `title` and `aria-label` (`Show: ` / `换成：`), rebuilds the legend, refreshes `compv`, and sets `state.dirty = true`.
- [ ] `photos.js`: add `en` (and `authorEn` for art) to each entry. `scene3d.js`: loading/error messages through `window.tr`, plus `Scene3D.setLanguage()` that re-renders a visible message, registered as a lang hook.
- [ ] Verify: run the Task 2 CJK check with each view (screen, both, scene, patch, 3D) selected and mid-refresh. Switch language mid-refresh: the refresh continues and labels change.

### Task 4: Identity and docs

**Files:** Modify `simulator/index.html`, `README.md`

- [ ] Left column: `<h1><strong>Muse 10-inch</strong> <span>InkJoy</span></h1>` with sub `Refresh simulator · click an image to start` / `刷新模拟器 · 点一张图开始换图`.
- [ ] Panel paragraph: 1200×1600 equals InkJoy Muse 10-inch's Spectra 6 panel, 10-inch at 200 ppi (zh equivalent).
- [ ] README: the launch.json note now says the path is relative. The UI convention becomes bilingual (English default, shared `catalog-language`). Add the apov look to the conventions list.
- [ ] Verify: final screenshots in both languages, plus 3D view and console clean.

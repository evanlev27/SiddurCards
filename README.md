# SiddurCards

A mobile-first, offline-capable PWA for learning Siddur Hebrew with flashcards. Prayer texts and translations come from Sefaria's Metsudah Siddur; scheduling is SM-2 spaced repetition. Progress lives in IndexedDB on your device (no account, no server).

Features: Shacharit / Mincha / Ma'ariv / Berachot decks, phrase and vocabulary cards, a **Shuffle ⇄ Siddur order toggle inside every study session**, niqqud on/off, HE→EN / EN→HE, text-to-speech (browser `speechSynthesis`), a daily streak with a 7-day strip, JSON backup/restore, and import of your own Quizlet decks.

## Prerequisites

- Node.js LTS (the app uses Vite 8, React 19, Tailwind v4, TypeScript).
- **This machine:** Node is at `C:\Users\e489555\tools\node` (not on PATH). In Git Bash: `export PATH="/c/Users/e489555/tools/node:$PATH"`. Behind the corporate proxy npm/Node need the Windows certificate store: `export NODE_USE_SYSTEM_CA=1` (required for `npm install`, `npm run build:data`, and Playwright browser downloads).

## Commands

```bash
npm install
npm run dev                 # dev server
npm test                    # vitest (TZ forced to America/New_York)
npm run build               # tsc -b && vite build -> dist/
npm run preview             # serve dist/ locally
npm run smoke               # headless e2e at 390px (run `npm run build` first)
npm run build:data          # regenerate src/data/** from Sefaria (data is committed; only needed to refresh)
npm run generate-pwa-assets # regenerate public/icons/* from public/icons/logo.svg
```

`npm run smoke` starts and stops `vite preview` itself. It tries Microsoft Edge first and falls back to Playwright's bundled headless Chromium (`npx playwright-core install chromium-headless-shell`); on managed machines Edge may refuse remote debugging by policy.

## Editing the decks

- `scripts/deck_config.ts` lists services, decks and prayers (Sefaria refs, labels, slugs). Deck ids are used by the UI and by the vocab seed.
- `scripts/vocab_seed.json` holds hand-written vocabulary cards. `prayer` is the default prayer label; `prayerByDeck` overrides it per deck; `decks` lists where the card appears. Vocab cards share an id across decks, so their progress is shared.
- Run `npm run build:data` (responses are cached in `scripts/.cache/`), then commit `src/data/`.

## Importing your own cards

Settings → Import deck accepts a file or pasted text:

- **Quizlet:** open the set → ⋯ → Export → copy the text (term and definition separated by a tab, one card per line), or save as `.txt`. The Hebrew column is auto-detected; use "Swap columns" if it guessed wrong.
- **CSV / semicolon-separated:** two columns, optional header row (`term,definition`).
- **JSON:** `{ "name": "My deck", "cards": [{ "he": "שָׁלוֹם", "en": "peace" }] }` or just the array of cards.

## Install on iPhone (iOS Safari)

Service workers (offline mode) need **HTTPS** — `localhost` is the only exception, so a phone needs a real HTTPS URL. Deploy the contents of `dist/` to any free static host:

- **GitHub Pages (set up):** `.github/workflows/deploy.yml` tests, builds with the repo name as base path, adds `404.html` for deep links, and publishes on every push to `main`. In the repo: Settings → Pages → Source: **GitHub Actions**. The app is then at `https://<user>.github.io/<repo>/`.
- **GitHub Pages (manual):** build with the repo name as base path: `VITE_BASE=/<repo>/ npm run build` (in Git Bash on Windows prefix with `MSYS_NO_PATHCONV=1` so the path isn't rewritten). Publish `dist/` (e.g. via a `gh-pages` branch or a Pages workflow). Note: GitHub Pages has no SPA fallback, so open the app from its root URL; deep links to `/deck/...` need `dist/404.html` copied from `index.html`.
- **Netlify / Cloudflare Pages:** build command `npm run build`, publish directory `dist`; add a rewrite `/* /index.html 200` (Netlify `_redirects`) for deep links. Default base `/` works.

Then on the phone: open the URL in **Safari → Share → Add to Home Screen** and launch from the new icon. Open it online once so the app caches itself; afterwards it works offline. iOS may evict site data for websites that aren't installed after about 7 days without use; Home Screen apps are exempt, but still use Settings → Export backup now and then.

Hebrew text-to-speech needs a Hebrew voice: iPhone Settings → Accessibility → Spoken Content → Voices → Hebrew (download one).

## Attribution

Texts: The Metsudah Siddur (1981) and the Metsudah linear translation by Avrohom Davis, via [Sefaria.org](https://www.sefaria.org), CC-BY. Some Berachot texts come from Sefaria community versions. Typeface: Frank Ruhl Libre (SIL OFL).

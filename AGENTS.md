# AGENTS.md

## Environment
- Node is not on PATH: `export PATH="/c/Users/e489555/tools/node:$PATH"` (Git Bash).
- Behind the corporate proxy set `export NODE_USE_SYSTEM_CA=1` for anything that touches the network (npm, `build:data`, Playwright download).
- Install with `npm install --before=2026-12-17` (supply-chain rule: only versions at least 7 days old). Don't edit `.npmrc` or npm security settings.
- Git Bash rewrites `/foo/` env values into Windows paths; use `MSYS_NO_PATHCONV=1 VITE_BASE=/SiddurCards/ npm run build` for a base-path build.

## Commands
- `npm test` — vitest, TZ forced to America/New_York (`vite.config.ts` + `vitest.global-setup.ts`). Includes `src/data/decks.test.ts` which validates the generated deck JSON.
- `npm run build` — `tsc -b && vite build`; must have zero TS errors.
- `npm run smoke` — Playwright (playwright-core) e2e at 390x844; needs a prior `npm run build`; spawns/kills `vite preview` on port 4173; screenshots go to `e2e-artifacts/` (gitignored). Edge may be blocked by policy, in which case it uses the bundled headless Chromium.
- `npm run build:data` — regenerate `src/data/` (compact data, see README → Data) from Sefaria (cached in `scripts/.cache/`) plus `scripts/lemmas/*.tsv`. Strict: fails on unmapped forms, missing/invalid lemma rows, forms without a form gloss, or any divine name; `-- --allow-missing` skips problem forms; `DATA_OUT_DIR` redirects output.
- `npm run audio:list` / `npm run audio:build` — regenerate `scripts/audio/clips.json`, `src/data/audio.json` and the MP3 clips (Python venv `scripts/.venv`, edge-tts 7.4.2).
- `npm run generate-pwa-assets` — rebuild `public/icons/*` from `public/icons/logo.svg`.

## Where things live
- `src/lib/` — pure logic with tests: `dates` (local DayKey), `sm2`, `streak` (rest days via `restRules`), `hebcal` (Yom Tov from `Intl` Hebrew calendar), `queue` (session, shuffle/siddur toggle, new-card order by frequency), `quiz` (distractors), `backup` (reminder rule), `knowledge`, `hebrew` (niqqud, `speechText`), `importers`, `tts`, `counts`.
- Streak: kept days are goal-met days only (no manual overrides). Rest days = Saturday (`shabbatRest`) and/or Yom Tov (`yomTovRest`, `israel` for one-day); they bridge the streak when unmet. Study page has Cards/Quiz (`studyStyle`); `newOrder` picks which new cards enter a session.
- `src/db/` — Dexie schema (`db.ts`) and repository functions (`repo.ts`, incl. backup, `recordReview` transaction). Tests use `fake-indexeddb`.
- `src/data/` — generated decks, `types.ts`, `index.ts` (lazy deck loading, catalog incl. custom decks, global siddur ordering).
- `src/pages/`, `src/components/`, `src/hooks.ts` — UI. All Hebrew renders through `HebrewText` (rtl, font, niqqud toggle).
- `scripts/` — `deck_config.ts`, `lemmas/` (`lemma_map.tsv`, `lemmas.tsv`, `form_glosses.tsv`), `build_siddur_decks.ts`, audio (`audio_lib.ts`, `build_audio_list.ts`, `build_audio.py`), `measure_load.ts`, `smoke.e2e.ts`.
- Built-in decks are one vocab card per **lemma** (infinitive/singular base form; id `l:…`, shared by every deck; compact files, hydrated by `src/data/hydrate.ts`; `CatalogProvider` in `src/catalog.tsx` indexes decks from the manifest so counts never load deck files). Data: `scripts/lemmas/lemma_map.tsv` (form→lemma, `-` = excluded) and `scripts/lemmas/lemmas.tsv` (lemma, pos, en, root, notes; `#tag` separates homographs). To add a word: add the form to the map, the lemma to `lemmas.tsv` if new, the form to `form_glosses.tsv`, then `npm run build:data`. Pure logic in `src/lib/lemmas.ts`, tokenizing in `src/lib/words.ts`. Hydrated cards carry `forms` (forms seen in that deck) and `ctx` (context + highlighted `word`). Legacy per-form ids live only in `src/data/legacy-aliases.json` (frozen); `src/db/migrate.ts` copies old progress onto lemma ids once, lazily, only if old-style rows exist. Imported decks are plain he/en cards stored in IndexedDB (a stored `type` field is ignored).
- **Divine names:** never on cards (map them to `-`), never spoken. `isForbiddenWord`/`speechText` in `src/lib/hebrew.ts` and `speechEnglish` in `src/lib/tts.ts` substitute Hashem/Elokim/Kel/Kah/Shakai; the build and `decks.test.ts` enforce it.
- Speech: default source is **recorded** MP3 clips (`public/audio/{he,en}/`, index in `src/data/audio.json`, played by `src/lib/clips.ts` via one shared `<audio>` and Cache Storage `audio-clips-v1`; not in the Workbox precache — `globIgnores: ['audio/**']`). `speak()` in `src/lib/tts.ts` plays a clip when given one (and source=recorded), else falls back to `speechSynthesis` (device source, silenced by the iOS ringer). Regenerate with `npm run audio:build` (needs `scripts/.venv` with `scripts/requirements.txt`; the list step uses the same `speechText`/`speechEnglish` filters and fails on any forbidden text). `scripts/audio_lib.ts` holds the shared naming/list logic.
- Default English device voice is Samantha when available (`automaticVoice` in `src/lib/tts.ts`).
- Speech: `src/lib/tts.ts` (voice tagging/sorting/resolution, tested), `useVoices` in `src/hooks.ts`, UI in `src/components/SpeechSettings.tsx`. Apple generally doesn't expose Siri voices to web apps.
- Live site: https://evanlev27.github.io/SiddurCards/ — GitHub Pages workflow deploys on push to `main`.

## Conventions
- Dates are local `YYYY-MM-DD` strings; never use `toISOString` for day keys.
- Don't put `overflow-x: hidden` on html/body/root; layouts must not overflow at 390px (the smoke test checks this).
- Don't commit; the lead does commits.

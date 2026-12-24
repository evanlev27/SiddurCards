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
- `npm run build:data` — regenerate `src/data/decks/*.json` + `manifest.json` (single-word cards) from Sefaria (cached in `scripts/.cache/`). Fails if any corpus word lacks a gloss; `-- --allow-missing` skips them.
- `npm run words:worklist [-- --remaining]` — writes `scripts/glosses/worklist.tsv` / `worklist_forms.txt` for words needing glosses. Add glosses as new `scripts/glosses/gNNN.tsv` files (`form<TAB>en<TAB>root<TAB>notes`).
- `npm run generate-pwa-assets` — rebuild `public/icons/*` from `public/icons/logo.svg`.

## Where things live
- `src/lib/` — pure logic with tests: `dates` (local DayKey), `sm2`, `streak`, `queue` (session + shuffle/siddur toggle), `hebrew` (niqqud, `speechText`), `importers`, `tts`, `counts`.
- `src/db/` — Dexie schema (`db.ts`) and repository functions (`repo.ts`, incl. backup, `recordReview` transaction). Tests use `fake-indexeddb`.
- `src/data/` — generated decks, `types.ts`, `index.ts` (lazy deck loading, catalog incl. custom decks, global siddur ordering).
- `src/pages/`, `src/components/`, `src/hooks.ts` — UI. All Hebrew renders through `HebrewText` (rtl, font, niqqud toggle).
- `scripts/` — `deck_config.ts`, `vocab_seed.json` (curated words), `glosses/*.tsv`, `build_siddur_decks.ts`, `smoke.e2e.ts`.
- Built-in decks are single-word vocab cards (`src/lib/words.ts` for tokenizing/`wordKey`); each card has `freq` and `ctx` (surrounding Hebrew + phrase English) shown on the card back. Custom imported decks are phrase cards.
- Speech: `src/lib/tts.ts` (voice tagging/sorting/resolution, tested), `useVoices` in `src/hooks.ts`, UI in `src/components/SpeechSettings.tsx`. Apple generally doesn't expose Siri voices to web apps.
- Live site: https://evanlev27.github.io/SiddurCards/ — GitHub Pages workflow deploys on push to `main`.

## Conventions
- Dates are local `YYYY-MM-DD` strings; never use `toISOString` for day keys.
- Don't put `overflow-x: hidden` on html/body/root; layouts must not overflow at 390px (the smoke test checks this).
- Don't commit; the lead does commits.

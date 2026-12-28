# SiddurCards

A mobile-first, offline-capable PWA for learning Siddur Hebrew with flashcards. Prayer texts and translations come from Sefaria's Metsudah Siddur; scheduling is SM-2 spaced repetition. Progress lives in IndexedDB on your device (no account, no server).

Live app: https://evanlev27.github.io/SiddurCards/ (a GitHub Pages workflow deploys on every push to `main`).

Features:
- **Base-form word cards** for the full weekday siddur (Shacharit, Mincha, Ma'ariv, seasonal additions, bedtime Shema) plus all of Berachot: 2062 lemmas. Each card is the dictionary form (verbs as the infinitive, e.g. לָלֶכֶת "to walk"; nouns and adjectives singular, without prefixes or suffixes). There is **one card per word across all decks**, so knowledge carries over between sections. The back shows the gloss, root and part of speech, the **forms of the word found in that deck**, and the word **in context** (surrounding Hebrew with the form highlighted, the prayer name, and the English of the phrase). Progress recorded under the older per-form cards is migrated automatically on first load, once (legacy rows are kept).
- **Names of God are never shown or spoken.** They are excluded from the cards, and the build fails if one slips in. Text-to-speech substitutes how they are said outside prayer: הַשֵּׁם (Hashem) for the Name, Elokim/אֱלֹקִים, Kel (קֵל), Kah (קָהּ) and Shakai.
- A **Shuffle ⇄ Siddur order toggle inside every study session**, niqqud on/off, HE→EN / EN→HE.
- Text-to-speech via the browser's `speechSynthesis`, with a voice picker (see below).
- **Meanings of every form.** On the back of a card the "Forms in this deck" chips are tappable and show what each inflected form means; the context line says what the word means *here*.
- **Most common words first.** New words enter a session by how often they occur in the siddur (Settings → New words; switch to siddur order if you prefer).
- **Quiz mode.** The study page has a Cards / Quiz switch. Quiz shows the word and four choices (same part of speech and similar frequency, never look-alike meanings); right answers count as Good, wrong ones as Again, and the answer screen shows the forms and context.
- **A daily streak with rest days.** The 7-day strip and 30-day calendar treat Shabbat and Yom Tov (Rosh Hashanah, Yom Kippur, Sukkot, Shemini Atzeret/Simchat Torah, Pesach, Shavuot) as rest days: an unmet rest day neither breaks nor extends the streak. Settings → Rest days lets you turn Shabbat or Yom Tov off and choose one-day Yom Tov (Israel). Yom Tov dates come from the browser's built-in Hebrew calendar (`Intl`), no library.
- **Backup reminder.** After 50 reviews, if there has been no backup in 30 days, the Decks page offers to back up (or snooze for a week).
- JSON backup/restore, and import of your own Quizlet decks (plain Hebrew/English cards).
- Optional privacy-first analytics (anonymous opens, study sessions and review counts), plus a card-level issue reporter and a protected maintainer dashboard. These require a Supabase project; the learning app remains fully local if it is not configured.

## Reports and maintainer dashboard

Every study and quiz card has a **Report issue** button. A learner can flag an incorrect translation, incorrect pronunciation/audio or another issue and optionally add a note. The report automatically contains only card metadata needed to investigate it (the displayed card, deck, prayer, context and build version).

Usage analytics are **off by default**. When a learner enables them in Settings, the app sends only anonymous, aggregate-friendly event types: app opens, study sessions, review counts and quiz answers. It does not send card answers, backup data, imported decks, names or email addresses. A locally generated random installation ID is hashed on the server before storage.

The protected web dashboard is at `/admin`. It shows the last 30 days of opted-in usage and incoming reports; reports can be marked New, Reviewing, Fixed or Closed and given a private maintainer note.

### Supabase setup

1. Create a Supabase project and create your administrator account in **Authentication → Users**. Do not enable public sign-up for the dashboard.
2. Run `supabase/migrations/202612280001_reporting.sql` in the SQL editor (or use `supabase db push`). Then insert the administrator's Auth user id into `public.admin_users`:

   ```sql
   insert into public.admin_users (user_id) values ('YOUR_AUTH_USER_UUID');
   ```

3. Deploy the two Edge Functions, setting a long random `REPORT_HASH_SALT` secret first. The committed `supabase/config.toml` deliberately makes these two endpoints callable without a login; direct database access remains protected by Row Level Security.

   ```bash
   supabase secrets set REPORT_HASH_SALT="a-long-random-secret"
   supabase functions deploy submit-card-report
   supabase functions deploy record-usage
   ```

4. Add the public project URL and publishable key from `.env.example` as GitHub Actions repository secrets named `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. The key is meant for browser builds; the database is protected by Row Level Security and all public writes go through Edge Functions.
5. The Pages workflow is already set up to pass those two GitHub Actions secrets into the build. Push to `main`, then visit `/admin` and sign in.

```yaml
- run: npm run build
  env:
    VITE_BASE: ${{ endsWith(github.event.repository.name, '.github.io') && '/' || format('/{0}/', github.event.repository.name) }}
    VITE_SUPABASE_URL: ${{ secrets.VITE_SUPABASE_URL }}
    VITE_SUPABASE_PUBLISHABLE_KEY: ${{ secrets.VITE_SUPABASE_PUBLISHABLE_KEY }}
```

## Speech (Settings → Speech)

**Recorded (default).** Every built-in card has a pre-recorded Hebrew and English clip (Microsoft Edge neural voices: Hebrew *Hila*, English *Aria*), played through an HTML audio element. Unlike the browser's speech synthesis, audio playback is **not muted by the iPhone ringer switch**. Clips are fetched on first use and kept in the browser's Cache Storage (`audio-clips-v1`); "Download audio for offline" in Settings pre-fetches all of them (resumable). Imported decks have no clips and fall back to device voices. The speed slider applies as playback rate.

**iPhone/device voices (optional).** Uses `speechSynthesis` and is silenced by the ringer switch. The voice lists show every voice the browser exposes, tagged Premium / Enhanced / Siri / Compact / Default, best first; the English voice defaults to **Samantha** when available. You can also set pitch, preview, **Refresh voices**, and open **Voice details**. Apple usually does not expose Siri voices to Safari or installed web apps; downloaded Enhanced/Premium voices (iPhone Settings → Accessibility → Spoken Content → Voices → Hebrew) do appear after you fully close and reopen SiddurCards.

Names of God are never spoken in either mode: clips are generated from text that already substitutes הַשֵּׁם/Elokim/Kel/Kah/Shakai, and the generator fails if forbidden text remains.

### Regenerating the audio clips

The clips (`public/audio/**`, ~4000 small MP3s) and `src/data/audio.json` (card id → clip file names) are committed. They only need regenerating when card text changes.

```bash
# one-time: Python venv with the generator dependencies
python -m venv scripts/.venv
scripts\.venv\Scripts\pip install -r scripts/requirements.txt   # edge-tts 7.4.2, truststore, imageio-ffmpeg
npm run audio:build      # writes scripts/audio/clips.json (git-ignored) + src/data/audio.json, then generates only the missing clips
```

`npm run audio:list` runs only the list step. Clips are 24 kbps mono MP3s (about 28 MB for all ~4000). File names are the first 16 hex of a sha1 over voice, text and an encoding tag (`24k`), so unchanged text keeps its file and orphaned clips are deleted. Raw edge-tts output is cached untouched in `scripts/.cache/raw/` and transcoded with the ffmpeg bundled in `imageio-ffmpeg`, so changing the bitrate never re-downloads anything. The generator talks to Microsoft's unofficial Read-Aloud endpoint (4 concurrent requests, retries with backoff), uses `truststore` so it works behind a TLS-inspecting proxy, and a full download takes about two hours. `edge-tts` 6.1.12 is rejected by the service (HTTP 403); 7.4.2 works.

## Prerequisites

- Node.js LTS (Vite 8, React 19, Tailwind v4, TypeScript).
- **This machine:** Node is at `C:\Users\e489555\tools\node` (not on PATH). In Git Bash: `export PATH="/c/Users/e489555/tools/node:$PATH"`. Behind the corporate proxy Node needs the Windows certificate store: `export NODE_USE_SYSTEM_CA=1` (required for `npm install`, `npm run build:data` and Playwright downloads).
- Python 3 only for regenerating audio (see above).

## Commands

```bash
npm install
npm run dev                 # dev server
npm test                    # vitest (TZ forced to America/New_York)
npm run build               # tsc -b && vite build -> dist/
npm run preview             # serve dist/ locally
npm run smoke               # headless e2e at 390px (run `npm run build` first)
npm run build:data          # regenerate src/data/** from Sefaria + scripts/lemmas (data is committed)
npm run audio:build         # regenerate clips (see above)
npm run generate-pwa-assets # regenerate public/icons/* from public/icons/logo.svg
npx tsx scripts/measure_load.ts   # cold-start network cost until the Decks page shows counts (after a build)
```

`npm run smoke` starts and stops `vite preview` itself. It tries Microsoft Edge first and falls back to Playwright's bundled headless Chromium (`npx playwright-core install chromium-headless-shell`).

## Data

Built-in decks are generated into `src/data/` in a compact shape so the app only loads what a screen needs:

| File | Content | Loaded |
|---|---|---|
| `manifest.json` | services/decks (title, prayers, card count), `lemmaIds` (sorted by frequency) and `deckLemmas` (lemma indices per deck, in prayer order) | with the app; enough for all counts and badges |
| `lemmas.json` | one entry per lemma: `he, en, root?, pos?, notes?, freq, forms[]` | Words page, and when a deck is opened |
| `decks/<id>.json` | per deck: `lines[]` (distinct English segments) and cards `{i, o, p, f?, c?}` (lemma index, order, prayer index, forms in this deck, context `[before, word, after, line]`) | when that deck is studied or opened |
| `form_glosses.json` | `wordKey(form) -> English gloss` for every corpus form | on demand |
| `audio.json` | card id → clip file names | when a card is spoken |
| `legacy-aliases.json` | frozen map of the old per-form ids (`w:…`, `v:…`) to lemma ids | only to migrate old progress, once |

`src/data/hydrate.ts` expands a deck file into UI cards. Study-all sessions are built from ids alone and then load only the decks that contain the chosen cards.

### Editing the deck data

- `scripts/deck_config.ts` lists services, decks and Sefaria nodes. Deck ids are used by the UI.
- Each surface form of the Hebrew text is mapped to a lemma in `scripts/lemmas/lemma_map.tsv` (`form<TAB>lemma`; `-` excludes the form, used for divine names and junk). Lemmas are defined in `scripts/lemmas/lemmas.tsv` (`lemma<TAB>pos<TAB>en<TAB>root<TAB>notes`; pos is v, n, a, p, r, pn, num or x; a lemma may end with `#tag` to separate homographs). `scripts/lemmas/form_glosses.tsv` (`form<TAB>en`) gives the English of every individual form.
- **Adding or fixing words:** add the form to `lemma_map.tsv`, the lemma to `lemmas.tsv` if new, and the form to `form_glosses.tsv`; then `npm run build:data` (Sefaria responses are cached in `scripts/.cache/`) and commit `src/data/`. The build is strict: it fails on an unmapped corpus form, a mapped lemma missing from `lemmas.tsv`, an empty gloss, a form without a form gloss, or anything that shows a Name of God. `-- --allow-missing` skips problem forms; `DATA_OUT_DIR=<dir>` redirects the output for a dry run.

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

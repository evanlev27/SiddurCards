# SiddurCards

A mobile-first, offline-capable PWA for learning Siddur Hebrew with flashcards. Prayer texts and translations come from Sefaria's Metsudah Siddur; scheduling is SM-2 spaced repetition. Progress lives in IndexedDB on your device (no account, no server).

Live app: https://evanlev27.github.io/SiddurCards/ (a GitHub Pages workflow deploys on every push to `main`).

Features:
- **Base-form word cards** for the full weekday siddur (Shacharit, Mincha, Ma'ariv, seasonal additions, bedtime Shema) plus all of Berachot: 2062 lemmas. Each card is the dictionary form (verbs as the infinitive, e.g. לָלֶכֶת "to walk"; nouns and adjectives singular, without prefixes or suffixes). There is **one card per word across all decks**, so knowledge carries over between sections. The back shows the gloss, root and part of speech, the **forms of the word found in that deck**, and the word **in context** (surrounding Hebrew with the form highlighted, the prayer name, and the English of the phrase). Progress recorded under the older per-form cards is migrated automatically on first load (legacy rows are kept).
- **Names of God are never shown or spoken.** They are excluded from the cards, and the build fails if one slips in. Text-to-speech substitutes how they are said outside prayer: הַשֵּׁם (Hashem) for the Name, Elokim/אֱלֹקִים, Kel (קֵל), Kah (קָהּ) and Shakai.
- A **Shuffle ⇄ Siddur order toggle inside every study session**, niqqud on/off, HE→EN / EN→HE.
- Text-to-speech via the browser's `speechSynthesis`, with a voice picker (see below).
- A daily streak with a 7-day strip, JSON backup/restore, and import of your own Quizlet decks (these stay phrase/word pairs).

## Speech (Settings → Speech)

**Recorded (default).** Every built-in card has a pre-recorded Hebrew and English clip (Microsoft Edge neural voices: Hebrew *Hila*, English *Aria*), played through an HTML audio element. Unlike the browser's speech synthesis, audio playback is **not muted by the iPhone ringer switch**. Clips are fetched on first use and kept in the browser's Cache Storage (`audio-clips-v1`); "Download audio for offline" in Settings pre-fetches all of them (resumable). Imported decks have no clips and fall back to device voices. The speed slider applies as playback rate.

**iPhone/device voices (optional).** Uses `speechSynthesis` and is silenced by the ringer switch. The voice lists show every voice the browser exposes, tagged Premium / Enhanced / Siri / Compact / Default, best first; the English voice defaults to **Samantha** when available. You can also set pitch, preview, **Refresh voices**, and open **Voice details**. Apple usually does not expose Siri voices to Safari or installed web apps; downloaded Enhanced/Premium voices (iPhone Settings → Accessibility → Spoken Content → Voices → Hebrew) do appear after you fully close and reopen SiddurCards.

Names of God are never spoken in either mode: clips are generated from text that already substitutes הַשֵּׁם/Elokim/Kel/Kah/Shakai, and the generator fails if forbidden text remains.

### Regenerating the audio clips

The clips (`public/audio/**`, ~4000 small MP3s) and `src/data/audio.json` (card id → clip file names) are committed. They only need regenerating when card text changes.

```bash
# one-time: Python venv with the generator dependencies
python -m venv scripts/.venv
scripts\.venv\Scripts\pip install -r scripts/requirements.txt   # edge-tts 7.4.2 + truststore
npm run audio:build      # writes scripts/audio/clips.json + src/data/audio.json, then generates only the missing MP3s
```

`npm run audio:list` runs only the list step. File names are `the first 16 hex of sha1(voice + newline + text)`, so unchanged text keeps its file and orphaned MP3s are deleted. The generator talks to Microsoft's unofficial Read-Aloud endpoint (about 4 concurrent requests, retries with backoff), uses `truststore` so it works behind a TLS-inspecting proxy, and takes about an hour for a full run. Note: `edge-tts` 6.1.12 is rejected by the service (HTTP 403); 7.4.2 works.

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

import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from 'playwright-core';
import type { DeckFile } from '../src/data/types';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ART = join(ROOT, 'e2e-artifacts');
const PORT = 4173;
const URL_BASE = `http://localhost:${PORT}`;
const W = 390;

let failures = 0;
const check = (name: string, ok: boolean, detail = '') => {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? ` — ${detail}` : ''}`);
};

const pad = (n: number) => String(n).padStart(2, '0');
const localKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

async function waitForServer(): Promise<void> {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(URL_BASE)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('vite preview did not start');
}

async function checkLayout(page: Page, name: string, opts: { fullPage?: boolean } = {}) {
  const r = await page.evaluate((width) => {
    const clipped = (el: Element) => {
      for (let p = el.parentElement; p; p = p.parentElement) {
        const ox = getComputedStyle(p).overflowX;
        if (ox === 'auto' || ox === 'scroll' || ox === 'hidden') return true;
      }
      return false;
    };
    const bad: string[] = [];
    for (const el of document.querySelectorAll('body *')) {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      if ((rect.right > width + 0.5 || rect.left < -0.5) && !clipped(el)) {
        bad.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} [${Math.round(rect.left)},${Math.round(rect.right)}]`);
      }
    }
    const heBad = [...document.querySelectorAll('[lang="he"]')].filter((el) => el.closest('[dir]')?.getAttribute('dir') !== 'rtl').length;
    return { scrollWidth: document.documentElement.scrollWidth, bad: bad.slice(0, 5), heBad };
  }, W);
  mkdirSync(ART, { recursive: true });
  await page.screenshot({ path: join(ART, `${name}.png`), fullPage: opts.fullPage ?? false });
  check(`layout ${name}: scrollWidth ${r.scrollWidth} <= ${W}`, r.scrollWidth <= W);
  check(`layout ${name}: no element past viewport`, r.bad.length === 0, r.bad.join('; '));
  check(`layout ${name}: all [lang=he] are rtl`, r.heBad === 0, `${r.heBad} bad`);
}

const sessionState = (page: Page) =>
  page.evaluate(() => {
    const queue = [...document.querySelectorAll('[data-testid="queue-item"]')].map((e) => e.getAttribute('data-card-id')!);
    const face = document.querySelector('[data-testid="card-face"]');
    return {
      current: face?.getAttribute('data-card-id') ?? null,
      queue,
      completed: Number(document.querySelector('[data-testid="completed-count"]')?.textContent ?? -1),
      left: Number(document.querySelector('[data-testid="left-count"]')?.textContent ?? -1),
    };
  });

async function rate(page: Page, id: 'again' | 'hard' | 'good' | 'easy') {
  const before = (await sessionState(page)).current;
  await page.getByTestId('flip').click();
  await page.getByTestId(`rate-${id}`).click();
  await page.waitForFunction((b) => document.querySelector('[data-testid="card-face"]')?.getAttribute('data-card-id') !== b, before, { timeout: 5000 });
}

const idbCount = (page: Page, store: string) =>
  page.evaluate(
    (s) =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('siddurcards');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const req = open.result.transaction(s).objectStore(s).count();
          req.onsuccess = () => resolve(req.result);
        };
      }),
    store,
  );

const idbPut = (page: Page, store: string, value: Record<string, unknown>) =>
  page.evaluate(
    ([s, v]) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('siddurcards');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction(s as string, 'readwrite');
          tx.objectStore(s as string).put(v);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
      }),
    [store, value] as const,
  );

const idbGet = (page: Page, store: string, key: string) =>
  page.evaluate(
    ([s, k]) =>
      new Promise<Record<string, unknown> | undefined>((resolve, reject) => {
        const open = indexedDB.open('siddurcards');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const req = open.result.transaction(s).objectStore(s).get(k);
          req.onsuccess = () => resolve(req.result);
        };
      }),
    [store, key] as const,
  );

async function run() {
  const deck = JSON.parse(readFileSync(join(ROOT, 'src/data/decks/shacharit-amidah.json'), 'utf8')) as DeckFile;
  const index = new Map(deck.cards.map((c, i) => [c.id, i]));

  const browser = await chromium.launch({ channel: 'msedge', headless: true, timeout: 8000 }).catch((e: Error) => {
    console.log(`note: msedge unavailable (${e.message.split('\n')[0]}); using bundled chromium (npx playwright-core install chromium-headless-shell)`);
    return chromium.launch({ headless: true });
  });
  const context = await browser.newContext({ viewport: { width: W, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await context.addInitScript('window.__name = (f) => f;');
  await context.addInitScript(`
    window.__plays = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { window.__plays.push(this.src.slice(0, 5)); return play.apply(this, arguments); };
  `);
  const page = await context.newPage();
  const pageErrors: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  const consoleErrors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));

  try {
    // 1. home
    await page.goto(`${URL_BASE}/`);
    await page.getByTestId('streak-count').waitFor();
    await checkLayout(page, '01-home');

    // 2. deck pages
    for (const id of ['shacharit-pesukei', 'shacharit-amidah']) {
      await page.goto(`${URL_BASE}/deck/${id}`);
      await page.getByText(/Study \(/).waitFor();
      await checkLayout(page, `02-deck-${id}`);
    }

    await page.goto(`${URL_BASE}/deck/shacharit-preparatory`);
    await page.getByText(/Study \(/).waitFor();
    const more = page.getByTestId('show-more');
    if (await more.count()) {
      const rows = () => page.locator('main ul li').count();
      const before = await rows();
      await more.click();
      const after = await rows();
      check(`deck "Show more" adds rows (${before} -> ${after})`, after > before && after <= before + 100);
      await checkLayout(page, '02-deck-show-more');
    } else {
      check('deck small enough to need no "Show more"', true);
    }

    // 3. study session with order toggle
    await page.goto(`${URL_BASE}/study/shacharit-amidah`);
    await page.getByTestId('card-face').waitFor();
    await checkLayout(page, '03-study');
    const s0 = await sessionState(page);
    check('session has at least 8 cards', s0.left >= 8, String(s0.left));
    check('queue shows up to 5 items', s0.queue.length === 5, String(s0.queue.length));
    await page.getByTestId('order-shuffle').click();
    await page.waitForFunction((q) => [...document.querySelectorAll('[data-testid="queue-item"]')].map((e) => e.getAttribute('data-card-id')).join() !== q, s0.queue.join());
    const s1 = await sessionState(page);
    check('shuffle changes queue order', s1.queue.join() !== s0.queue.join());
    check('shuffle keeps current card, count and completed', s1.current === s0.current && s1.left === s0.left && s1.completed === s0.completed);
    check('shuffle button pressed', (await page.getByTestId('order-shuffle').getAttribute('aria-pressed')) === 'true');

    const goodCard = s1.current!;
    await rate(page, 'good');
    check('completed-count = 1 after Good', (await sessionState(page)).completed === 1);
    const tomorrow = localKey(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() + 1));
    const p1 = await idbGet(page, 'progress', goodCard);
    check('Good on a new card is due tomorrow', p1?.due === tomorrow, `${String(p1?.due)} vs ${tomorrow}`);

    await page.getByTestId('order-siddur').click();
    await page.waitForTimeout(200);
    const s2 = await sessionState(page);
    const idx = s2.queue.map((id) => index.get(id) ?? -1);
    check('siddur order: completed still 1', s2.completed === 1);
    check('siddur order: queue ascending', idx.every((v, i) => v >= 0 && (i === 0 || v > idx[i - 1])), idx.join());
    await page.getByTestId('order-shuffle').click();
    await page.waitForTimeout(200);
    check('shuffle again: completed still 1', (await sessionState(page)).completed === 1);

    // 4. vocab card with context block
    await page.goto(`${URL_BASE}/study/shacharit-shema?all=1`);
    await page.getByTestId('card-face').waitFor();
    await checkLayout(page, '04-word-front');
    check('Hebrew speaker is enabled in recorded mode', await page.getByTestId('speak-he').isEnabled());
    await page.getByTestId('speak-he').click();
    await page.waitForFunction(() => (window as unknown as { __plays: string[] }).__plays.includes('blob:'), undefined, { timeout: 10000 }).catch(() => {});
    const plays = await page.evaluate(() => (window as unknown as { __plays: string[] }).__plays);
    check('speaker plays a recorded clip through a blob URL', plays.includes('blob:'), plays.join(','));
    await page.getByTestId('flip').click();
    await page.getByTestId('ctx-block').waitFor();
    check('context block shows the highlighted word', ((await page.getByTestId('ctx-word').textContent()) ?? '').length > 0);
    await checkLayout(page, '04-word-flipped-context');

    // 4b. verb card with several forms in the deck
    const withForms = deck.cards.filter((c) => (c.forms?.length ?? 0) >= 3);
    const multi = (withForms.some((c) => c.partOfSpeech === 'verb') ? withForms.filter((c) => c.partOfSpeech === 'verb') : withForms)
      .map((c) => ({ c, pos: deck.cards.filter((x) => x.prayer === c.prayer && x.order < c.order).length }))
      .sort((x, y) => x.pos - y.pos)[0]?.c;
    check('found a lemma card with 3+ forms', !!multi);
    if (multi) {
      await page.goto(`${URL_BASE}/study/shacharit-amidah?prayer=${encodeURIComponent(multi.prayer)}&all=1`);
      await page.getByTestId('card-face').waitFor();
      let steps = 0;
      while ((await sessionState(page)).current !== multi.id && steps++ < 60) await rate(page, 'good');
      check('reached the multi-form card', (await sessionState(page)).current === multi.id);
      await page.getByTestId('flip').click();
      await page.getByTestId('forms-block').waitFor();
      check('forms chips shown', (await page.getByTestId('forms-block').locator('[lang="he"]').count()) >= 3);
      await checkLayout(page, '04-forms-chips');
    }

    await page.goto(`${URL_BASE}/study/shacharit-pesukei?prayer=Az%20Yashir&all=1`);
    await page.getByTestId('card-face').waitFor();
    await page.getByTestId('flip').click();
    await page.getByTestId('ctx-block').waitFor();
    await checkLayout(page, '04-word-pesukei-flipped');

    // 5. streak + persistence
    await page.goto(`${URL_BASE}/study/shacharit-amidah`);
    await page.getByTestId('card-face').waitFor();
    const ratings = ['good', 'easy', 'again', 'good'] as const;
    for (let i = 0; (await idbCount(page, 'reviewLog')) < 10 && i < 40; i++) await rate(page, ratings[i % ratings.length]);
    const reviews = await idbCount(page, 'reviewLog');
    check(`at least 10 reviews logged (${reviews})`, reviews >= 10);
    await page.reload();
    await page.goto(`${URL_BASE}/`);
    await page.getByTestId('streak-count').waitFor();
    await page.waitForFunction(() => document.querySelector('[data-testid="streak-count"]')?.textContent === '1');
    check('streak-count is 1 after reload', (await page.getByTestId('streak-count').textContent()) === '1');
    check('today streak-day is met', (await page.getByTestId('streak-day').last().getAttribute('data-met')) === 'true');
    const p2 = await idbGet(page, 'progress', goodCard);
    check('progress row survives reload', p2?.due === p1?.due);
    await checkLayout(page, '05-home-after');

    // 6. stats + settings
    await page.goto(`${URL_BASE}/stats`);
    await page.getByText('Progress by service').waitFor();
    await checkLayout(page, '06-stats', { fullPage: true });
    await page.goto(`${URL_BASE}/settings`);
    await page.getByText('Reset progress').first().waitFor();
    await page.locator('textarea').fill('שָׁלוֹם\tpeace\nמֶלֶךְ\tking');
    await page.getByTestId('import-preview').waitFor();
    check('recorded source is the default', (await page.getByTestId('source-recorded').getAttribute('aria-pressed')) === 'true');
    check('offline audio status renders', /clips cached/.test((await page.getByTestId('clip-status').textContent()) ?? ''));
    await page.getByTestId('clip-status').scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(ART, '06-speech-recorded.png') });
    await page.getByTestId('source-device').click();
    const status = (await page.getByTestId('voice-status').textContent()) ?? '';
    check('speech status line renders', /voices|not supported/.test(status), status);
    check('build id shown in Settings', /Version \S+ · \d{4}-\d{2}-\d{2}/.test((await page.getByTestId('build-id').textContent()) ?? ''));
    const allVoices = page.getByTestId('all-voices');
    await allVoices.check();
    await allVoices.uncheck();
    check('all-languages checkbox toggles', !(await allVoices.isChecked()));
    await page.getByText('Voice details').click();
    await page.getByTestId('voice-select-he').scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(ART, '06-speech-settings.png') });
    await checkLayout(page, '06-settings', { fullPage: true });

    // 7. EN -> HE
    await page.goto(`${URL_BASE}/study/shacharit-amidah`);
    await page.getByTestId('card-face').waitFor();
    if ((await page.getByTestId('toggle-direction').textContent())?.includes('HE→EN')) await page.getByTestId('toggle-direction').click();
    await page.waitForFunction(() => document.querySelector('[data-testid="toggle-direction"]')?.textContent?.includes('EN→HE'));
    await checkLayout(page, '07-en-he-front');
    await page.getByTestId('flip').click();
    await checkLayout(page, '07-en-he-flipped');
    await page.getByTestId('toggle-direction').click();

    // 7b. My Words
    const studyAllCount = async () => {
      await page.goto(`${URL_BASE}/`);
      const read = async () => Number(/\((\d+)\)/.exec((await page.getByText(/Study all due \(\d+\)/).textContent()) ?? '')?.[1]);
      let last = await read();
      for (let i = 0; i < 10; i++) {
        await page.waitForTimeout(300);
        const now = await read();
        if (now === last) return now;
        last = now;
      }
      return last;
    };
    await page.goto(`${URL_BASE}/words`);
    await page.getByTestId('word-search').waitFor();
    await checkLayout(page, '07-words-list');
    await page.getByTestId('tab-all').click();
    await page.getByTestId('word-search').fill('שָׁלוֹם');
    await page.getByTestId('word-row').first().waitFor();
    const found = (await page.getByTestId('word-row').first().locator('[lang="he"]').first().textContent()) ?? '';
    check('Hebrew search is niqqud-insensitive and finds the lemma', found.replace(/[\u0591-\u05C7]/g, '').includes('שלום'), found);
    await page.getByTestId('word-search').fill('peace');
    check('English search finds words', (await page.getByTestId('word-row').count()) > 0);
    await page.getByTestId('word-search').fill('שלום');
    check('plain Hebrew (no niqqud) finds the same word', (await page.getByTestId('word-row').count()) > 0);

    const row = page.getByTestId('word-row').first();
    const shalomId = (await row.getAttribute('data-card-id'))!;
    await row.click();
    await page.getByTestId('word-sheet').waitFor();
    await checkLayout(page, '07-words-sheet');
    await page.getByTestId('level-3').click();
    await page.waitForFunction(() => document.querySelector('[data-testid="sheet-level"]')?.textContent === 'Known');
    check('sheet shows Known and "set by you"', ((await page.getByTestId('word-sheet').textContent()) ?? '').includes('set by you'));
    await page.getByRole('button', { name: 'Close' }).click();
    const rowText = (await page.locator(`[data-testid="word-row"][data-card-id="${shalomId}"]`).textContent()) ?? '';
    check('row shows Known and "set by you"', rowText.includes('Known') && rowText.includes('set by you'), rowText);
    await page.getByTestId('tab-mine').click();
    check('overridden word is in My list', (await page.locator(`[data-testid="word-row"][data-card-id="${shalomId}"]`).count()) === 1);
    await page.locator(`[data-testid="word-row"][data-card-id="${shalomId}"]`).click();
    await page.getByTestId('remove-word').click();
    await page.waitForFunction((id) => !document.querySelector(`[data-testid="word-row"][data-card-id="${id}"]`), shalomId);
    check('removed word leaves My list', (await page.locator(`[data-testid="word-row"][data-card-id="${shalomId}"]`).count()) === 0);
    await page.getByTestId('tab-removed').click();
    await page.getByTestId('word-search').fill('');
    check('removed word is under Removed', (await page.locator(`[data-testid="word-row"][data-card-id="${shalomId}"]`).count()) === 1);
    await page.locator(`[data-testid="word-row"][data-card-id="${shalomId}"]`).click();
    await page.getByTestId('restore-word').click();
    await page.getByRole('button', { name: 'Close' }).click();
    check('restored word leaves Removed', (await page.locator(`[data-testid="word-row"][data-card-id="${shalomId}"]`).count()) === 0);

    const dueBefore = await studyAllCount();
    await page.goto(`${URL_BASE}/words`);
    await page.getByTestId('add-word-toggle').click();
    await page.getByTestId('add-save').click();
    check('add form validates Hebrew', ((await page.getByRole('alert').textContent()) ?? '').includes('Hebrew'));
    await checkLayout(page, '07-words-add-form');
    await page.getByTestId('add-he').fill('חָבֵר');
    await page.getByTestId('add-en').fill('friend');
    await page.getByTestId('add-save').click();
    await page.getByTestId('word-search').fill('friend');
    const customRow = page.locator('[data-testid="word-row"][data-card-id^="c:my-words:"]');
    await customRow.first().waitFor();
    check('custom word appears in My list', ((await customRow.first().textContent()) ?? '').includes('friend'));
    const customId = (await customRow.first().getAttribute('data-card-id'))!;
    const dueWithWord = await studyAllCount();
    check(`custom word is due in Study (${dueBefore} -> ${dueWithWord})`, dueWithWord === dueBefore + 1);
    await page.goto(`${URL_BASE}/study/my-words`);
    await page.getByTestId('card-face').waitFor();
    check('Study serves the custom word', (await sessionState(page)).current === customId);
    await page.goto(`${URL_BASE}/words`);
    await page.getByTestId('word-search').fill('friend');
    await page.locator('[data-testid="word-row"][data-card-id^="c:my-words:"]').first().click();
    await page.getByTestId('remove-word').click();
    await page.waitForFunction(() => !document.querySelector('[data-testid="word-row"][data-card-id^="c:my-words:"]'));
    const dueAfter = await studyAllCount();
    check(`removing a due word lowers the due count (${dueWithWord} -> ${dueAfter})`, dueAfter === dueBefore);

    // 7c. Shabbat-aware streak with a fixed clock (Sunday 2026-06-07)
    const ctx2 = await browser.newContext({ viewport: { width: W, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await ctx2.addInitScript('window.__name = (f) => f;');
    await ctx2.clock.setFixedTime(new Date(2026, 5, 7, 12, 0));
    const pg2 = await ctx2.newPage();
    pg2.on('dialog', (d) => void d.accept());
    await pg2.goto(`${URL_BASE}/`);
    await pg2.getByTestId('streak-count').waitFor();
    for (const day of ['2026-06-05', '2026-06-07']) await idbPut(pg2, 'dailyStats', { dayKey: day, reviews: 10, goalMet: true });
    await pg2.reload();
    await pg2.waitForFunction(() => document.querySelector('[data-testid="streak-count"]')?.textContent === '2');
    check('Fri + Sun kept with Shabbat missing gives a streak of 2', (await pg2.getByTestId('streak-count').textContent()) === '2');
    const states = await pg2.getByTestId('streak-day').evaluateAll((els) => els.map((e) => e.getAttribute('data-state')));
    check('strip marks Saturday as rest', states[5] === 'rest' && states[4] === 'met' && states[6] === 'met', states.join(','));
    check('strip labels Shabbat', ((await pg2.locator('ol').first().textContent()) ?? '').includes('Shabbat'));
    await checkLayout(pg2, '07-streak-shabbat');
    await pg2.getByTestId('streak-day').nth(3).click();
    await pg2.waitForFunction(() => document.querySelector('[data-testid="streak-count"]')?.textContent === '3');
    check('counting a missed weekday raises the streak to 3', (await pg2.getByTestId('streak-count').textContent()) === '3');
    check('excused day is marked', (await pg2.getByTestId('streak-day').nth(3).getAttribute('data-state')) === 'excused');
    await pg2.goto(`${URL_BASE}/settings`);
    const shabbatSwitch = pg2.getByRole('switch', { name: 'Shabbat rest day' });
    await shabbatSwitch.click();
    await pg2.waitForFunction(() => document.querySelector('[role="switch"][aria-label="Shabbat rest day"]')?.getAttribute('aria-checked') === 'false');
    await pg2.goto(`${URL_BASE}/`);
    await pg2.waitForFunction(() => document.querySelector('[data-testid="streak-count"]')?.textContent === '1');
    check('with Shabbat rest off the streak is 1', (await pg2.getByTestId('streak-count').textContent()) === '1');
    await ctx2.close();

    // gestures: tap flips, swipe right rates Good
    await page.goto(`${URL_BASE}/study/shacharit-amidah`);
    await page.getByTestId('card-face').waitFor();
    const face = page.getByTestId('card-face');
    const box = (await face.boundingBox())!;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    const done0 = (await sessionState(page)).completed;
    await page.mouse.click(cx, cy);
    check('tap flips the card', (await face.getAttribute('data-flipped')) === 'true');
    await page.mouse.move(cx - 60, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 40, cy, { steps: 5 });
    await page.mouse.move(cx + 120, cy, { steps: 5 });
    await page.mouse.up();
    await page.waitForFunction((n) => Number(document.querySelector('[data-testid="completed-count"]')?.textContent) > n, done0);
    check('swipe right rates Good', (await sessionState(page)).completed === done0 + 1);

    check('no uncaught page errors', pageErrors.length === 0, pageErrors.join('; '));
    check('no console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join('; '));
  } finally {
    await browser.close();
  }

  // 8. dist
  const dist = join(ROOT, 'dist');
  const manifest = JSON.parse(readFileSync(join(dist, 'manifest.webmanifest'), 'utf8')) as {
    display: string;
    icons: { src: string; sizes: string }[];
  };
  check('manifest display standalone', manifest.display === 'standalone');
  for (const size of ['192x192', '512x512']) {
    const icon = manifest.icons.find((i) => i.sizes === size);
    check(`manifest ${size} icon exists on disk`, !!icon && existsSync(join(dist, icon.src)), icon?.src);
  }
  check('sw.js exists', existsSync(join(dist, 'sw.js')));
  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  check('index.html has apple-touch-icon', html.includes('apple-touch-icon'));
  check('index.html has no injected registerSW.js', !html.includes('registerSW.js'));
  check('index.html has viewport-fit=cover', html.includes('viewport-fit=cover'));
}

async function main() {
  const server: ChildProcess = spawn(process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], {
    cwd: ROOT,
    stdio: 'ignore',
  });
  try {
    await waitForServer();
    await run();
  } catch (e) {
    failures++;
    console.log(`FAIL  unexpected error — ${(e as Error).message}`);
  } finally {
    server.kill();
  }
  console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed');
  console.log(`Screenshots: ${ART}`);
  process.exit(failures ? 1 : 0);
}

void main();

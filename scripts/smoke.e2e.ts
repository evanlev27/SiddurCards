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
  const page = await context.newPage();
  const pageErrors: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));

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
    const status = (await page.getByTestId('voice-status').textContent()) ?? '';
    check('speech status line renders', /voices|not supported/.test(status), status);
    check('build id shown in Settings', /Version \S+ · \d{4}-\d{2}-\d{2}/.test((await page.getByTestId('build-id').textContent()) ?? ''));
    check('ringer-off speech toggle present', (await page.getByRole('switch', { name: 'Play speech when the ringer is off' }).getAttribute('aria-checked')) === 'true');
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

    // gestures: tap flips, swipe right rates Good
    await page.reload();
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

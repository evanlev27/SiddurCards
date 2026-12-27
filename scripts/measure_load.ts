/** Cold-start network cost until the Decks page shows its counts. Usage: npm run build && tsx scripts/measure_load.ts */
import { spawn } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 4175;

async function main() {
  const server = spawn(process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
  try {
    for (let i = 0; i < 60; i++) {
      try {
        if ((await fetch(`http://localhost:${PORT}`)).ok) break;
      } catch {
        await new Promise((r) => setTimeout(r, 500));
      }
    }
    const browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const page = await context.newPage();
    const sizes: { url: string; bytes: number; type: string }[] = [];
    page.on('response', async (res) => {
      try {
        const url = new URL(res.url());
        if (url.pathname.startsWith('/audio/')) return;
        const body = await res.body();
        const type = /\.js$/.test(url.pathname) ? 'js' : /\.json$/.test(url.pathname) ? 'json' : /\.css$/.test(url.pathname) ? 'css' : /\.(woff2?|ttf)$/.test(url.pathname) ? 'font' : 'other';
        sizes.push({ url: url.pathname, bytes: body.length, type });
      } catch {
        /* ignore aborted */
      }
    });
    await page.goto(`http://localhost:${PORT}/`);
    await page.getByText(/\d+ new/).first().waitFor({ timeout: 60000 });
    await page.waitForTimeout(500);
    const sum = (t?: string) => sizes.filter((s) => !t || s.type === t).reduce((a, s) => a + s.bytes, 0);
    const kb = (n: number) => `${(n / 1024).toFixed(0)} KB`;
    console.log(`requests: ${sizes.length}`);
    console.log(`JS ${kb(sum('js'))} · JSON ${kb(sum('json'))} · JS+JSON ${kb(sum('js') + sum('json'))} · CSS ${kb(sum('css'))} · fonts ${kb(sum('font'))} · total ${kb(sum())}`);
    console.log('largest:', sizes.sort((a, b) => b.bytes - a.bytes).slice(0, 5).map((s) => `${s.url} ${kb(s.bytes)}`).join('; '));
    console.log(`deck/lemma files fetched: ${sizes.filter((s) => /\/assets\/(shacharit|mincha|maariv|berachot|lemmas|manifest)/.test(s.url)).length}`);

    const dir = join(ROOT, 'dist', 'assets');
    const files = readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => ({ f, b: statSync(join(dir, f)).size }));
    console.log(`largest JS chunk: ${files.sort((a, b) => b.b - a.b)[0].f} ${kb(files[0].b)}`);
    await browser.close();
  } finally {
    server.kill();
  }
}

void main();

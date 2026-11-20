/* global process, console, history, dispatchEvent, PopStateEvent, document, innerWidth, localStorage, requestAnimationFrame */
import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { screens, darkScreenIds, flowGroups } from './report-screens.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name) =>
  process.argv.find((value) => value.startsWith(`--${name}=`))?.slice(name.length + 3);
const origin = arg('origin') ?? 'http://127.0.0.1:4173';
const date =
  arg('date') ?? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Use --date=YYYY-MM-DD');
const output = path.resolve(root, arg('output') ?? `artifacts/report-screenshots/harness-${date}`);
if (path.relative(root, output).startsWith('..') || path.isAbsolute(path.relative(root, output)))
  throw new Error('Output must be within this FE workspace.');
const only = arg('only')?.split(',');
const variants = {
  desktop: { width: 1440, height: 1000 },
  mobile: { width: 390, height: 844 },
  dark: { width: 1440, height: 1000 },
};
const images = [],
  failures = [],
  pageErrors = [];
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  for (const [variant, viewport] of Object.entries(variants)) {
    const context = await browser.newContext({
      viewport,
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
      locale: 'en-US',
      timezoneId: 'Asia/Bangkok',
    });
    await context.addInitScript(
      (mode) => localStorage.setItem('scigraph-theme', mode),
      variant === 'dark' ? 'dark' : 'light',
    );
    for (const item of screens.filter(
      (item) =>
        (!only || only.includes(item.id)) &&
        (variant !== 'dark' || darkScreenIds.includes(item.id)),
    )) {
      const page = await context.newPage();
      page.on('pageerror', (error) =>
        pageErrors.push({ id: item.id, variant, message: error.message }),
      );
      try {
        await page.goto(`${origin}${item.role ? '/login' : item.route}`);
        if (item.role) {
          await page.getByLabel('Email', { exact: true }).fill(`${item.role}@demo.scigraph.test`);
          await page.getByLabel('Password', { exact: true }).fill('Research123!');
          await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled();
          await page.getByRole('button', { name: 'Sign in', exact: true }).click();
          await expect(
            page.getByRole('heading', { name: 'Research projects', exact: true }),
          ).toBeVisible();
          await page.evaluate((next) => {
            history.pushState({}, '', next);
            dispatchEvent(new PopStateEvent('popstate'));
          }, item.route);
        }
        await expect(page.getByRole('heading', { name: item.heading, exact: true })).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute(
          'data-theme',
          variant === 'dark' ? 'dark' : 'light',
        );
        if (item.action === 'qa') {
          await page.getByLabel('Research question').fill('What supports observation B?');
          await page.getByRole('button', { name: 'Ask the graph' }).click();
          await expect(page.getByText(/The fictional sources support/)).toBeVisible();
        } else if (item.action === 'paths') {
          await page.getByRole('combobox', { name: 'Source entity' }).click();
          await page.getByRole('combobox', { name: 'Source entity' }).press('Enter');
          await page.getByRole('combobox', { name: 'Target entity' }).click();
          await page.getByRole('combobox', { name: 'Target entity' }).fill('Hypothesis C');
          await page.getByRole('combobox', { name: 'Target entity' }).press('Enter');
          await page.getByRole('button', { name: 'Discover paths' }).click();
          await expect(page.getByRole('heading', { name: '2 evidence-backed hops' })).toBeVisible();
        } else if (item.action) {
          if (item.action === 'Edit project')
            await page.getByText('Project settings', { exact: true }).click();
          await page.getByRole('button', { name: item.action, exact: true }).first().click();
          await expect(page.getByRole('dialog')).toBeVisible();
          await expect(page.getByRole('dialog')).toBeInViewport();
        }
        await expect(page.getByRole('status', { name: 'Loading data' })).toHaveCount(0);
        await expect(page.locator('.ant-btn-loading')).toHaveCount(0);
        await expect(page.locator('.ant-select-dropdown:visible')).toHaveCount(0);
        await page.evaluate(() => document.fonts.ready);
        await page.evaluate(
          () =>
            new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        );
        const filename = `${item.id}-${item.slug}-${variant}.png`;
        const png = await page.screenshot({
          path: path.join(output, filename),
          fullPage: !(await page
            .getByRole('dialog')
            .isVisible()
            .catch(() => false)),
          animations: 'disabled',
        });
        if (png.readUInt32BE(16) !== viewport.width)
          throw new Error(
            `Unexpected screenshot width ${png.readUInt32BE(16)} (expected ${viewport.width})`,
          );
        images.push({
          ...item,
          variant,
          filename,
          sha256: createHash('sha256').update(png).digest('hex'),
          width: png.readUInt32BE(16),
          height: png.readUInt32BE(20),
          horizontalOverflow: await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
        });
        console.log(`${item.id} ${variant}`);
      } catch (error) {
        failures.push({ id: item.id, variant, message: error.message });
        console.error(`${item.id} ${variant} failed`);
      }
      await page.close();
    }
    await context.close();
  }
} finally {
  await browser.close();
}
const manifest = {
  generator: 'scigraphrag-harness-captures-v2',
  date,
  baseline: arg('harness-ref') ? `Harness ${arg('harness-ref')}` : 'Harness baseline not supplied',
  mode: 'MSW synthetic fixtures; no real backend',
  flowGroups,
  images,
  failures,
  pageErrors,
};
await writeFile(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2));
const escape = (text) =>
  text.replace(
    /[&<>"']/g,
    (value) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[value],
  );
await writeFile(
  path.join(output, 'index.html'),
  `<!doctype html><html lang="en"><meta charset="utf-8"><title>SciGraph FE Harness screenshots</title><style>body{font:16px system-ui;background:#f4f7f5;color:#18372b;margin:32px}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(310px,1fr));gap:24px}figure{margin:0;background:white;padding:16px;border-radius:12px}img{width:100%;max-height:700px;object-fit:contain;object-position:top}figcaption{padding:12px 0}a{color:inherit}</style><h1>SciGraph FE — ${date}</h1><p>Harness bb03259 · synthetic contract mocks · screenshots are UI evidence, not backend acceptance.</p>${flowGroups
    .map(
      (group) =>
        `<h2>${escape(group.name)}</h2><section>${images
          .filter((item) => item.group === group.name)
          .map(
            (item) =>
              `<figure><a href="${item.filename}"><img loading="lazy" src="${item.filename}" alt="${escape(item.heading)}"></a><figcaption>${item.id} · ${escape(item.slug)} · ${item.variant}</figcaption></figure>`,
          )
          .join('')}</section>`,
    )
    .join('')}</html>`,
);
if (failures.length || pageErrors.length || images.some((item) => item.horizontalOverflow))
  process.exitCode = 1;
console.log(
  `${images.length} images, ${failures.length} failed captures, ${pageErrors.length} page errors. ${output}`,
);

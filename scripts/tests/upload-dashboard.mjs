import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { makeMetricLine } from '../../src/__tests__/factories/metrics.ts';

const basePath = '/copilot-user-level-statistics-viewer';
const exportDir = resolve('out');
const contentTypes = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.txt': 'text/plain',
};

let origin;
let browser;
let server;

before(async () => {
  server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    const relative = pathname.slice(basePath.length + 1);
    const file = resolve(exportDir, relative.endsWith('/') || !relative ? `${relative}index.html` : relative);
    if (!pathname.startsWith(`${basePath}/`) || !file.startsWith(`${exportDir}${sep}`)) {
      response.writeHead(404).end();
      return;
    }

    try {
      const body = await readFile(file);
      response.writeHead(200, {
        'Content-Type': contentTypes[extname(file)] ?? 'application/octet-stream',
      }).end(body);
    } catch (error) {
      response.writeHead(error.code === 'ENOENT' ? 404 : 500).end(error.code);
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
});

after(async () => {
  try {
    await browser?.close();
  } finally {
    if (server?.listening) await new Promise(resolve => server.close(resolve));
  }
});

async function withPage(run) {
  const pageErrors = [];
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'en-US',
    timezoneId: 'UTC',
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  try {
    await context.route('**/*', route =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    const page = await context.newPage();
    page.setDefaultTimeout(8_000);
    page.on('pageerror', error => pageErrors.push(error));
    await run(page);
    assert.deepEqual(pageErrors, [], 'No uncaught page errors');
  } finally {
    await context.close();
  }
}

async function openExport(page, hash = '') {
  const response = await page.goto(`${origin}${basePath}/${hash}`);
  assert.equal(response.status(), 200, 'Run npm run build to create the production static export first');
}

async function uploadReport(page, rows) {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: /Upload metrics files by dragging/ }).click(),
  ]);
  await chooser.setFiles({
    name: 'browser-smoke.ndjson',
    mimeType: 'application/x-ndjson',
    buffer: Buffer.from(rows.join('\n')),
  });
  await page.getByText(`Total rows: ${rows.length}`, { exact: true }).waitFor();
}

test('uploads a report through the metrics worker and renders the dashboard', { timeout: 45_000 }, () =>
  withPage(async page => {
    const workerPaths = [];
    page.on('worker', worker => workerPaths.push(new URL(worker.url()).pathname));
    await openExport(page);
    await uploadReport(page, [
      makeMetricLine({ user_id: 1, user_initiated_interaction_count: 7 }),
      makeMetricLine({ user_id: 2, user_initiated_interaction_count: 5 }),
    ]);
    await page.getByText(/^Reach uses 2 distinct users in the uploaded records/).waitFor();
    assert.ok(workerPaths.includes(`${basePath}/workers/metricsWorker.js`), 'The browser ran the bundled metrics worker');

    await page.getByRole('button', { name: 'Explore Adoption' }).click();
    const chart = page.locator('[data-component="ChartContainer"]')
      .filter({ has: page.getByRole('heading', { name: 'User Adoption Trend', exact: true }) })
      .locator('canvas');
    await chart.waitFor();
    await page.waitForFunction(canvas => {
      // A mounted canvas can still be blank if Chart.js did not draw.
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      return pixels.some((channel, index) => index % 4 === 3 && channel !== 0);
    }, await chart.elementHandle());
  }),
);

function waitForHash(page, hash) {
  return page.waitForFunction(expected => location.hash === expected, hash);
}

function waitForScroll(page, y) {
  return page.waitForFunction(expected => window.scrollY === expected, y);
}

function navigate(page, name) {
  return page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name, exact: true }).click();
}

test('keeps section and profile entries, Users state, focus, and scroll across Back and Forward', { timeout: 45_000 }, () =>
  withPage(async page => {
    await openExport(page, '#/users/4');
    await waitForHash(page, '');
    assert.equal(await page.evaluate(() => document.activeElement.tagName), 'BODY');
    const uploader = page.getByRole('heading', { name: 'GitHub Copilot Usage Metrics' });
    await uploader.waitFor();

    await uploadReport(page, Array.from({ length: 203 }, (_, index) => makeMetricLine({
      user_id: index + 1000,
      user_login: index === 202 ? 'excluded-login' : `synthetic-${String(index).padStart(3, '0')}`,
      user_initiated_interaction_count: 7,
      client_telemetry_present: index === 201,
    })));
    await waitForHash(page, '#/overview');
    await navigate(page, 'Users');
    await waitForHash(page, '#/users');
    const main = page.getByRole('main');
    const search = page.getByRole('searchbox', { name: 'Search by user login' });
    await search.waitFor();
    assert.equal(await main.evaluate(node => node === document.activeElement), true);
    assert.match(await page.locator('[aria-live="polite"]').filter({ hasText: /^Users · / }).textContent(), /^Users · /);
    await search.fill('synthetic');
    const telemetry = page.getByRole('checkbox', { name: 'Server Side Only Telemetry' });
    await telemetry.check();
    await page.getByRole('button', { name: 'User', exact: true }).click();
    await page.getByText('Showing 201 of 203 users', { exact: true }).waitFor();
    await page.getByRole('link', { name: 'Page 2' }).click();
    const lastPage = page.getByText('Showing 201-201 of 201 users', { exact: true });
    await lastPage.waitFor();
    const row = page.getByText('synthetic-000', { exact: true });
    await row.scrollIntoViewIfNeeded();
    const usersScroll = await page.evaluate(() => window.scrollY);
    assert.ok(usersScroll > 0);
    await row.click();
    await waitForHash(page, '#/users/1');
    const details = page.getByRole('navigation', { name: 'Breadcrumb' });
    await details.waitFor();
    await waitForScroll(page, 0);
    const browserState = await page.evaluate(() => `${location.href} ${JSON.stringify(history.state)} ${document.title}`);
    assert.doesNotMatch(browserState, /synthetic/);
    assert.deepEqual(await page.evaluate(() => Object.keys(history.state.metricsViewer).sort()), ['entry', 'parent', 'report']);

    await page.evaluate(() => window.scrollTo(0, 350));
    await waitForScroll(page, 350);
    await page.goBack();
    await waitForHash(page, '#/users');
    await lastPage.waitFor();
    await waitForScroll(page, usersScroll);
    assert.equal(await search.inputValue(), 'synthetic');
    assert.equal(await telemetry.isChecked(), true);
    await row.waitFor();

    await page.goForward();
    await details.waitFor();
    await waitForScroll(page, 350);
    await details.getByRole('button', { name: 'users', exact: true }).click();
    await waitForHash(page, '#/users');
    await waitForScroll(page, usersScroll);

    // A fresh Users entry must not inherit the older entry's position or filters.
    await navigate(page, 'Overview');
    await waitForHash(page, '#/overview');
    await navigate(page, 'Users');
    await search.waitFor();
    assert.equal(await search.inputValue(), '');
    await waitForScroll(page, 0);
    await page.goBack();
    await waitForHash(page, '#/overview');
    await page.goBack();
    await search.waitFor();
    await waitForScroll(page, usersScroll);
    assert.equal(await search.inputValue(), 'synthetic');
    await page.goBack();
    await waitForHash(page, '#/overview');
    await page.goBack();
    await uploader.waitFor();
    await waitForHash(page, '');
    await page.goForward();
    await waitForHash(page, '#/overview');
  }),
);

test('old entries show the uploader after a different report replaces the original', { timeout: 45_000 }, () =>
  withPage(async page => {
    await openExport(page);
    await uploadReport(page, [makeMetricLine()]);
    await navigate(page, 'Users');
    await waitForHash(page, '#/users');
    await page.getByRole('button', { name: 'Upload new file' }).click();
    await uploadReport(page, [makeMetricLine({ user_id: 2 }), makeMetricLine({ user_id: 3 })]);
    await waitForHash(page, '#/overview');
    await page.goBack();
    await waitForHash(page, '');
    await page.goBack();
    await waitForHash(page, '');
    await page.getByRole('heading', { name: 'GitHub Copilot Usage Metrics' }).waitFor();
    await page.goForward();
    await page.goForward();
    await waitForHash(page, '#/overview');
    await page.getByText('Total rows: 2', { exact: true }).waitFor();
  }),
);

test('Back can reenter a section before its first download completes', { timeout: 45_000 }, () =>
  withPage(async page => {
    await page.addInitScript(() => { window.requestIdleCallback = () => 0; });
    await openExport(page);
    await uploadReport(page, [makeMetricLine()]);
    await page.getByRole('button', { name: 'Explore Adoption' }).waitFor();

    const download = Promise.withResolvers();
    await page.route('**/_next/static/**/*.js', async route => {
      await download.promise;
      await route.fallback();
    });
    try {
      await navigate(page, 'Users');
      await page.getByText('Loading Users…', { exact: true }).waitFor();
      await navigate(page, 'Overview');
      await page.getByRole('button', { name: 'Explore Adoption' }).waitFor();
      await page.goBack();
      await waitForHash(page, '#/users');
      await page.getByText('Loading Users…', { exact: true }).waitFor();
      assert.equal(await page.getByRole('searchbox', { name: 'Search by user login' }).count(), 0);
    } finally {
      download.resolve();
    }
    await page.getByRole('searchbox', { name: 'Search by user login' }).waitFor();
    await waitForScroll(page, 0);
  }),
);

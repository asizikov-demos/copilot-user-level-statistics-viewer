import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { test } from 'node:test';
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

test('uploads a report through the metrics worker and renders the dashboard', { timeout: 45_000 }, async t => {
  const server = createServer(async (request, response) => {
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
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;

  const browser = await chromium.launch();
  const pageErrors = [];
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'en-US',
      timezoneId: 'UTC',
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    await context.route('**/*', route =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    const page = await context.newPage();
    page.setDefaultTimeout(8_000);
    page.on('pageerror', error => pageErrors.push(error));
    const workerPaths = [];
    page.on('worker', worker => workerPaths.push(new URL(worker.url()).pathname));

    const response = await page.goto(`${origin}${basePath}/`);
    assert.equal(response.status(), 200, 'Run npm run build to create the production static export first');

    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: /Upload metrics files by dragging/ }).click(),
    ]);
    const report = [
      makeMetricLine({ user_id: 1, user_initiated_interaction_count: 7 }),
      makeMetricLine({ user_id: 2, user_initiated_interaction_count: 5 }),
    ].join('\n');
    await chooser.setFiles({
      name: 'browser-smoke.ndjson',
      mimeType: 'application/x-ndjson',
      buffer: Buffer.from(report),
    });

    await page.getByText('Total rows: 2', { exact: true }).waitFor();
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
  } finally {
    await browser.close();
    assert.deepEqual(pageErrors, [], 'No uncaught page errors');
  }
});

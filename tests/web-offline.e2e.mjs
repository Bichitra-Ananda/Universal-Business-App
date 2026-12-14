import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';

const DIST_DIR = join(process.cwd(), 'dist', 'universal-business-app', 'browser');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function findBrowserExecutable() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const path of candidates) {
    if (existsSync(path)) {
      return path;
    }
  }
  throw new Error('No Chromium-based browser executable found for Web E2E verification.');
}

function startStaticServer() {
  const server = http.createServer((req, res) => {
    const reqUrl = (req.url || '/').split('?')[0];
    const safeRel = normalize(reqUrl).replace(/^(\.\.[/\\])+/, '');
    let targetPath = join(DIST_DIR, safeRel === '/' ? 'index.html' : safeRel);

    if (!existsSync(targetPath) || statSync(targetPath).isDirectory()) {
      // SPA fallback only for route paths without file extensions
      if (!extname(reqUrl)) {
        targetPath = join(DIST_DIR, 'index.html');
      } else {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
    }

    const ext = extname(targetPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(readFileSync(targetPath));
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

async function main() {
  if (!existsSync(join(DIST_DIR, 'index.html'))) {
    throw new Error(`Production build missing at ${DIST_DIR}. Run "npm run build" first.`);
  }

  const executablePath = findBrowserExecutable();
  const { server, port } = await startStaticServer();
  const baseUrl = `http://127.0.0.1:${port}`;
  const userDataDir = mkdtempSync(join(tmpdir(), 'uba-web-e2e-'));

  let serverClosed = false;
  const closeServer = () => {
    if (serverClosed) return Promise.resolve();
    serverClosed = true;
    return new Promise((resolve) => server.close(() => resolve()));
  };

  const context = await chromium.launchPersistentContext(userDataDir, {
    executablePath,
    headless: true,
    args: ['--no-first-run', '--no-default-browser-check'],
  });

  const errors = [];
  try {
    const page = context.pages()[0] || (await context.newPage());
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(`console.error: ${msg.text()}`);
      }
    });

    console.log('1. Navigating to production PWA at ' + baseUrl + '/welcome');
    await page.goto(`${baseUrl}/welcome`, { waitUntil: 'networkidle' });
    await page.waitForSelector('uba-welcome-page');

    console.log('2. Verifying automatic first-launch SQLite WASM + IndexedDB setup');
    await page.getByText('Database: ready').waitFor({ timeout: 10000 });
    await page
      .getByText('Initial local database was set up automatically')
      .waitFor({ timeout: 10000 });
    const initialDbUuid = (
      await page
        .locator('.uba-welcome__details div', { hasText: 'Database ID' })
        .locator('dd')
        .textContent()
    )?.trim();
    assert.ok(initialDbUuid && initialDbUuid !== '—', 'Initial Database UUID must be present');

    // Verify manifest & active Service Worker registration
    const manifestResp = await page.evaluate(async () => {
      const r = await fetch('/manifest.webmanifest');
      return { ok: r.ok, json: await r.json() };
    });
    assert.equal(manifestResp.ok, true, 'manifest.webmanifest must load');
    assert.equal(manifestResp.json.name, 'Universal Business App');

    const swReady = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      return Boolean(reg.active);
    });
    assert.equal(swReady, true, 'ngsw-worker.js must become active');

    // Reload once so the active Service Worker controls the page; verify reopen uses existing DB
    await page.reload({ waitUntil: 'networkidle' });
    const controlled = await page.evaluate(() => Boolean(navigator.serviceWorker.controller));
    assert.equal(controlled, true, 'Page must be controlled by Service Worker');
    await page
      .getByText('Existing local database reopened automatically')
      .waitFor({ timeout: 10000 });
    const swReloadUuid = (
      await page
        .locator('.uba-welcome__details div', { hasText: 'Database ID' })
        .locator('dd')
        .textContent()
    )?.trim();
    assert.equal(
      swReloadUuid,
      initialDbUuid,
      'Service Worker control reload must reuse the exact same database UUID',
    );

    console.log('3. Registering offline user and signing in');
    await page.getByRole('button', { name: 'Register Account' }).click();
    await page.waitForURL('**/register');

    await page.locator('input[placeholder="e.g. john.doe"]').fill('e2e_owner');
    await page.locator('input[placeholder="Enter a strong password"]').fill('StrongPass#2026');
    await page.locator('input[placeholder="Re-enter your password"]').fill('StrongPass#2026');
    await page.getByRole('button', { name: 'Create Account' }).click();

    await page.waitForURL('**/login**');
    await page.locator('input[placeholder="Enter your password"]').fill('StrongPass#2026');
    await page.getByRole('button', { name: 'Sign In' }).click();

    await page.waitForURL('**/dashboard');
    await page.getByText('e2e_owner').first().waitFor();

    console.log('4. Verifying full To-Do & Expenses CRUD + Settings persistence');
    await page.getByRole('link', { name: 'To-Do Manager' }).click();
    await page.waitForURL('**/todos');
    await page.getByRole('button', { name: 'New Task' }).click();
    await page
      .locator('input[placeholder="e.g. Review monthly supplier invoices"]')
      .fill('Audit Q4 Stock');
    await page.getByRole('dialog').getByRole('button', { name: 'Create Task' }).click();
    await page.getByText('Audit Q4 Stock').waitFor({ timeout: 5000 });

    await page.getByRole('link', { name: 'Expenses Manager' }).click();
    await page.waitForURL('**/expenses');
    await page.getByRole('button', { name: 'Add Expense' }).first().click();
    await page.locator('input[placeholder="e.g., Printer toner cartridge"]').fill('Office Coffee');
    await page.locator('input[placeholder="0.00"]').fill('45.50');
    await page.locator('.uba-dialog').getByRole('button', { name: 'Add Expense' }).click();
    await page.getByText('Office Coffee').waitFor({ timeout: 5000 });

    await page.getByRole('link', { name: 'Settings' }).click();
    await page.waitForURL('**/settings');
    await page.getByLabel('Theme', { exact: true }).selectOption('dark');
    await page.getByLabel('Currency Format').selectOption('INR');
    await page.getByRole('button', { name: 'Save Settings' }).click();
    await page.waitForFunction(
      () => document.documentElement.getAttribute('data-theme') === 'dark',
    );

    console.log('5. Reloading browser to verify automatic reopen of existing DB (no new DB)');
    await page.reload({ waitUntil: 'networkidle' });
    // Because DB auto-reopened before authGuard ran, browser lands directly on /login?returnUrl=%2Fsettings
    await page.waitForURL('**/login?returnUrl=%2Fsettings');
    await page.waitForFunction(
      () => document.documentElement.getAttribute('data-theme') === 'dark',
    );
    await page.goto(`${baseUrl}/welcome`, { waitUntil: 'networkidle' });
    await page.getByText('Database: ready').waitFor({ timeout: 10000 });
    await page
      .getByText('Existing local database reopened automatically')
      .waitFor({ timeout: 10000 });
    const reloadedDbUuid = (
      await page
        .locator('.uba-welcome__details div', { hasText: 'Database ID' })
        .locator('dd')
        .textContent()
    )?.trim();
    assert.equal(reloadedDbUuid, initialDbUuid, 'Reload must reopen the exact same database UUID');

    console.log('6. Stopping HTTP server + enabling browser offline mode');
    await closeServer();
    await context.setOffline(true);

    // Offline startup from Service Worker cache on deep route — opens existing DB automatically
    await page.goto(`${baseUrl}/welcome`, { waitUntil: 'domcontentloaded' });
    await page.getByText('Offline Mode').waitFor({ timeout: 10000 });
    await page.getByText('Database: ready').waitFor({ timeout: 10000 });
    await page
      .getByText('Existing local database reopened automatically')
      .waitFor({ timeout: 10000 });

    console.log(
      '7. Signing in offline and verifying persisted To-Dos, Expenses, and workspace routes',
    );
    await page.getByRole('button', { name: 'Go to Login' }).click();
    await page.waitForURL('**/login');
    await page.locator('input[placeholder="Enter your User ID"]').fill('e2e_owner');
    await page.locator('input[placeholder="Enter your password"]').fill('StrongPass#2026');
    await page.getByRole('button', { name: 'Sign In' }).click();

    await page.waitForURL('**/dashboard');
    await page.getByText('INR').first().waitFor();

    await page.getByRole('link', { name: 'To-Do Manager' }).click();
    await page.waitForURL('**/todos');
    await page.getByText('Audit Q4 Stock').waitFor({ timeout: 5000 });

    await page.getByRole('link', { name: 'Expenses Manager' }).click();
    await page.waitForURL('**/expenses');
    await page.getByText('Office Coffee').waitFor({ timeout: 5000 });

    await page.getByRole('link', { name: 'User Profile' }).click();
    await page.waitForURL('**/profile');
    await page.getByText('e2e_owner').first().waitFor();

    await page.getByRole('link', { name: 'Database' }).click();
    await page.waitForURL('**/database-management');
    await page.getByRole('button', { name: 'Verify Integrity' }).click();
    await page.getByText('Integrity OK').waitFor({ timeout: 10000 });

    console.log('8. Verifying offline backup download & restore');
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Create Backup' }).click();
    const download = await downloadPromise;
    const backupFilePath = join(userDataDir, download.suggestedFilename());
    await download.saveAs(backupFilePath);

    // Toggle theme to light, then restore backup to verify dark theme returns
    await page.getByRole('button', { name: 'Switch to light theme' }).click();
    await page.waitForFunction(
      () => document.documentElement.getAttribute('data-theme') === 'light',
    );

    const restoreInput = page.locator('input[accept=".json,application/json"]');
    await restoreInput.setInputFiles(backupFilePath);
    await page.getByRole('button', { name: 'Restore Backup' }).click();
    await page.waitForFunction(
      () => document.documentElement.getAttribute('data-theme') === 'dark',
    );

    assert.deepEqual(errors, [], `Unexpected browser errors: ${errors.join('; ')}`);
    console.log('ALL REAL CHROME OFFLINE PWA CHECKS PASSED!');
  } catch (err) {
    console.error('E2E failed at URL:', context.pages()[0]?.url(), 'Errors:', errors);
    throw err;
  } finally {
    await context.close();
    await closeServer();
    rmSync(userDataDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

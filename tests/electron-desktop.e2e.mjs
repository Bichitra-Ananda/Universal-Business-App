import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron as electron } from 'playwright-core';

function getElectronExecutable() {
  const exe = join(process.cwd(), 'node_modules', 'electron', 'dist', 'electron.exe');
  if (!existsSync(exe)) {
    throw new Error(`Electron binary not found at ${exe}`);
  }
  return exe;
}

async function launchDesktopApp(userDataDir, dataDir) {
  return electron.launch({
    executablePath: getElectronExecutable(),
    args: ['.'],
    env: {
      ...process.env,
      UBA_USER_DATA_DIR: userDataDir,
      UBA_DATA_DIR: dataDir,
    },
  });
}

async function main() {
  const mainEntry = join(process.cwd(), 'dist-electron', 'main', 'index.js');
  const webIndex = join(process.cwd(), 'dist', 'universal-business-app', 'browser', 'index.html');
  if (!existsSync(mainEntry) || !existsSync(webIndex)) {
    throw new Error(
      'Build both Angular ("npm run build") and Electron ("npm run electron:build") first.',
    );
  }

  const userDataDir = mkdtempSync(join(tmpdir(), 'uba-electron-chrome-'));
  const dataDir = mkdtempSync(join(tmpdir(), 'uba-electron-data-'));
  const errors = [];
  let app = null;

  try {
    console.log('1. Launching Electron Desktop app (first run)');
    app = await launchDesktopApp(userDataDir, dataDir);
    let page = await app.firstWindow();
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(`console.error: ${msg.text()}`);
      }
    });

    await page.waitForSelector('uba-welcome-page');
    const platformText = await page.locator('uba-welcome-page').textContent();
    assert.ok(platformText?.includes('electron'), 'Platform must detect electron');

    // Verify hardened security: no Node globals exposed in renderer
    const hasNodeRequire = await page.evaluate(() => typeof window.require !== 'undefined');
    assert.equal(hasNodeRequire, false, 'nodeIntegration must remain disabled in renderer');

    console.log('2. Creating native SQLite database via IPC');
    await page.getByRole('button', { name: 'Create Database' }).click();
    await page.getByText('Database: ready').waitFor({ timeout: 10000 });

    const expectedDbFile = join(dataDir, 'databases', 'universal_business_app.sqlite');
    assert.equal(existsSync(expectedDbFile), true, 'Native SQLite file must exist on Windows disk');

    console.log('3. Registering desktop user and signing in');
    await page.getByRole('button', { name: 'Register Account' }).click();
    await page.waitForURL('**/register');
    await page.locator('input[placeholder="e.g. john.doe"]').fill('win_owner');
    await page.locator('input[placeholder="Enter a strong password"]').fill('WinDesktop#2026');
    await page.locator('input[placeholder="Re-enter your password"]').fill('WinDesktop#2026');
    await page.getByRole('button', { name: 'Create Account' }).click();

    await page.waitForURL('**/login**');
    await page.locator('input[placeholder="Enter your password"]').fill('WinDesktop#2026');
    await page.getByRole('button', { name: 'Sign In' }).click();

    await page.waitForURL('**/dashboard');
    await page.getByText('win_owner').first().waitFor();

    console.log('4. Updating Settings (Dark Theme + EUR) and verifying integrity');
    await page.getByRole('link', { name: 'Settings' }).click();
    await page.waitForURL('**/settings');
    await page.getByLabel('Theme', { exact: true }).selectOption('dark');
    await page.getByLabel('Currency Format').selectOption('EUR');
    await page.getByRole('button', { name: 'Save Settings' }).click();
    await page.waitForFunction(
      () => document.documentElement.getAttribute('data-theme') === 'dark',
    );

    await page.getByRole('link', { name: 'Database' }).click();
    await page.waitForURL('**/database-management');
    await page.getByRole('button', { name: 'Verify Integrity' }).click();
    await page.getByText('Integrity OK').waitFor({ timeout: 10000 });

    console.log('5. Closing and restarting Electron Desktop app to verify persistence');
    await app.close();
    app = null;

    app = await launchDesktopApp(userDataDir, dataDir);
    page = await app.firstWindow();
    page.on('pageerror', (err) => errors.push(`restart pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(`restart console.error: ${msg.text()}`);
      }
    });

    await page.waitForSelector('uba-welcome-page');
    await page.getByRole('button', { name: 'Open Database' }).click();
    await page.getByText('Database: ready').waitFor({ timeout: 10000 });
    await page.waitForFunction(
      () => document.documentElement.getAttribute('data-theme') === 'dark',
    );

    await page.getByRole('button', { name: 'Go to Login' }).click();
    await page.waitForURL('**/login');
    await page.locator('input[placeholder="Enter your User ID"]').fill('win_owner');
    await page.locator('input[placeholder="Enter your password"]').fill('WinDesktop#2026');
    await page.getByRole('button', { name: 'Sign In' }).click();

    await page.waitForURL('**/dashboard');
    await page.getByText('EUR').first().waitFor();

    await app.close();
    app = null;
    assert.deepEqual(errors, [], `Unexpected Electron renderer errors: ${errors.join('; ')}`);
    console.log('ALL REAL ELECTRON DESKTOP CHECKS PASSED!');
  } finally {
    if (app) {
      await app.close().catch(() => {});
    }
    for (const dir of [userDataDir, dataDir]) {
      try {
        rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      } catch {
        // Ignore transient Windows file lock on temp cleanup
      }
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

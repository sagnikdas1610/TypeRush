import { expect, test } from '@playwright/test';

const BASE_URL = 'http://127.0.0.1:4179';

test.describe('Phase 15 QA, Accessibility & Public Route Checks', () => {
  test('renders desktop landing/login page cleanly with valid title, heading, and zero uncaught errors', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1366, height: 820 },
      hasTouch: false,
      isMobile: false,
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
    });
    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'platform', { get: () => 'Win32' });
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 0 });
    });
    const page = await context.newPage();

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveTitle(/TypeRush/i);
    await expect(page.getByRole('heading', { name: 'Sign In to Play' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Continue with Google/i })).toBeVisible();

    expect(pageErrors).toEqual([]);
    await context.close();
  });

  test('applies persisted dark theme pre-paint cleanly on reload', async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 760 },
      hasTouch: false,
      isMobile: false,
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
    });
    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'platform', { get: () => 'Win32' });
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 0 });
      window.localStorage.setItem('typerush_theme', 'dark');
    });
    const page = await context.newPage();

    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Sign In to Play' })).toBeVisible();
    const themeAttr = await page.evaluate(() => document.documentElement.dataset.theme);
    const hasDarkClass = await page.evaluate(() =>
      document.documentElement.classList.contains('dark'),
    );
    expect(themeAttr).toBe('dark');
    expect(hasDarkClass).toBe(true);

    await context.close();
  });

  test('renders public receipt route outside AuthGuard gracefully for unavailable/private receipts', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      hasTouch: false,
      isMobile: false,
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
    });
    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'platform', { get: () => 'Win32' });
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 0 });
    });
    const page = await context.newPage();

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(`${BASE_URL}/receipt/tr_nonexistent_check`, {
      waitUntil: 'domcontentloaded',
    });
    await expect(
      page.getByRole('heading', { name: /Receipt Unavailable or Private/i }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: /Open TypeRush 2\.0/i })).toBeVisible();
    expect(pageErrors).toEqual([]);

    await context.close();
  });
});

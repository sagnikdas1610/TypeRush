import { expect, test } from '@playwright/test';

test.describe('Desktop-Only Access Restriction', () => {
  test('allows Windows desktop at standard viewport', async ({ browser }) => {
    const context = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
      viewport: { width: 1440, height: 900 },
      hasTouch: false,
      isMobile: false,
    });
    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'platform', { get: () => 'Win32' });
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 0 });
    });

    const page = await context.newPage();
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Sign In to Play' })).toBeVisible();
    await expect(page.getByText('Desktop or Laptop Required')).not.toBeVisible();
    await context.close();
  });

  test('allows resized small desktop browser window on Windows without blocking', async ({ browser }) => {
    const context = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
      viewport: { width: 500, height: 700 },
      hasTouch: false,
      isMobile: false,
    });
    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'platform', { get: () => 'Win32' });
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 0 });
    });

    const page = await context.newPage();
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Sign In to Play' })).toBeVisible();
    await expect(page.getByText('Desktop or Laptop Required')).not.toBeVisible();
    await context.close();
  });

  test('allows macOS desktop and MacBook', async ({ browser }) => {
    const context = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
      viewport: { width: 1440, height: 900 },
      hasTouch: false,
      isMobile: false,
    });
    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' });
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 0 });
    });

    const page = await context.newPage();
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Sign In to Play' })).toBeVisible();
    await context.close();
  });

  test('blocks Android smartphone', async ({ browser }) => {
    const context = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Mobile Safari/537.36',
      viewport: { width: 412, height: 915 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Desktop or Laptop Required' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Primary Navigation' })).toHaveCount(0);
    await context.close();
  });

  test('blocks iPhone', async ({ browser }) => {
    const context = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
      viewport: { width: 393, height: 852 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Desktop or Laptop Required' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Primary Navigation' })).toHaveCount(0);
    await context.close();
  });

  test('blocks iPad in landscape and iPadOS Desktop Mode', async ({ browser }) => {
    const context = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
      viewport: { width: 1366, height: 1024 },
      hasTouch: true,
      isMobile: false,
    });
    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' });
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 });
    });

    const page = await context.newPage();
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Desktop or Laptop Required' })).toBeVisible();
    await expect(page.getByText('Detected: iPad (Desktop Mode)')).toBeVisible();
    await context.close();
  });

  test('blocks Android tablet even in landscape mode', async ({ browser }) => {
    const context = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; SM-X810) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
      viewport: { width: 1280, height: 800 },
      hasTouch: true,
      isMobile: false,
    });
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Desktop or Laptop Required' })).toBeVisible();
    await expect(page.getByText('Detected: Android Tablet')).toBeVisible();
    await context.close();
  });
});

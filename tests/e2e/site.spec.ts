import { test, expect } from '@playwright/test';

test('GitHub Pages landing works at the project path on mobile, tablet and desktop', async ({
  page,
}) => {
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('http://127.0.0.1:45901/orluma/');
    await expect(page.getByRole('heading', { level: 1, name: /Your work/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Fork on GitHub/ }).first()).toHaveAttribute(
      'href',
      'https://github.com/mariiateslia/orluma/fork',
    );
    await expect(page.getByRole('link', { name: 'Self-hosting guide' })).toHaveAttribute(
      'href',
      './self-hosting.html',
    );
    const size = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
    }));
    expect(size.content).toBeLessThanOrEqual(size.viewport + 1);
  }
});

test('self-hosting guide is keyboard reachable and honors reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('http://127.0.0.1:45901/orluma/self-hosting.html');
  await expect(page.getByRole('heading', { level: 1, name: /Run it/ })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.locator(':focus')).toHaveText('Skip to content');
  await page.keyboard.press('Tab');
  await expect(page.locator(':focus')).toHaveAttribute('aria-label', 'Orluma home');
  const motion = await page
    .locator('.rail')
    .first()
    .evaluate((element) => getComputedStyle(element).transitionDuration);
  expect(motion).toBe('0s');
  await expect(page.getByRole('link', { name: /Fork on GitHub/ }).first()).toBeVisible();
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    const size = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
    }));
    expect(size.content).toBeLessThanOrEqual(size.viewport + 1);
  }
});

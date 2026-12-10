import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: '320px-min', width: 320, height: 640 },
  { name: '375px-mobile', width: 375, height: 812 },
  { name: '768px-tablet', width: 768, height: 1024 },
  { name: '1440px-desktop', width: 1440, height: 900 },
  { name: '2560px-4k', width: 2560, height: 1440 },
];

for (const vp of VIEWPORTS) {
  test(`renders P0 scaffold cleanly without overflow at ${vp.name}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(msg.text());
      }
    });

    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/');

    await expect(page.getByRole('heading', { name: 'ASCIIFY' })).toBeVisible();
    await expect(page.locator('.terminal-empty')).toContainText('$ drop an image or press Go live');

    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    expect(overflow).toBe(false);
    expect(errors).toEqual([]);
  });
}

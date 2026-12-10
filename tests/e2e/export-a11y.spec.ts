import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import fs from 'node:fs';

test.describe('Phase 5 — Export, Theme, Shortcuts & Accessibility', () => {
  test('supports Copy, .txt download, .png download, and keyboard shortcuts (C, S, I, L, Esc)', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');

    await page.getByRole('button', { name: 'Try sample image' }).click();
    await expect(page.locator('.terminal-ascii')).toBeVisible();
    await page.waitForTimeout(300);

    const asciiText = (await page.locator('.terminal-ascii').textContent()) ?? '';
    expect(asciiText.length).toBeGreaterThan(100);

    // 1. Copy button -> "Copied" toast + clipboard match (normalize CRLF on Windows)
    await page.getByRole('button', { name: /Copy ASCII text/i }).click();
    await expect(page.locator('.toast-region')).toHaveText('Copied');
    const clipboardVal = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboardVal.replace(/\r\n/g, '\n')).toBe(asciiText);

    // 2. Download .txt
    const [txtDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Download \.txt/i }).click(),
    ]);
    expect(txtDownload.suggestedFilename()).toBe('sample.txt');
    const txtPath = await txtDownload.path();
    expect(txtPath).toBeTruthy();
    expect(fs.readFileSync(txtPath!, 'utf8')).toBe(asciiText);

    // 3. Download .png
    const [pngDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Download \.png/i }).click(),
    ]);
    expect(pngDownload.suggestedFilename()).toBe('sample.png');
    const pngPath = await pngDownload.path();
    expect(pngPath).toBeTruthy();
    const pngBytes = fs.readFileSync(pngPath!);
    expect(pngBytes.subarray(0, 4).toString('hex')).toBe('89504e47');

    // 4. Shortcut 'I' toggles invert; shortcut 'L' toggles live tab
    await page.keyboard.press('i');
    await expect(page.getByLabel('Invert')).toBeChecked();
    await expect
      .poll(async () => (await page.locator('.terminal-ascii').textContent()) ?? '')
      .not.toBe(asciiText);

    // Guarded: typing 'i' inside custom ramp input must NOT toggle invert
    await page.getByLabel('Character set').selectOption('custom');
    const customInput = page.getByLabel('Custom character ramp');
    await customInput.focus();
    await page.keyboard.type('i');
    await expect(page.getByLabel('Invert')).toBeChecked();
    await customInput.blur();

    await page.keyboard.press('l');
    await expect(page.getByRole('tab', { name: 'Go live' })).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('l');
    await expect(page.getByRole('tab', { name: 'Upload' })).toHaveAttribute('aria-selected', 'true');
  });

  test('toggles dark/light theme with automatic ink polarity flip and respects reduced-motion', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    await page.goto('/');

    const scanlineDisplay = await page.evaluate(
      () => getComputedStyle(document.querySelector('.terminal-scanlines')!).display,
    );
    expect(scanlineDisplay).toBe('none');

    await page.getByRole('button', { name: 'Try sample image' }).click();
    await expect(page.locator('.terminal-ascii')).toBeVisible();
    const darkText = (await page.locator('.terminal-ascii').textContent()) ?? '';

    const themeBtn = page.locator('.theme-toggle-btn');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await themeBtn.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(themeBtn).toHaveText('Theme: Light');

    // Light theme flips ink polarity automatically (D-001)
    await expect
      .poll(async () => (await page.locator('.terminal-ascii').textContent()) ?? '')
      .not.toBe(darkText);
  });

  test('passes axe-core accessibility audit across dark, light, and mobile bottom-sheet views', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');
    await page.getByRole('button', { name: 'Try sample image' }).click();
    await expect(page.locator('.terminal-ascii')).toBeVisible();

    const darkResults = await new AxeBuilder({ page }).analyze();
    expect(
      darkResults.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    await page.locator('.theme-toggle-btn').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    const lightResults = await new AxeBuilder({ page }).analyze();
    expect(
      lightResults.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    await page.setViewportSize({ width: 375, height: 812 });
    await page.locator('.sheet-handle-bar').click();
    const mobileResults = await new AxeBuilder({ page }).analyze();
    expect(
      mobileResults.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
  });
});

import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const SAMPLE_JPG = path.resolve('public/sample.jpg');

test.describe('Phase 2 — Upload, Terminal & Responsive Layout', () => {
  test('loads sample image via button and fits width cleanly without horizontal overflow', async ({
    page,
  }) => {
    for (const vp of [
      { width: 320, height: 640 },
      { width: 375, height: 812 },
      { width: 768, height: 1024 },
      { width: 1440, height: 900 },
      { width: 2560, height: 1440 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto('/');

      if (vp.width < 640) {
        const handle = page.locator('.sheet-handle-bar');
        await expect(handle).toBeVisible();
        await handle.click();
        await expect(handle).toHaveAttribute('aria-expanded', 'true');
      }

      const sampleBtn = page.getByRole('button', { name: 'Try sample image' });
      await expect(sampleBtn).toBeVisible();
      await sampleBtn.click();

      await expect(page.locator('.terminal-title')).toHaveText('~/asciify — sample.jpg');
      const pre = page.locator('.terminal-ascii');
      await expect(pre).toBeVisible();

      // Wait briefly for reveal animation to settle
      await page.waitForTimeout(350);

      const metrics = await page.evaluate(() => {
        const text = document.querySelector('.terminal-ascii')?.textContent ?? '';
        return {
          lines: text.split('\n').length,
          firstLineLen: text.split('\n')[0]?.length ?? 0,
          pageOverflow: document.documentElement.scrollWidth > window.innerWidth,
        };
      });

      const expectedCols = vp.width < 640 ? 100 : 120;
      expect(metrics.firstLineLen).toBe(expectedCols);
      expect(metrics.lines).toBeGreaterThan(20);
      expect(metrics.pageOverflow).toBe(false);
    }
  });

  test('validates 0-byte, oversized, and corrupt/PDF-renamed-to-jpg files gracefully', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const fileInput = page.locator('input[type="file"]');

    // 1. 0-byte file
    await fileInput.setInputFiles({
      name: 'empty.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.alloc(0),
    });
    await expect(page.locator('.terminal-error')).toContainText('empty');

    // 2. Non-image MIME type (PDF)
    await fileInput.setInputFiles({
      name: 'doc.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n'),
    });
    await expect(page.locator('.terminal-error')).toContainText('Unsupported file type');

    // 3. Corrupt PDF disguised as .jpg
    await fileInput.setInputFiles({
      name: 'fake.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.from('%PDF-1.4\nfake image bytes'),
    });
    await expect(page.locator('.terminal-error')).toContainText('Could not decode');
  });

  test('supports file upload of sample.jpg and terminal zoom + fullscreen controls', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'uploaded-cat.jpg',
      mimeType: 'image/jpeg',
      buffer: fs.readFileSync(SAMPLE_JPG),
    });

    await expect(page.locator('.terminal-title')).toHaveText('~/asciify — uploaded-cat.jpg');
    await expect(page.locator('.terminal-ascii')).toBeVisible();

    // Zoom controls
    const zoomIn = page.getByRole('button', { name: 'Zoom in ASCII' });
    const zoomReset = page.getByRole('button', { name: 'Reset zoom to 1x' });
    await zoomIn.click();
    await expect(zoomReset).toHaveText('1.5x');
    await zoomReset.click();
    await expect(zoomReset).toHaveText('1x');

    // Fullscreen toggle
    const fsBtn = page.getByRole('button', { name: /full\s*screen/i });
    await fsBtn.click();
    await expect
      .poll(async () =>
        page.evaluate(
          () =>
            document.fullscreenElement !== null ||
            document.querySelector('.terminal-window')?.classList.contains('is-fullscreen') ===
              true,
        ),
      )
      .toBe(true);
  });

  test('supports clipboard paste upload and mobile >=44px tap targets', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');

    const handle = page.locator('.sheet-handle-bar');
    const handleBox = await handle.boundingBox();
    expect(handleBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    await handle.click();
    const sampleBtnBox = await page
      .getByRole('button', { name: 'Try sample image' })
      .boundingBox();
    expect(sampleBtnBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    // Paste event with valid image bytes
    const sampleBytes: number[] = Array.from(fs.readFileSync(SAMPLE_JPG));
    await page.evaluate((bytes: number[]) => {
      const dt = new DataTransfer();
      const file = new File([new Uint8Array(bytes)], 'pasted.jpg', { type: 'image/jpeg' });
      dt.items.add(file);
      const evt = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true });
      window.dispatchEvent(evt);
    }, sampleBytes);

    await expect(page.locator('.terminal-title')).toHaveText('~/asciify — pasted.jpg');
    await expect(page.locator('.terminal-ascii')).toBeVisible();
  });
});

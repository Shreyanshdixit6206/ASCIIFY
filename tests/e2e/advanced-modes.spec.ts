import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Phase 6 — Advanced Conversion Modes (Color, Edges, Dither)', () => {
  test('renders Color ASCII onto canvas, Sobel Edges glyphs, and Dithered binary gradients', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');

    // Upload a colorful test image (red square left, blue-cyan gradient right)
    await page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 160;
      canvas.height = 100;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, 160, 100);
      ctx.fillStyle = '#ff3344';
      ctx.fillRect(10, 10, 60, 80);
      const grad = ctx.createLinearGradient(80, 0, 150, 100);
      grad.addColorStop(0, '#00e5ff');
      grad.addColorStop(1, '#334455');
      ctx.fillStyle = grad;
      ctx.fillRect(80, 10, 70, 80);

      const blob = await new Promise<Blob>((resolve) =>
        canvas.toBlob((b) => resolve(b!), 'image/png'),
      );
      const dt = new DataTransfer();
      dt.items.add(new File([blob], 'color-test.png', { type: 'image/png' }));
      const input = document.querySelector('input[type="file"]') as HTMLInputElement;
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });

    await expect(page.locator('.terminal-title')).toHaveText('~/asciify — color-test.png');
    await expect(page.locator('.terminal-ascii')).toBeVisible();

    // 1. Edges mode emits Sobel directional glyphs
    await page.getByLabel('Edges').check();
    await expect
      .poll(async () => {
        const txt = (await page.locator('.terminal-ascii').textContent()) ?? '';
        return /[|/\\_-]/.test(txt);
      })
      .toBe(true);
    await page.getByLabel('Edges').uncheck();

    // 2. Dither mode with binary ramp
    await page.getByLabel('Character set').selectOption('binary');
    await page.getByLabel('Dither').check();
    await expect
      .poll(async () => {
        const txt = (await page.locator('.terminal-ascii').textContent()) ?? '';
        return txt.includes('1') && txt.includes('0');
      })
      .toBe(true);
    await page.getByLabel('Dither').uncheck();
    await page.getByLabel('Character set').selectOption('standard');

    // 3. Color mode switches to canvas and renders colored pixels
    await page.getByRole('checkbox', { name: 'Color' }).check();
    const colorCanvas = page.locator('.terminal-color-canvas');
    await expect(colorCanvas).toBeVisible();
    await expect(page.locator('.terminal-ascii')).toBeHidden();

    const hasColoredPixels = await page.evaluate(() => {
      const c = document.querySelector('.terminal-color-canvas') as HTMLCanvasElement;
      const ctx = c.getContext('2d');
      if (!ctx || c.width === 0 || c.height === 0) return false;
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i] ?? 0;
        const g = data[i + 1] ?? 0;
        const b = data[i + 2] ?? 0;
        if (Math.abs(r - g) > 25 || Math.abs(g - b) > 25) {
          return true;
        }
      }
      return false;
    });
    expect(hasColoredPixels).toBe(true);

    // 4. Download colored PNG
    const [pngDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Download \.png/i }).click(),
    ]);
    expect(pngDownload.suggestedFilename()).toBe('color-test.png');

    // 5. No horizontal overflow & axe-core clean with advanced toggles visible
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);

    const axe = await new AxeBuilder({ page }).analyze();
    expect(
      axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
  });
});

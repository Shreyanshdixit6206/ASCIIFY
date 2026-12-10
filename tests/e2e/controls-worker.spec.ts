import { expect, test } from '@playwright/test';

test.describe('Phase 3 — Controls, Web Worker & Performance', () => {
  test('updates ASCII output live across sliders, ramps, custom charset, invert, and reset', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    await page.getByRole('button', { name: 'Load sample image' }).click();
    await expect(page.locator('.terminal-ascii')).toBeVisible();
    await page.waitForTimeout(300);

    const initialText = (await page.locator('.terminal-ascii').textContent()) ?? '';

    // Change width to 60 cols
    const colsSlider = page.getByLabel('Width in columns');
    await colsSlider.fill('60');
    await colsSlider.dispatchEvent('input');
    await expect(page.locator('.control-value').first()).toHaveText('60 cols');
    await expect
      .poll(async () => {
        const txt = (await page.locator('.terminal-ascii').textContent()) ?? '';
        return txt.split('\n')[0]?.length ?? 0;
      })
      .toBe(60);

    // Change ramp to binary ("10 ")
    await page.getByLabel('Character set').selectOption('binary');
    await expect
      .poll(async () => {
        const txt = (await page.locator('.terminal-ascii').textContent()) ?? '';
        return /^[01 \n]+$/.test(txt) && txt.length > 0;
      })
      .toBe(true);

    // Custom ramp validation (<2 unique chars shows hint, >=2 updates output)
    await page.getByLabel('Character set').selectOption('custom');
    const customInput = page.getByLabel('Custom character ramp');
    await customInput.fill('a');
    await expect(page.locator('.control-hint')).toBeVisible();
    await customInput.fill('XY ');
    await expect(page.locator('.control-hint')).toBeHidden();
    await expect
      .poll(async () => {
        const txt = (await page.locator('.terminal-ascii').textContent()) ?? '';
        return /^[XY \n]+$/.test(txt) && txt.length > 0;
      })
      .toBe(true);

    // Invert changes output
    const preInvert = (await page.locator('.terminal-ascii').textContent()) ?? '';
    await page.getByLabel('Invert').check();
    await expect
      .poll(async () => (await page.locator('.terminal-ascii').textContent()) ?? '')
      .not.toBe(preInvert);

    // Reset restores defaults (120 cols, standard ramp, uninverted)
    await page.getByRole('button', { name: 'Reset settings' }).click();
    await expect
      .poll(async () => (await page.locator('.terminal-ascii').textContent()) ?? '')
      .toBe(initialText);
  });

  test('persists settings across page reloads via localStorage', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const colsSlider = page.getByLabel('Width in columns');
    await colsSlider.fill('84');
    await colsSlider.dispatchEvent('input');
    await page.getByLabel('Character set').selectOption('blocks');
    await page.getByLabel('Invert').check();

    await page.reload();

    await expect(page.getByLabel('Width in columns')).toHaveValue('84');
    await expect(page.getByLabel('Character set')).toHaveValue('blocks');
    await expect(page.getByLabel('Invert')).toBeChecked();
  });

  test('converts 1 MP, 4 MP, and 4000px (12 MP) images at 120 cols under 200 ms', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const timings = await page.evaluate(async () => {
      const sizes = [
        { label: '1MP', w: 1000, h: 1000 },
        { label: '4MP', w: 2000, h: 2000 },
        { label: '12MP-4000px', w: 4000, h: 3000 },
      ];
      const results: Array<{ label: string; workerMs: number; totalMs: number }> = [];

      for (const s of sizes) {
        const canvas = document.createElement('canvas');
        canvas.width = s.w;
        canvas.height = s.h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('No 2D context');
        const grad = ctx.createLinearGradient(0, 0, s.w, s.h);
        grad.addColorStop(0, '#000000');
        grad.addColorStop(1, '#ffffff');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, s.w, s.h);

        const blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error('toBlob failed'))),
            'image/png',
          ),
        );
        const file = new File([blob], `${s.label}.png`, { type: 'image/png' });

        const t0 = performance.now();
        const dt = new DataTransfer();
        dt.items.add(file);
        const input = document.querySelector('input[type="file"]') as HTMLInputElement;
        input.files = dt.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));

        await new Promise<void>((resolve) => {
          const check = (): void => {
            const title = document.querySelector('.terminal-title')?.textContent ?? '';
            if (title.includes(s.label)) {
              resolve();
            } else {
              requestAnimationFrame(check);
            }
          };
          requestAnimationFrame(check);
        });
        const totalMs = performance.now() - t0;
        const workerMs = Number(
          (document.querySelector('.terminal-window') as HTMLElement)?.dataset.convertMs ?? 0,
        );
        results.push({ label: s.label, workerMs, totalMs });
      }
      return results;
    });

    console.log('Conversion timings (120 cols):', timings);
    const large = timings.find((t) => t.label === '12MP-4000px');
    expect(large).toBeDefined();
    expect(large!.workerMs).toBeLessThan(200);
  });
});

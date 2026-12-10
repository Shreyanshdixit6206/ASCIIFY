import { expect, test } from '@playwright/test';

test.use({
  permissions: ['camera'],
  launchOptions: {
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
    ],
  },
});

test.describe('Phase 4 — Live Webcam Mode', () => {
  test('streams live ASCII frames with FPS counter, caps width at 160, snapshots, and records .webm', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // Switch to [Go live]
    await page.getByRole('tab', { name: 'Go live' }).click();
    await expect(page.getByText('Processed on your device. Nothing is uploaded.')).toBeVisible();
    await expect(page.getByLabel('Width in columns')).toHaveAttribute('max', '160');

    // Track MediaStreamTrack.stop() calls cleanly
    await page.evaluate(() => {
      (window as unknown as { __stoppedTrackCount: number }).__stoppedTrackCount = 0;
      const origGetUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (constraints) => {
        const stream = await origGetUserMedia(constraints);
        for (const track of stream.getTracks()) {
          const origStop = track.stop.bind(track);
          track.stop = () => {
            (window as unknown as { __stoppedTrackCount: number }).__stoppedTrackCount += 1;
            origStop();
          };
        }
        return stream;
      };
    });

    await page.getByRole('button', { name: 'Start camera' }).click();
    await expect(page.locator('.terminal-title')).toContainText('~/asciify — live ·');
    await expect(page.locator('.terminal-ascii')).toBeVisible();

    // Wait for FPS telemetry update
    await expect(page.locator('.terminal-title')).toContainText('fps');

    // Record briefly and verify download (.webm)
    const recordBtn = page.getByRole('button', { name: 'Record ASCII video' });
    await recordBtn.click();
    await expect(recordBtn).toHaveClass(/is-recording/);
    await page.waitForTimeout(500);
    const [download] = await Promise.all([page.waitForEvent('download'), recordBtn.click()]);
    expect(download.suggestedFilename()).toMatch(/^asciify-live\.(webm|mp4)$/);

    // Capture snapshot -> stops stream & switches to Upload mode
    await page.getByRole('button', { name: 'Capture snapshot' }).click();
    await expect(page.locator('.terminal-title')).toHaveText('~/asciify — snapshot.png');
    await expect(page.getByRole('tab', { name: 'Upload' })).toHaveAttribute('aria-selected', 'true');

    const stoppedCount = await page.evaluate(
      () => (window as unknown as { __stoppedTrackCount: number }).__stoppedTrackCount,
    );
    expect(stoppedCount).toBeGreaterThanOrEqual(1);
  });

  test('stops all camera tracks when Stop is clicked or switching tabs', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    await page.evaluate(() => {
      (window as unknown as { __stopped: number }).__stopped = 0;
      const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (c) => {
        const stream = await orig(c);
        for (const t of stream.getTracks()) {
          const origStop = t.stop.bind(t);
          t.stop = () => {
            (window as unknown as { __stopped: number }).__stopped += 1;
            origStop();
          };
        }
        return stream;
      };
    });

    await page.getByRole('tab', { name: 'Go live' }).click();
    await page.getByRole('button', { name: 'Start camera' }).click();
    await expect(page.locator('.terminal-ascii')).toBeVisible();

    // Stop via tab switch back to Upload
    await page.getByRole('tab', { name: 'Upload' }).click();
    const stoppedAfterTab = await page.evaluate(
      () => (window as unknown as { __stopped: number }).__stopped,
    );
    expect(stoppedAfterTab).toBeGreaterThanOrEqual(1);
  });

  test('displays helpful in-terminal errors for permission denied, no camera, and busy camera', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.getByRole('tab', { name: 'Go live' }).click();

    for (const errCase of [
      { name: 'NotAllowedError', match: /permission denied/i },
      { name: 'NotFoundError', match: /no camera found/i },
      { name: 'NotReadableError', match: /in use/i },
    ]) {
      await page.evaluate((name) => {
        navigator.mediaDevices.getUserMedia = async () => {
          const err = new Error(name);
          err.name = name;
          throw err;
        };
      }, errCase.name);

      await page.getByRole('button', { name: 'Start camera' }).click();
      await expect(page.locator('.terminal-error')).toContainText(errCase.match);
    }
  });
});

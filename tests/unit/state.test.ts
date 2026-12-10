import { describe, expect, it, vi } from 'vitest';
import {
  STORAGE_KEY,
  createSettingsStore,
  sanitizeSettings,
} from '../../src/state';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => Array.from(map.keys())[i] ?? null,
    removeItem: (k) => {
      map.delete(k);
    },
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

describe('state store', () => {
  it('sanitizes and clamps out-of-range settings safely', () => {
    const clamped = sanitizeSettings(
      {
        cols: 999,
        contrast: -500,
        brightness: 400,
        rampId: 'nonexistent',
        invert: 'yes',
        theme: 'light',
      },
      375,
    );
    expect(clamped.cols).toBe(300);
    expect(clamped.contrast).toBe(-100);
    expect(clamped.brightness).toBe(100);
    expect(clamped.rampId).toBe('standard');
    expect(clamped.invert).toBe(false);
    expect(clamped.theme).toBe('light');

    const mobileDefaults = sanitizeSettings(null, 375);
    expect(mobileDefaults.cols).toBe(100);
  });

  it('persists updates to storage, notifies subscribers, and resets preserving theme', () => {
    const storage = createMemoryStorage();
    const store = createSettingsStore(storage, 1440);
    const spy = vi.fn();
    store.subscribe(spy);

    store.update({ cols: 80, contrast: 25, theme: 'light', rampId: 'blocks' });
    expect(spy).toHaveBeenCalledTimes(1);

    // Reloading into a new store instance recovers persisted settings
    const reloaded = createSettingsStore(storage, 1440);
    expect(reloaded.get()).toMatchObject({
      cols: 80,
      contrast: 25,
      theme: 'light',
      rampId: 'blocks',
    });

    // Reset restores defaults while keeping active theme
    const afterReset = reloaded.reset();
    expect(afterReset.cols).toBe(120);
    expect(afterReset.contrast).toBe(0);
    expect(afterReset.rampId).toBe('standard');
    expect(afterReset.theme).toBe('light');
    expect(storage.getItem(STORAGE_KEY)).toContain('"theme":"light"');
  });

  it('recovers gracefully when storage contains corrupt JSON', () => {
    const storage = createMemoryStorage();
    storage.setItem(STORAGE_KEY, '{bad json');
    const store = createSettingsStore(storage, 375);
    expect(store.get().cols).toBe(100);
  });
});

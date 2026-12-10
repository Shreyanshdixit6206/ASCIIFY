import { describe, expect, it } from 'vitest';
import { MAX_FILE_SIZE_BYTES, validateImageFile } from '../../src/ui/dropzone';

describe('dropzone validation', () => {
  it('accepts valid JPG, PNG, WebP, and GIF files up to 20 MB', () => {
    expect(validateImageFile({ size: 1024, type: 'image/jpeg', name: 'cat.jpg' })).toEqual({
      valid: true,
    });
    expect(validateImageFile({ size: 2048, type: 'image/png', name: 'logo.png' })).toEqual({
      valid: true,
    });
    expect(validateImageFile({ size: 4096, type: 'image/webp', name: 'pic.webp' })).toEqual({
      valid: true,
    });
    expect(
      validateImageFile({ size: MAX_FILE_SIZE_BYTES, type: 'image/gif', name: 'anim.gif' }),
    ).toEqual({ valid: true });
  });

  it('rejects 0-byte files, >20 MB files, and non-image MIME types', () => {
    const empty = validateImageFile({ size: 0, type: 'image/jpeg', name: 'empty.jpg' });
    expect(empty.valid).toBe(false);
    expect(empty.reason).toMatch(/empty/i);

    const huge = validateImageFile({
      size: MAX_FILE_SIZE_BYTES + 1,
      type: 'image/png',
      name: 'huge.png',
    });
    expect(huge.valid).toBe(false);
    expect(huge.reason).toMatch(/20 MB/i);

    const pdf = validateImageFile({ size: 5000, type: 'application/pdf', name: 'doc.pdf' });
    expect(pdf.valid).toBe(false);
    expect(pdf.reason).toMatch(/Unsupported file type/i);
  });
});

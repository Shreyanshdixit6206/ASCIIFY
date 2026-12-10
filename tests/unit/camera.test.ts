import { describe, expect, it } from 'vitest';
import { classifyCameraError } from '../../src/live/camera';

describe('camera error classification', () => {
  it('maps NotAllowedError, NotFoundError, NotReadableError, and OverconstrainedError cleanly', () => {
    const denied = new Error('Permission denied');
    denied.name = 'NotAllowedError';
    expect(classifyCameraError(denied)).toMatch(/permission denied/i);

    const notFound = new Error('No device');
    notFound.name = 'NotFoundError';
    expect(classifyCameraError(notFound)).toMatch(/no camera found/i);

    const busy = new Error('Device in use');
    busy.name = 'NotReadableError';
    expect(classifyCameraError(busy)).toMatch(/in use/i);

    const over = new Error('Constraints');
    over.name = 'OverconstrainedError';
    expect(classifyCameraError(over)).toMatch(/unavailable/i);
  });
});

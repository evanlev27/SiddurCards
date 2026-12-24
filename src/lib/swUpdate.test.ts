import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { watchForUpdates } from './swUpdate';

let onVisibility: () => void;
const doc = { visibilityState: 'visible', addEventListener: (_t: string, f: () => void) => (onVisibility = f) };

beforeEach(() => {
  vi.useFakeTimers();
  doc.visibilityState = 'visible';
  vi.stubGlobal('document', doc);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('watchForUpdates', () => {
  it('updates on becoming visible, every 30 min while visible, never concurrently, and survives failures', async () => {
    let resolve!: () => void;
    const update = vi.fn(() => new Promise<void>((r) => (resolve = r)));
    watchForUpdates({ update } as unknown as ServiceWorkerRegistration);
    onVisibility();
    onVisibility();
    expect(update).toHaveBeenCalledTimes(1);
    resolve();
    await Promise.resolve();
    await Promise.resolve();

    update.mockRejectedValueOnce(new Error('offline'));
    await vi.advanceTimersByTimeAsync(30 * 60 * 1000);
    expect(update).toHaveBeenCalledTimes(2);
    update.mockResolvedValue(undefined);
    doc.visibilityState = 'hidden';
    await vi.advanceTimersByTimeAsync(30 * 60 * 1000);
    expect(update).toHaveBeenCalledTimes(2);
    doc.visibilityState = 'visible';
    await vi.advanceTimersByTimeAsync(30 * 60 * 1000);
    expect(update).toHaveBeenCalledTimes(3);
  });

  it('ignores a missing registration', () => {
    expect(() => watchForUpdates(undefined)).not.toThrow();
  });
});

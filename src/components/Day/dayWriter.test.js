// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAccountStorage } from '../../utils/accountStorage';
import { createDayWriter } from './dayWriter';

const date = '2026-12-18';
const tomorrow = '2026-12-19';
const defer = () => {
  let resolve, reject;
  const promise = new Promise((onResolve, onReject) => { resolve = onResolve; reject = onReject; });
  return { promise, resolve, reject };
};

describe('Day autosave', () => {
  beforeEach(() => {
    clearAccountStorage();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('debounces text, sends only changed food keys, and never creates an untouched or emptied draft day', async () => {
    const save = vi.fn().mockResolvedValue();
    const writer = createDayWriter('test', { save, canWrite: () => true });
    writer.open(date);
    writer.hold(date, { text: 'Something' });
    writer.hold(date, { text: '' });
    await vi.advanceTimersByTimeAsync(600);
    expect(save).not.toHaveBeenCalled();

    writer.hold(date, { 'food.lunch': 'Soup' });
    expect(writer.status(date)).toBe('');
    await vi.advanceTimersByTimeAsync(599);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledExactlyOnceWith(date, { id: date, updatedAt: expect.any(String), food: { lunch: 'Soup' } }, undefined);
    expect(writer.status(date)).toBe('saved');
  });

  it('keeps an unsuccessful edit through reopening and never lets the remote snapshot overwrite an active draft', async () => {
    const save = vi.fn().mockRejectedValueOnce(Error('test')).mockResolvedValueOnce();
    const writer = createDayWriter('test', { save, canWrite: () => true });
    writer.hold(date, { text: 'Keep me' });
    expect(writer.record(date, { text: 'Earlier text' }).text).toBe('Keep me');
    await writer.flush(date);
    expect(writer.status(date)).toBe('error');
    const reopened = createDayWriter('test', { save, canWrite: () => true });
    reopened.open(date);
    expect(reopened.record(date, { text: 'Other tab' }).text).toBe('Keep me');
    expect(save).toHaveBeenLastCalledWith(date, { id: date, updatedAt: expect.any(String), text: 'Keep me' }, undefined);
    await Promise.resolve();
    expect(reopened.status(date)).toBe('saved');
  });

  it('keeps a late write tied to its own date and clears only the acknowledged revision', async () => {
    const first = defer(), second = defer(), third = defer();
    const save = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise).mockReturnValueOnce(third.promise);
    const writer = createDayWriter('test', { save, canWrite: () => true });
    writer.hold(date, { text: 'First' }, true);
    writer.open(tomorrow);
    expect(writer.record(tomorrow).text).toBeUndefined();
    writer.hold(tomorrow, { text: 'Tomorrow' }, true);
    writer.open(date);
    writer.hold(date, { text: 'First updated' }, true);
    third.resolve();
    await Promise.resolve();
    first.resolve();
    await Promise.resolve();
    expect(writer.record(date, { text: 'Earlier remote' }).text).toBe('First updated');
    expect(writer.record(tomorrow, { text: 'Earlier remote' }).text).toBe('Tomorrow');
    expect(writer.status(tomorrow)).toBe('');
    second.reject(Error('test'));
    await Promise.resolve();
    expect(writer.status(tomorrow)).toBe('error');
    expect(save.mock.calls.map(([id, patch]) => [id, patch.text])).toEqual([
      [date, 'First'], [tomorrow, 'Tomorrow'], [date, 'First updated'],
    ]);
  });

  it('does not restore drafts after signing out, even if an old write completes later', async () => {
    let signedIn = true;
    const pending = defer();
    const save = vi.fn().mockReturnValue(pending.promise);
    const writer = createDayWriter('test', { save, canWrite: () => signedIn });
    writer.hold(date, { text: 'Private draft' }, true);
    signedIn = false;
    clearAccountStorage();
    pending.reject(Error('test'));
    await Promise.resolve();
    await writer.flush(date);
    const reopened = createDayWriter('test', { save, canWrite: () => true });
    reopened.open(date);
    expect(reopened.record(date)).toEqual({});
    expect(save).toHaveBeenCalledTimes(1);
  });
});

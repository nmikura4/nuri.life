import { describe, it, expect, vi, afterEach } from 'vitest';
import { localDateStr } from './localDate';

// N46: «сегодня» по местному времени, а не по UTC
describe('localDateStr (N46)', () => {
  const tz = globalThis.process.env.TZ;
  afterEach(() => { vi.useRealTimers(); globalThis.process.env.TZ = tz; });

  it('в Баку в 01:30 14.12 сегодня - 14.12, хотя по UTC ещё 13.12', () => {
    globalThis.process.env.TZ = 'Asia/Baku';
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-13T21:30:00Z'));
    expect(localDateStr()).toBe('2026-12-14');
    expect(localDateStr(new Date('2026-12-31T20:00:00Z'))).toBe('2027-01-01');
  });
});

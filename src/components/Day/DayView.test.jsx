// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onSnapshot, setDoc } from 'firebase/firestore';
import { clearAccountStorage } from '../../utils/accountStorage';
import DayView from './DayView';

vi.mock('../../firebase', () => ({ auth: { currentUser: { uid: 'test' } }, db: {} }));
vi.mock('firebase/firestore', () => ({
  collection: (_db, ...parts) => parts.join('/'),
  doc: (...parts) => parts.join('/'),
  documentId: () => '__name__',
  query: (path, ...filters) => ({ path, filters }),
  where: (...args) => args,
  onSnapshot: vi.fn(),
  setDoc: vi.fn().mockResolvedValue(),
}));

const width = window.innerWidth;
const tz = globalThis.process.env.TZ;
const renderDay = () => render(<DayView uid="test" tasks={[]} statuses={['done']} currency="AZN" />);

beforeEach(() => {
  globalThis.process.env.TZ = 'Asia/Baku';
  window.innerWidth = 390;
  clearAccountStorage();
  vi.useFakeTimers();
  onSnapshot.mockClear();
  setDoc.mockClear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  if (tz === undefined) delete globalThis.process.env.TZ;
  else globalThis.process.env.TZ = tz;
  window.innerWidth = width;
});

describe('Day navigation and subscriptions', () => {
  it('updates to the new month after midnight but keeps the selected day until Back to today', () => {
    vi.setSystemTime(new Date('2026-12-31T19:59:59Z'));
    const stop = vi.fn();
    onSnapshot.mockReturnValue(stop);
    const { unmount } = renderDay();

    expect(screen.getByRole('heading', { name: 'December 2026' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('31 December');
    act(() => vi.advanceTimersByTime(31 * 60_000));
    expect(new Date().toISOString().slice(0, 10)).toBe('2026-12-31');
    expect(screen.getByRole('heading', { name: 'January 2027' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('31 December');
    expect(screen.getByRole('button', { name: '2 January', exact: true }).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Back to today' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('1 January');
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
    expect(screen.queryByRole('button', { name: 'Back to today' })).toBeNull();

    const sources = onSnapshot.mock.calls.map(([source]) => source);
    expect(sources).toContainEqual({
      path: 'users/test/days',
      filters: [['__name__', '>=', '2026-12-28'], ['__name__', '<=', '2027-01-01']],
    });
    expect(sources).toContainEqual({ path: 'users/test/transactions', filters: [['date', '==', '2027-01-01']] });
    expect(sources).toContain('users/test/days/custom');
    expect(setDoc).not.toHaveBeenCalled();
    unmount();
    expect(stop).toHaveBeenCalledTimes(onSnapshot.mock.calls.length);
  });

  it('flushes thoughts on navigation without carrying text to the next date', async () => {
    vi.setSystemTime(new Date('2026-12-18T10:00:00Z'));
    onSnapshot.mockReturnValue(() => {});
    renderDay();
    const thoughts = screen.getByRole('textbox', { name: 'Thoughts' });
    fireEvent.change(thoughts, { target: { value: 'A thought for Friday' } });
    expect(setDoc).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '17 December', exact: true })));
    expect(thoughts.value).toBe('');
    expect(setDoc).toHaveBeenCalledExactlyOnceWith('users/test/days/2026-12-18',
      { id: '2026-12-18', text: 'A thought for Friday', updatedAt: expect.any(String) }, { merge: true });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '18 December', exact: true })));
    expect(thoughts.value).toBe('A thought for Friday');
  });
});

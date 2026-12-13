// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import RecurringDueBanner from './RecurringDueBanner';

// N38: ежемесячная операция с 31-го не уезжает на 3-е число
describe('RecurringDueBanner: даты ежемесячных повторов (N38)', () => {
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it('31.01: копии 28.02 и 31.03, следующий повтор 30.04', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-04-05T12:00:00Z'));
    const save = vi.fn().mockResolvedValue();
    const t = { id: 'r1', date: '2026-01-31', amount: 10, type: 'expense', recurrence: 'monthly', recurrenceNextDate: '2026-02-28' };
    render(<RecurringDueBanner allTransactions={[t]} handleSaveTransaction={save} />);
    await act(async () => fireEvent.click(screen.getByRole('button')));
    const saved = save.mock.calls.map(c => c[0]);
    expect(saved.find(x => x.id === 'r1').recurrenceNextDate).toBe('2026-04-30');
    expect(saved.filter(x => x.id !== 'r1').map(x => x.date)).toEqual(['2026-02-28', '2026-03-31']);
  });
});

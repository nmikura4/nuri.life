// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { AlertContext } from '../../../hooks/useAlert';
import RecurringDueBanner from './RecurringDueBanner';

const t = { id: 'r1', date: '2026-01-31', amount: 10, type: 'expense', recurrence: 'monthly', recurrenceNextDate: '2026-02-28' };
const showAlert = vi.fn();
const setup = (onProcessRecurring) => render(
  <AlertContext.Provider value={showAlert}><RecurringDueBanner allTransactions={[t]} onProcessRecurring={onProcessRecurring} /></AlertContext.Provider>
);

describe('RecurringDueBanner (N40)', () => {
  afterEach(() => { cleanup(); showAlert.mockReset(); });

  it('ошибка записи: сообщение, кнопка снова активна (раньше оставалась «в работе»)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    setup(vi.fn().mockRejectedValue(new Error('offline')));
    await act(async () => fireEvent.click(screen.getByRole('button')));
    expect(showAlert).toHaveBeenCalledWith(expect.stringContaining('offline'));
    expect(screen.getByRole('button').disabled).toBe(false);
  });

  it('двойное нажатие - одна обработка', async () => {
    let finish;
    const run = vi.fn(() => new Promise(r => { finish = r; }));
    setup(run);
    fireEvent.click(screen.getByRole('button'));
    fireEvent.click(screen.getByRole('button'));
    await act(async () => finish());
    expect(run).toHaveBeenCalledTimes(1);
  });
});

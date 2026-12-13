// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

vi.mock('../UI/FileUploader', () => ({ default: () => null }));
import TransactionModal from './TransactionModal';

const categories = [{ id: 'c1', name: 'Home', type: 'expense' }];
const tx = { id: 'r1', date: '2026-01-31', amount: 10, type: 'expense', categoryId: 'c1', tags: [], recurrence: 'monthly', recurrenceNextDate: '2026-04-30' };
const save = (transaction, change) => {
  const onSave = vi.fn();
  render(<TransactionModal isOpen onClose={vi.fn()} transaction={transaction} onSave={onSave} categories={categories} />);
  if (change) fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: change } });
  fireEvent.click(screen.getByRole('button', { name: transaction ? 'Save Changes' : 'Add Transaction' }));
  return onSave.mock.calls[0][0];
};

describe('TransactionModal: дата следующего повтора (N40)', () => {
  afterEach(cleanup);

  it('правка суммы у проведённой серии не возвращает повтор к 28.02', () => {
    const saved = save(tx, '12');
    expect(saved.amount).toBe(12);
    expect(saved.recurrenceNextDate).toBe('2026-04-30');
  });

  it('ежегодная серия тоже сохраняет дату; без сохранённой даты - считается от даты операции', () => {
    const saved = save({ ...tx, recurrence: 'yearly', recurrenceNextDate: '2026-04-30' }, null);
    expect(saved.recurrenceNextDate).toBe('2026-04-30');
    cleanup();
    const changed = save({ ...tx, recurrenceNextDate: undefined }, null);
    expect(changed.recurrenceNextDate).toBe('2026-02-28');
  });
});

describe('TransactionModal: дата новой операции по местному времени (N46)', () => {
  const tz = globalThis.process.env.TZ;
  afterEach(() => { cleanup(); vi.useRealTimers(); globalThis.process.env.TZ = tz; localStorage.clear(); });

  it('в Баку в 01:30 новая операция получает сегодняшнюю дату, а не вчерашнюю по UTC', () => {
    globalThis.process.env.TZ = 'Asia/Baku';
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-13T21:30:00Z'));
    localStorage.clear();
    const saved = save(null, '5');
    expect(saved.date).toBe('2026-12-14');
  });
});

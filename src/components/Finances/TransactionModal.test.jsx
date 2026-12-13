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
